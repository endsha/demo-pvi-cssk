/**
 * Chỉ giữ luồng WHL-01 (Chăm sóc sức khỏe toàn diện), Bước 1–2. URL không
 * có segment đối tác: `/cssk/information`, `/cssk/review`. Mã đối tác gọi
 * API cố định ở `features/cssk_hlb/config.ts` (`PARTNER_CODE`).
 */
const CSSK_HLB_STEPS = ['information', 'review'] as const;
export type CsskHlbStep = (typeof CSSK_HLB_STEPS)[number];

const csskHlbWebview = {
  pattern: '/cssk',
  base: () => '/cssk',
  /** Thứ tự bước wizard — segment URL = key i18n `csskHlb:steps.<key>`. */
  steps: CSSK_HLB_STEPS,
  step: (step: CsskHlbStep) => `/cssk/${step}`,
};

export const PATHS = {
  webviews: {
    csskHlb: csskHlbWebview,
  },
};
