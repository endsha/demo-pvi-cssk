import type { OptionalBenefit, PlanCode } from '../config';
import type {
  AddressValue,
  BlockedInsured,
  BuyerValue,
  Gender,
  InsuredPersonValue,
  InvoiceValue,
  UtmValue,
} from '../types';

/**
 * Chuyển đổi giữa giá trị của form và contract `pvi-admin-api`.
 *
 * Hai lý do phải có lớp này thay vì gửi thẳng state của form:
 *
 *  1. Tập giá trị khác nhau — FE dùng `HL_KIM_CUONG`/`male`/`dental` (kế
 *     thừa từ 4P và từ key i18n), BE dùng enum Prisma `KIM_CUONG`/`MALE`/
 *     `DENTAL`.
 *  2. BE bật `forbidNonWhitelisted` — gửi dư MỘT field là cả request bị từ
 *     chối 400. Form có những ô BE không nhận (`maternityWaitingAck`,
 *     `beneficiary.sameAsInsured`), nên phải dựng payload theo danh sách
 *     trắng chứ không spread cả object. (PVIAD-364: BE đã nhận `occupation`,
 *     `workplace` để in lên GYCBH.)
 */

/** `HL_KIM_CUONG` → `KIM_CUONG`. */
export const toApiPlanCode = (planCode: PlanCode): string =>
  planCode.replace(/^HL_/, '');

/** `KIM_CUONG` → `HL_KIM_CUONG`. */
export const fromApiPlanCode = (planCode: string): PlanCode =>
  `HL_${planCode}` as PlanCode;

export const toApiGender = (gender: Gender): 'MALE' | 'FEMALE' =>
  gender === 'female' ? 'FEMALE' : 'MALE';

/** Key quyền lợi của form → mã quyền lợi của BE. */
const BENEFIT_KEY: Record<OptionalBenefit, string> = {
  outpatient: 'OUTPATIENT',
  dental: 'DENTAL',
  maternity: 'MATERNITY',
  deathIllness: 'DEATH_ILLNESS',
};

export const toApiOptInBenefits = (
  optIn: Partial<Record<OptionalBenefit, boolean>> | undefined,
): Record<string, boolean> => {
  const picked: Record<string, boolean> = {};
  for (const [key, code] of Object.entries(BENEFIT_KEY)) {
    if (optIn?.[key as OptionalBenefit]) picked[code] = true;
  }
  return picked;
};

const toApiAddress = (address: AddressValue | undefined) => ({
  provinceCode: address?.provinceCode ?? '',
  provinceName: address?.provinceName ?? '',
  wardCode: address?.wardCode ?? '',
  wardName: address?.wardName ?? '',
  street: address?.street ?? '',
});

export const toApiBuyer = (buyer: BuyerValue) => ({
  fullName: buyer.fullName ?? '',
  idType: buyer.idType ?? 'cccd',
  idNumber: buyer.idNumber ?? '',
  phone: buyer.phone ?? '',
  // PVIAD-223 thêm field này vào form nhưng sót chỗ map payload — BE từ
  // chối đơn vì thiếu `buyer.birthDate` (bắt buộc, `@Matches` báo sai dạng
  // khi field rỗng/undefined thay vì "thiếu").
  birthDate: buyer.birthDate ?? '',
  email: buyer.email ?? '',
  address: toApiAddress(buyer.address),
});

/** Chỉ gửi phần khai báo BE có nhận — bỏ `sameAsInsured` (cờ của riêng form). */
const toApiBeneficiary = (person: InsuredPersonValue) => ({
  fullName: person.beneficiary?.fullName ?? '',
  birthDate: person.beneficiary?.birthDate ?? '',
  idNumber: person.beneficiary?.idNumber ?? '',
  relationship: person.beneficiary?.relationship ?? '',
});

/**
 * Khai báo sức khỏe. `answers` giữ nguyên vẹn — BE dựa vào đó để chặn thẩm
 * định, không được rút gọn.
 */
const toApiQuestionnaire = (person: InsuredPersonValue) => {
  const q = person.questionnaire;
  return {
    ...(q?.heightCm !== undefined ? { heightCm: q.heightCm } : {}),
    ...(q?.weightKg !== undefined ? { weightKg: q.weightKg } : {}),
    answers: q?.answers ?? {},
    ...(q?.married ? { married: q.married } : {}),
    ...(q?.childrenCount !== undefined ? { childrenCount: q.childrenCount } : {}),
    ...(q?.pregnant ? { pregnant: q.pregnant } : {}),
  };
};

