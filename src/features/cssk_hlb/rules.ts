import dayjs, { type Dayjs } from 'dayjs';

import { completedAge } from '../../utils/age';

import {
  ADULT_AGE,
  BLOCKING_QUESTIONS,
  FEMALE_BLOCKING_QUESTIONS,
  MATERNITY_MAX_AGE,
  MATERNITY_MIN_AGE,
  MATERNITY_PLANS,
  MAX_AGE,
  MIN_AGE_DAYS,
  OPTIONAL_BENEFITS,
  PLAN_CODES,
  PLAN_RANK,
  WAITING_PERIODS,
  type BlockingQuestion,
  type OptionalBenefit,
  type PlanCode,
} from './config';
import type { Gender, InsuredPersonValue, IsoDate, OptInValue } from './types';

/**
 * Rule nghiệp vụ WHL-01 (BRD §1). Pure function — dùng chung cho form
 * validate, auto-normalize và mock tính phí. BE `pvi-admin-api` là source
 * of truth; các hàm tuổi ở đây mirror đúng
 * `src/policies/constants/health-010704.constants.ts` để FE/BE không lệch.
 */

const ISO = 'YYYY-MM-DD';

// `YYYY-MM-DD` là ISO — dayjs parse native, không cần plugin customParseFormat.
export const parseIsoDate = (value: IsoDate): Dayjs => dayjs(value);
export const toIsoDate = (value: Dayjs): IsoDate => value.format(ISO);

/**
 * PVIAD-347 — Tuổi NĐBH tại ngày bắt đầu hiệu lực: tuổi TRÒN (thay ANB trước
 * đây — ANB cộng thêm 1 nên sinh 01/12/2008, hiệu lực 01/12/2026 hiện 19 thay
 * vì 18). Sàn 1 tuổi theo PRD §1.3 "NĐBH 15 ngày tuổi có tuổi = 1, áp nhóm 1
 * đến 3". Mirror BE `csskAge` (`bh-cssk/pricing/cssk-age.ts`).
 */
export function csskAge(birthDate: IsoDate, startDate: IsoDate): number {
  return Math.max(1, completedAge(birthDate, startDate));
}

export type AgeError = 'tooYoung' | 'tooOld';

/** BRD §1.1: từ 15 ngày tuổi đến 60 tuổi (tuổi tròn — PVIAD-347). */
export function ageError(birthDate: IsoDate, startDate: IsoDate): AgeError | null {
  const days = parseIsoDate(startDate).diff(parseIsoDate(birthDate), 'day');
  if (days < MIN_AGE_DAYS) return 'tooYoung';
  if (csskAge(birthDate, startDate) > MAX_AGE) return 'tooOld';
  return null;
}

/** Bên mua bảo hiểm phải ≥ 18 tuổi (BRD §1.1, §2.2-I) — khác `ageError`:
 *  không áp ngưỡng 15 ngày tuổi/60 tuổi, đó là rule riêng cho NĐBH. */
export function isBuyerUnderage(birthDate: IsoDate, startDate: IsoDate): boolean {
  return csskAge(birthDate, startDate) < ADULT_AGE;
}

/** Ngày bắt đầu sớm nhất: T+1 (BRD §2.2-II). */
export const minStartDate = (today: Dayjs = dayjs()): Dayjs => today.add(1, 'day').startOf('day');

/** 00:00 ngày bắt đầu → 23:59 ngày liền trước ngày bắt đầu năm kế tiếp. */
export const endDateOf = (startDate: IsoDate): IsoDate =>
  toIsoDate(parseIsoDate(startDate).add(1, 'year').subtract(1, 'day'));

export function isMaternityEligible(
  gender: Gender | undefined,
  insuredAge: number | undefined,
  planCode: PlanCode | undefined,
): boolean {
  if (gender !== 'female' || insuredAge === undefined || !planCode) return false;
  return (
    insuredAge >= MATERNITY_MIN_AGE &&
    insuredAge <= MATERNITY_MAX_AGE &&
    MATERNITY_PLANS.includes(planCode)
  );
}

