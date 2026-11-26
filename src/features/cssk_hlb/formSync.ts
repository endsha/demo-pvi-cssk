import { DEFAULT_NATIONALITY, FEMALE_BLOCKING_QUESTIONS } from './config';
import { answeredYes, normalizeInsuredPersons, personAge } from './rules';
import type { BuyerValue, InformationFormValues, InsuredPersonValue, IsoDate } from './types';

/**
 * Đồng bộ các field suy ra từ field khác trên form Step 1. Pure — trả `null`
 * khi không cần đổi gì để `onValuesChange` không tự kích hoạt lại.
 *
 *   1. NĐBH số 1 quan hệ "Bản thân" → thông tin cá nhân = BMBH (KH vẫn sửa
 *      được; chỉ ghi đè khi BMBH đổi, BRD §2.2-III.a).
 *   2. "NĐBH đồng thời là người thụ hưởng" → người thụ hưởng = NĐBH.
 *   3. Rule quyền lợi / chương trình (`normalizeInsuredPersons`).
 */

type BuyerSyncedField =
  | 'fullName'
  | 'idType'
  | 'idNumber'
  | 'phone'
  | 'birthDate'
  | 'email'
  | 'address';
const BUYER_SYNCED_FIELDS: BuyerSyncedField[] = [
  'fullName',
  'idType',
  'idNumber',
  'phone',
  'birthDate',
  'email',
  'address',
];

/**
 * `[0, 'address']` không khớp Form.Item nào — `AddressFields` khai field con
 * `provinceCode`/`wardCode`/`street` (PVIAD-237 tái diễn: lỗi "Vui lòng
 * chọn" cũ còn treo trên 2 ô này dù đã autofill đúng giá trị, vì
 * `validateFields` không revalidate được field cha không tồn tại).
 */
const buyerSyncedFieldPaths = (index: number): (string | number)[][] =>
  BUYER_SYNCED_FIELDS.flatMap((f) =>
    f === 'address'
      ? [
          [index, 'address', 'provinceCode'],
          [index, 'address', 'wardCode'],
          [index, 'address', 'street'],
        ]
      : [[index, f]],
  );

/** PVIAD-341 — thông tin định danh autofill từ BMBH khi quan hệ "Bản thân";
 *  đổi sang quan hệ khác thì phải nhập lại người khác. Địa chỉ/loại giấy tờ
 *  giữ nguyên (thường trùng hộ gia đình). */
const SELF_IDENTITY_FIELDS = ['fullName', 'idNumber', 'birthDate', 'phone', 'email'] as const;

export const clearSelfAutofill = (person: InsuredPersonValue): InsuredPersonValue => ({
  ...person,
  ...Object.fromEntries(SELF_IDENTITY_FIELDS.map((f) => [f, undefined])),
});

export const copyBuyerToInsured = (
  buyer: BuyerValue,
  person: InsuredPersonValue,
): InsuredPersonValue => ({
  ...person,
  ...Object.fromEntries(BUYER_SYNCED_FIELDS.map((f) => [f, buyer[f]])),
});

const beneficiaryFromInsured = (p: InsuredPersonValue): InsuredPersonValue['beneficiary'] => ({
  sameAsInsured: true,
  fullName: p.fullName,
  birthDate: p.birthDate,
  idNumber: p.idNumber,
  relationship: 'self',
});

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface SyncTrigger {
  /** Thông tin BMBH vừa đổi. */
  buyerChanged: boolean;
  /** NĐBH số 1 vừa chuyển sang quan hệ "Bản thân". */
  primaryBecameSelf: boolean;
}

export interface SyncResult {
  persons: InsuredPersonValue[];
  /**
   * Đường dẫn field (tính từ `insuredPersons`, dùng cho
   * `form.validateFields`) vừa bị autofill ghi đè giá trị — antd KHÔNG tự
   * re-validate field khi set giá trị qua code (`setFieldValue`), nên lỗi
   * cũ (từ lần bấm "Tiếp tục" trước) còn treo trên ô dù giá trị đã hợp lệ
   * (PVIAD-237). Chỉ 2 nhánh autofill dưới đây — KHÔNG gồm
   * `normalizeInsuredPersons` (rule quyền lợi/chương trình, chưa ghi nhận
   * lỗi tương tự, để ngoài phạm vi).
   */
  changedPaths: (string | number)[][];
}