/** NĐBH cho bước báo giá — chỉ cần đủ để tính phí. */
export const toApiQuoteInsured = (
  person: Pick<
    InsuredPersonValue,
    'planCode' | 'birthDate' | 'gender' | 'relationToBuyer' | 'optIn'
  >,
) => ({
  planCode: toApiPlanCode(person.planCode as PlanCode),
  birthDate: person.birthDate ?? '',
  gender: toApiGender(person.gender as Gender),
  // PVIAD-360 — mọi NĐBH gửi quan hệ với Bên mua.
  ...(person.relationToBuyer ? { relationToBuyer: person.relationToBuyer } : {}),
  optInBenefits: toApiOptInBenefits(person.optIn),
});

/** NĐBH cho bước tạo đơn — đầy đủ danh tính. */
export const toApiOrderInsured = (person: InsuredPersonValue) => ({
  ...toApiQuoteInsured(person),
  fullName: person.fullName ?? '',
  idType: person.idType ?? 'cccd',
  idNumber: person.idNumber ?? '',
  nationality: person.nationality ?? '',
  // PVIAD-364 — in lên GYCBH bản nháp; để trống thì không gửi.
  ...(person.occupation?.trim() ? { occupation: person.occupation.trim() } : {}),
  ...(person.workplace?.trim() ? { workplace: person.workplace.trim() } : {}),
  ...(person.phone ? { phone: person.phone } : {}),
  ...(person.email ? { email: person.email } : {}),
  address: toApiAddress(person.address),
  questionnaire: toApiQuestionnaire(person),
  beneficiary: toApiBeneficiary(person),
});

/**
 * `null`/không tick = không gửi field `invoice`.
 *
 * PVIAD-252 — trước đây kiểm tra lại `invoice?.wanted`, nhưng
 * `ReviewPage.buildOrderInput` đã tự tách `wanted` ra khỏi object trước khi
 * gọi hàm này (theo đúng hợp đồng `SaveOrderInput.invoice: InvoiceValue |
 * null`, "null = không xuất hóa đơn") — field `wanted` không bao giờ còn
 * trong `invoice` tới đây, nên điều kiện này luôn `false` và hóa đơn
 * KHÔNG BAO GIỜ được gửi lên BE (ảnh hưởng cả tạo đơn thật lẫn "Xem bản
 * nháp", dùng chung hàm này).
 */
export const toApiInvoice = (invoice: InvoiceValue | null | undefined) => {
  if (!invoice) return undefined;
  const subjectType = invoice.subjectType ?? 'individual';
  return {
    subjectType,
    ...(subjectType === 'organization'
      ? { companyName: invoice.companyName ?? '', taxCode: invoice.taxCode ?? '' }
      : {
          buyerName: invoice.buyerName ?? '',
          ...(subjectType === 'passport'
            ? { passportNumber: invoice.passportNumber ?? '' }
            : { idNumber: invoice.idNumber ?? '' }),
        }),
    address: invoice.address ?? '',
    email: invoice.email ?? '',
  };
};

/** Bỏ các khóa rỗng — BE chỉ nhận `Record<string, string>`. */
export const toApiUtm = (utm: UtmValue | undefined) => {
  const picked: Record<string, string> = {};
  for (const [key, value] of Object.entries(utm ?? {})) {
    if (value) picked[key] = String(value);
  }
  return Object.keys(picked).length > 0 ? picked : undefined;
};

/**
 * NĐBH bị chặn, gửi kèm yêu cầu tư vấn.
 *
 * Chỉ lấy phần tư vấn viên cần trước khi nhấc máy, không gửi cả bộ khai báo
 * sức khỏe: ở đây không có ai tính phí hay đối soát, mà dữ liệu sức khỏe
 * càng ít rời khỏi nơi cần thiết càng tốt. Lý do bị chặn đi riêng ở
 * `yesAnswers`.
 */
/**
 * Một NĐBH bị chặn cho `POST /leads`.
 *
 * `yesAnswers` đi kèm ngay trong cùng phần tử chứ không tách thành mảng
 * song song: đơn có thể chặn nhiều người, và hai mảng song song thì không
 * gì bắt chúng cùng độ dài — sai một lần là gán nhầm bệnh cho người khác.
 */
export const toApiBlockedInsured = ({ person, yesAnswers }: BlockedInsured) => ({
  insured: {
    fullName: person.fullName ?? '',
    birthDate: person.birthDate ?? '',
    ...(person.gender ? { gender: toApiGender(person.gender as Gender) } : {}),
    ...(person.planCode
      ? { planCode: toApiPlanCode(person.planCode as PlanCode) }
      : {}),
    ...(person.relationToBuyer ? { relationToBuyer: person.relationToBuyer } : {}),
    optInBenefits: toApiOptInBenefits(person.optIn),
  },
  yesAnswers,
});