/** Chương trình NĐBH được chọn. NĐBH từ số 2 dưới 18 tuổi: STBH ≤ NĐBH số 1. */
export function allowedPlans(
  index: number,
  insuredAge: number | undefined,
  primaryPlan: PlanCode | undefined,
): PlanCode[] {
  const capped = index > 0 && insuredAge !== undefined && insuredAge < ADULT_AGE && primaryPlan;
  if (!capped) return [...PLAN_CODES];
  return PLAN_CODES.filter((p) => PLAN_RANK[p] <= PLAN_RANK[primaryPlan]);
}

/**
 * PVIAD-359 — NĐBH từ số 2 dưới 18 tuổi (là con của NĐBH số 1 — BE R4) chỉ
 * chọn được quyền lợi bổ sung mà NĐBH số 1 đã chọn, cùng tham chiếu với rule
 * chương trình ở `allowedPlans`. Mirror BE `assertBenefitsNotAbovePrimary`.
 */
export const isOptionCappedByPrimary = (
  index: number,
  insuredAge: number | undefined,
  primaryOptIn: OptInValue | undefined,
  benefit: OptionalBenefit,
): boolean =>
  index > 0 && insuredAge !== undefined && insuredAge < ADULT_AGE && !primaryOptIn?.[benefit];

export const personAge = (p: InsuredPersonValue, startDate: IsoDate | undefined) =>
  p.birthDate && startDate ? csskAge(p.birthDate, startDate) : undefined;

/**
 * Tự động bỏ các lựa chọn không còn hợp lệ sau khi KH đổi field khác
 * (BRD §1.4, §2.2-III.c):
 *   - Bỏ Điều trị ngoại trú → bỏ Điều trị răng.
 *   - Không đủ điều kiện Thai sản → bỏ Thai sản.
 *   - NĐBH < 18 tuổi có chương trình vượt NĐBH số 1 → reset chương trình.
 *   - NĐBH < 18 tuổi chọn quyền lợi bổ sung NĐBH số 1 không chọn → bỏ chọn
 *     (PVIAD-359).
 *   - Không còn cảnh báo Thai sản → bỏ tick xác nhận.
 *
 * Trả về `null` khi không có gì thay đổi để caller khỏi `setFieldsValue` thừa
 * (tránh vòng lặp `onValuesChange`).
 */
export function normalizeInsuredPersons(
  persons: InsuredPersonValue[],
  startDate: IsoDate | undefined,
): InsuredPersonValue[] | null {
  const primaryPlan = persons[0]?.planCode;
  // Lấy optIn của NĐBH số 1 SAU khi đã chuẩn hóa (vd vừa bị bỏ Răng) —
  // `map` chạy index 0 trước nên gán lại ở cuối vòng của index 0.
  let primaryOptIn = persons[0]?.optIn;
  let changed = false;

  const next = persons.map((person, index) => {
    const insuredAge = personAge(person, startDate);
    let p = person;
    const patch = (value: Partial<InsuredPersonValue>) => {
      p = { ...p, ...value };
      changed = true;
    };

    if (p.planCode && !allowedPlans(index, insuredAge, primaryPlan).includes(p.planCode)) {
      patch({ planCode: undefined });
    }
    const optIn = p.optIn;
    if (optIn?.dental && !optIn.outpatient) {
      patch({ optIn: { ...optIn, dental: false } });
    }
    if (p.optIn?.maternity && !isMaternityEligible(p.gender, insuredAge, p.planCode)) {
      patch({ optIn: { ...p.optIn, maternity: false } });
    }
    if (p.maternityWaitingAck && !needsMaternityAck(p)) {
      patch({ maternityWaitingAck: false });
    }
    const cappedByPrimary = OPTIONAL_BENEFITS.filter(
      (b) => p.optIn?.[b] && isOptionCappedByPrimary(index, insuredAge, primaryOptIn, b),
    );
    if (cappedByPrimary.length > 0) {
      const optIn = { ...p.optIn! };
      cappedByPrimary.forEach((b) => (optIn[b] = false));
      patch({ optIn });
    }
    if (index === 0) primaryOptIn = p.optIn;
    return p;
  });

  return changed ? next : null;
}

