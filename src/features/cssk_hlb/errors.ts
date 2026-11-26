import type { ApiErrorDetail } from '../../utils/http';

/** Mã lỗi của `pvi-admin-api` mà UI phản ứng riêng (module `src/bh-cssk`). */
export const ERROR_CODES = {
  healthDeclarationBlocked: 'CSSK_HEALTH_DECLARATION_BLOCKED',
  ageNotEligible: 'CSSK_AGE_NOT_ELIGIBLE',
  relationInvalid: 'CSSK_RELATION_INVALID',
  planExceedsPrimary: 'CSSK_PLAN_EXCEEDS_PRIMARY',
  benefitNotEligible: 'CSSK_BENEFIT_NOT_ELIGIBLE',
  startDateInvalid: 'CSSK_START_DATE_INVALID',
  duplicateInsured: 'CSSK_DUPLICATE_INSURED',
  partnerNotFound: 'CSSK_PARTNER_NOT_FOUND',
} as const;

/**
 * `details[].field` của BE → NamePath antd. Chấp nhận cả dạng chấm
 * (`insuredPersons.0.fullName`) lẫn ngoặc (`insuredPersons[0].fullName`);
 * segment toàn số → index mảng.
 */
export const fieldPathOf = (field: string): (string | number)[] =>
  field
    .split(/[.[\]]/)
    .filter(Boolean)
    .map((seg) => (/^\d+$/.test(seg) ? Number(seg) : seg));

/**
 * NĐBH bị chặn thẩm định theo `CSSK_HEALTH_DECLARATION_BLOCKED` — field dạng
 * `insuredPersons.<i>.questionnaire.answers.<q>`. `null` nếu không có dòng
 * nào khớp (UI rơi về toast).
 */
export function blockedInsuredIndex(details: ApiErrorDetail[]): number | null {
  for (const d of details) {
    const [root, index, section] = fieldPathOf(d.field);
    if (root === 'insuredPersons' && typeof index === 'number' && section === 'questionnaire') {
      return index;
    }
  }
  return null;
}
