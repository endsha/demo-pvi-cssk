import type { Rule } from 'antd/es/form';
import type { TFunction } from 'i18next';

import { CCCD_12_RE, CMND_9_RE, IDENTITY_PASSPORT_RE } from '../../../utils/validators';
import type { IdType } from '../config';

/** Rule số định danh theo loại — PVIAD-344 đồng nhất 3 webview HLB (CSSKTD,
 *  SKTT, NTN): CMND đúng 9 chữ số; CCCD đúng 12 chữ số; Hộ chiếu 6–12 ký tự
 *  chữ in hoa + số, có ít nhất 1 chữ cái và 1 chữ số (PVIAD-343; ô nhập tự
 *  viết hoa qua `normalize` của Form.Item). */
const PATTERNS = {
  cmnd: { pattern: CMND_9_RE, messageKey: 'validation.cmnd' },
  cccd: { pattern: CCCD_12_RE, messageKey: 'validation.cccd' },
  passport: { pattern: IDENTITY_PASSPORT_RE, messageKey: 'validation.passport' },
} as const satisfies Record<IdType, { pattern: RegExp; messageKey: string }>;

export const idNumberRules = (
  idType: IdType | undefined,
  t: TFunction<'csskHlb'>,
): Rule[] => {
  const { pattern, messageKey } = PATTERNS[idType ?? 'cccd'];
  return [
    { required: true, message: t('validation.required') },
    { pattern, message: t(messageKey) },
  ];
};