/**
 * PVIAD-358 — Các dòng Thời gian chờ áp dụng cho đơn: dòng hiện khi ít nhất
 * một NĐBH có tham gia quyền lợi tương ứng và thỏa điều kiện tuổi (xem
 * `WAITING_PERIODS`).
 */
export const waitingPeriodsFor = (
  persons: InsuredPersonValue[],
  startDate: IsoDate | undefined,
) =>
  WAITING_PERIODS.filter((w) =>
    persons.some((p) => {
      if (w.benefit && !p.optIn?.[w.benefit]) return false;
      if (w.maxAge === undefined) return true;
      const age = personAge(p, startDate);
      return age !== undefined && age <= w.maxAge;
    }),
  );

/** Cảnh báo thời gian chờ Thai sản: đang mang thai + đã chọn Thai sản. */
export const needsMaternityAck = (p: InsuredPersonValue): boolean =>
  p.gender === 'female' && p.questionnaire?.pregnant === 'yes' && !!p.optIn?.maternity;

/**
 * Các câu chặn áp dụng cho NĐBH theo giới tính. Câu 10 (PVIAD-292) chỉ áp
 * dụng với NĐBH nữ TỪ 18 TUỔI trở lên — `insuredAge` không xác định coi như chưa
 * đủ 18 (cùng quy ước `isMaternityEligible`).
 */
export const blockingQuestionsFor = (
  gender: Gender | undefined,
  insuredAge: number | undefined,
): BlockingQuestion[] =>
  gender === 'female' && insuredAge !== undefined && insuredAge >= ADULT_AGE
    ? [...BLOCKING_QUESTIONS, ...FEMALE_BLOCKING_QUESTIONS]
    : [...BLOCKING_QUESTIONS];

/** Các câu NĐBH đã trả lời Có → bị chặn (BRD §1.6). */
export const answeredYes = (
  p: InsuredPersonValue,
  insuredAge: number | undefined,
): BlockingQuestion[] =>
  blockingQuestionsFor(p.gender, insuredAge).filter((q) => p.questionnaire?.answers?.[q] === 'yes');

export type StructureError =
  | 'primaryUnderage'
  | 'minorNotChild'
  | 'minorPlanExceedsPrimary';

/** Rule cấu trúc đơn nhiều NĐBH (BRD §1.1, §3.2). */
export function structureError(
  persons: InsuredPersonValue[],
  index: number,
  startDate: IsoDate | undefined,
): StructureError | null {
  const insuredAge = personAge(persons[index], startDate);
  if (insuredAge === undefined) return null;
  if (index === 0) return insuredAge < ADULT_AGE ? 'primaryUnderage' : null;
  if (insuredAge >= ADULT_AGE) return null;
  // PVIAD-360 — người dưới 18 tuổi phải là Con của Bên mua bảo hiểm.
  if (persons[index].relationToBuyer !== 'child') return 'minorNotChild';
  const plan = persons[index].planCode;
  const primaryPlan = persons[0]?.planCode;
  if (plan && primaryPlan && PLAN_RANK[plan] > PLAN_RANK[primaryPlan]) {
    return 'minorPlanExceedsPrimary';
  }
  return null;
}

/** Số định danh không trùng NĐBH khác trong cùng đơn. */
export const isDuplicateIdNumber = (persons: InsuredPersonValue[], index: number): boolean => {
  const id = persons[index]?.idNumber?.trim();
  if (!id) return false;
  return persons.some((p, i) => i !== index && p.idNumber?.trim() === id);
};