export function syncDerivedFields(
  values: InformationFormValues,
  trigger: SyncTrigger,
): SyncResult | null {
  let persons = values.insuredPersons ?? [];
  let changedAny = false;
  const changedPaths: (string | number)[][] = [];

  const primary = persons[0];
  // Chỉ ghi đè khi BMBH vừa đổi hoặc vừa chọn "Bản thân" — KH sửa tay field
  // NĐBH số 1 thì giữ nguyên.
  if (primary?.relationToBuyer === 'self' && (trigger.buyerChanged || trigger.primaryBecameSelf)) {
    const synced = copyBuyerToInsured(values.buyer ?? {}, primary);
    if (!sameJson(synced, primary)) {
      persons = [synced, ...persons.slice(1)];
      changedAny = true;
      changedPaths.push(...buyerSyncedFieldPaths(0));
    }
  }

  const withBeneficiary = persons.map((p, i) => {
    if (!p.beneficiary?.sameAsInsured) return p;
    const beneficiary = beneficiaryFromInsured(p);
    if (sameJson(beneficiary, p.beneficiary)) return p;
    changedAny = true;
    changedPaths.push(
      [i, 'beneficiary', 'fullName'],
      [i, 'beneficiary', 'birthDate'],
      [i, 'beneficiary', 'idNumber'],
      [i, 'beneficiary', 'relationship'],
    );
    return { ...p, beneficiary };
  });
  persons = withBeneficiary;

  const normalized = normalizeInsuredPersons(persons, values.startDate);
  if (normalized) {
    persons = normalized;
    changedAny = true;
  }

  return changedAny ? { persons, changedPaths } : null;
}

export const newInsuredPerson = (isPrimary: boolean, buyer?: BuyerValue): InsuredPersonValue => {
  const base: InsuredPersonValue = {
    relationToBuyer: isPrimary ? 'self' : undefined,
    idType: 'cccd',
    nationality: DEFAULT_NATIONALITY,
    questionnaire: { answers: {} },
    optIn: { outpatient: false, dental: false, maternity: false, deathIllness: false },
    beneficiary: { sameAsInsured: false },
  };
  return isPrimary && buyer ? copyBuyerToInsured(buyer, base) : base;
};

/**
 * Xóa NĐBH (BRD §3.2). PVIAD-360 — quan hệ khai theo Bên mua nên xóa NĐBH
 * số 1 không làm sai quan hệ của người còn lại, giữ nguyên.
 */
export function removeInsured(persons: InsuredPersonValue[], index: number): InsuredPersonValue[] {
  return persons.filter((_, i) => i !== index);
}

/**
 * Xóa MỌI NĐBH đang bị chặn (popup chặn, BRD §3.1). Xác định theo câu trả lời
 * hiện tại chứ không theo tham chiếu object — danh sách chặn lấy từ
 * `Form.useWatch` là bản sao, so tham chiếu với store không bao giờ khớp
 * (PVIAD-340). Duyệt từ cuối để index chưa xử lý không bị lệch, và xóa qua
 * `removeInsured` để giữ luật khi xóa NĐBH số 1.
 */
export function removeBlockedInsureds(
  persons: InsuredPersonValue[],
  startDate: IsoDate | undefined,
): InsuredPersonValue[] {
  return persons.reduceRight(
    (acc, p, i) => (answeredYes(p, personAge(p, startDate)).length > 0 ? removeInsured(acc, i) : acc),
    persons,
  );
}

/**
 * Payload gửi BE: bỏ các khai báo chỉ dành cho NĐBH nữ (Câu 10, xác nhận
 * thời gian chờ Thai sản) khi NĐBH không phải nữ — KH đổi giới tính sau khi
 * đã trả lời thì form vẫn giữ giá trị cũ.
 */
export function toOrderInsured(p: InsuredPersonValue): InsuredPersonValue {
  if (p.gender === 'female') return p;
  const answers = { ...p.questionnaire?.answers };
  for (const q of FEMALE_BLOCKING_QUESTIONS) delete answers[q];
  const { married: _married, childrenCount: _children, pregnant: _pregnant, ...questionnaire } =
    p.questionnaire ?? {};
  const { maternityWaitingAck: _ack, ...rest } = p;
  return { ...rest, questionnaire: { ...questionnaire, answers } };
}