/** Đủ dữ liệu để gọi tính phí cho NĐBH này. */
export const isQuotable = (p: InsuredPersonValue, startDate: IsoDate | undefined): boolean =>
  !!startDate && !!p.birthDate && !!p.gender && !!p.planCode && ageError(p.birthDate, startDate) === null;

const filled = (v: unknown) => v !== undefined && v !== null && v !== '';

/**
 * Khối a (thông tin NĐBH) đã nhập đủ field bắt buộc — dùng để tự mở khối b.
 * Chỉ kiểm có giá trị, không kiểm định dạng (validate lúc bấm Tiếp tục).
 */
export function isPersonalComplete(
  p: InsuredPersonValue,
  startDate: IsoDate | undefined,
): boolean {
  const insuredAge = personAge(p, startDate);
  const adult = insuredAge === undefined || insuredAge >= ADULT_AGE;
  const required: unknown[] = [
    p.relationToBuyer,
    p.fullName,
    p.idType,
    p.idNumber,
    p.nationality,
    p.birthDate,
    p.gender,
    p.address?.provinceCode,
    p.address?.wardCode,
    p.address?.street,
    ...(adult ? [p.occupation, p.phone, p.email] : []),
  ];
  return required.every(filled);
}

/** Khối b (tình trạng sức khỏe) đã trả lời đủ — dùng để tự mở khối c. */
export function isHealthComplete(p: InsuredPersonValue, insuredAge: number | undefined): boolean {
  const q = p.questionnaire;
  // PVIAD-292 — Câu 10 (đã lập gia đình/số con/mang thai) cùng điều kiện
  // tuổi với `blockingQuestionsFor`: chỉ bắt buộc với NĐBH nữ từ 18 tuổi.
  const isAdultFemale = p.gender === 'female' && insuredAge !== undefined && insuredAge >= ADULT_AGE;
  const required: unknown[] = [
    q?.heightCm,
    q?.weightKg,
    ...blockingQuestionsFor(p.gender, insuredAge).map((k) => q?.answers?.[k]),
    ...(isAdultFemale ? [q?.married, q?.pregnant] : []),
    // PVIAD-342 — "Số con" chỉ bắt buộc khi đã lập gia đình.
    ...(isAdultFemale && q?.married === 'yes' ? [q?.childrenCount] : []),
  ];
  return required.every(filled);
}

/** Tập khóa `${index}:${câu hỏi}` cho mọi câu đã trả lời "Có" — dùng làm
 *  "ảnh chụp" trạng thái chặn để so sánh giữa 2 lần `persons` đổi (PVIAD-262). */
export function yesAnswerKeys(
  persons: InsuredPersonValue[],
  startDate: IsoDate | undefined,
): Set<string> {
  const keys = new Set<string>();
  persons.forEach((p, i) => {
    answeredYes(p, personAge(p, startDate)).forEach((q) => keys.add(`${i}:${q}`));
  });
  return keys;
}

/**
 * Có câu hỏi nào VỪA chuyển sang "Có" so với lần quét trước không (PVIAD-262).
 *
 * Dùng để quyết định hiện lại popup chặn: CHỈ khi khách vừa CHỌN "Có" ở một
 * câu — không phải khi đổi từ Có sang Không (bớt đi một khóa, không có khóa
 * nào mới), và không phải khi `persons` đổi tham chiếu vì sửa field khác
 * (cân nặng, số điện thoại...) của một người đang bị chặn.
 */
export function hasNewYesAnswer(
  persons: InsuredPersonValue[],
  prevYesKeys: ReadonlySet<string>,
  startDate: IsoDate | undefined,
): boolean {
  return persons.some((p, i) =>
    answeredYes(p, personAge(p, startDate)).some((q) => !prevYesKeys.has(`${i}:${q}`)),
  );
}
