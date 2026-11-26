/**
 * WHL-01 — Bảo hiểm Chăm sóc sức khỏe toàn diện, bán qua webview đối tác
 * (hiện tại là Hong Leong Bank). BRD: Confluence "WHL-01 Chăm sóc sức khỏe
 * toàn diện".
 *
 * Landing gọi `pvi-admin-api` qua landing proxy
 * (`/landing/:partnerCode/cssk/*`). URL landing không có segment đối tác
 * (`/cssk/*`) nên mã đối tác gọi API cố định ở `PARTNER_CODE`. Xem
 * `services/csskHlbService.ts`.
 */

/** Mã đối tác trên đường dẫn API (`/landing/<PARTNER_CODE>/...`). */
export const PARTNER_CODE = 'hlbvn';

/** Segment sản phẩm trên URL landing và trên đường dẫn API
 *  (`Product.landingSlug` phía BE). */
export const LANDING_PRODUCT_SLUG = 'cssk';

/**
 * `Product.slug` trong danh mục — KHÁC `LANDING_PRODUCT_SLUG` ở trên.
 *
 * `LANDING_PRODUCT_SLUG` là đoạn đường dẫn riêng của webview này
 * (`/hlbvn/cssk/...`), còn đây là định danh sản phẩm trong hệ thống, dùng
 * cho các bề mặt DÙNG CHUNG của admin-api — nơi sản phẩm đi trên URL thay
 * vì nằm trong code. Hai giá trị có thể trùng nhau ở sản phẩm khác, nhưng
 * gộp làm một thì sản phẩm đầu tiên có chúng khác nhau sẽ gãy âm thầm.
 *
 * PVIAD-312 — thống nhất dùng Mã PIAS làm `Product.slug` cho WHL-01/WHL-02
 * (field "Slug sản phẩm" trên Portal) thay vì chuỗi tự đặt: chuỗi tự đặt
 * trước đây (`cssk-toan-dien`) không khớp giá trị Portal thật sự đang lưu
 * (bị để sót = Mã PIAS lúc tạo sản phẩm), khiến `cskh-requests` luôn 404
 * "Không tìm thấy đối tác hoặc sản phẩm". Mã PIAS vừa là định danh DUY NHẤT
 * có sẵn, vừa khớp đúng field Portal hiện có — không còn 2 nguồn có thể
 * lệch nhau.
 */
export const PRODUCT_SLUG = '010704';

// ── Chương trình (BRD §1.2) ───────────────────────────────────────────────

/** Mã chương trình khớp BE `HONG_LEONG_PLANS`. Thứ tự = STBH giảm dần. */
export const PLAN_CODES = [
  'HL_KIM_CUONG',
  'HL_VANG',
  'HL_TITAN',
  'HL_BAC',
  'HL_DONG',
] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** Hạng chương trình — số lớn hơn = STBH cao hơn. Dùng cho rule NĐBH < 18
 *  tuổi chỉ được chọn chương trình ≤ NĐBH số 1. */
export const PLAN_RANK: Record<PlanCode, number> = {
  HL_KIM_CUONG: 5,
  HL_VANG: 4,
  HL_TITAN: 3,
  HL_BAC: 2,
  HL_DONG: 1,
};

/** Quyền lợi chính (bắt buộc) + bổ sung (tickbox). Mã = mã quyền lợi PIAS. */
export const MAIN_BENEFITS = ['accident', 'inpatient'] as const;
export const OPTIONAL_BENEFITS = [
  'outpatient',
  'dental',
  'maternity',
  'deathIllness',
] as const;
export type MainBenefit = (typeof MAIN_BENEFITS)[number];
export type OptionalBenefit = (typeof OPTIONAL_BENEFITS)[number];
export type Benefit = MainBenefit | OptionalBenefit;

export const BENEFIT_PIAS_CODE: Record<Benefit, string> = {
  accident: '0401',
  inpatient: '0404',
  outpatient: '0405',
  dental: '0407',
  maternity: '0408',
  deathIllness: '0410',
};

/**
 * STBH/người/năm (VNĐ) theo chương trình. `null` = không áp dụng.
 * BE không có endpoint public đọc ma trận STBH (`plan-coverage-classes` chỉ
 * SUPER_ADMIN) nên landing giữ bảng tĩnh theo BRD §1.2 / Phụ lục 05.
 */
export const SUM_INSURED: Record<PlanCode, Record<Benefit, number | null>> = {
  HL_KIM_CUONG: {
    accident: 600_000_000,
    inpatient: 600_000_000,
    outpatient: 20_000_000,
    dental: 6_000_000,
    maternity: 20_000_000,
    deathIllness: 600_000_000,
  },
  HL_VANG: {
    accident: 400_000_000,
    inpatient: 400_000_000,
    outpatient: 16_000_000,
    dental: 4_800_000,
    maternity: 16_000_000,
    deathIllness: 400_000_000,
  },
  HL_TITAN: {
    accident: 200_000_000,
    inpatient: 200_000_000,
    outpatient: 10_000_000,
    dental: 3_000_000,
    maternity: 10_000_000,
    deathIllness: 200_000_000,
  },
  HL_BAC: {
    accident: 160_000_000,
    inpatient: 160_000_000,
    outpatient: 8_000_000,
    dental: 2_400_000,
    maternity: null,
    deathIllness: 160_000_000,
  },
  HL_DONG: {
    accident: 100_000_000,
    inpatient: 100_000_000,
    outpatient: 5_000_000,
    dental: 1_500_000,
    maternity: null,
    deathIllness: 100_000_000,
  },
};

// ── Tuổi (BRD §1.1) ───────────────────────────────────────────────────────

export const MIN_AGE_DAYS = 15;
/** Tuổi tròn (PVIAD-347) tối đa trên webview. BE cho tới 65 (nhóm 61–65 chỉ dành tham gia liên
 *  tục) — webview chặn ở 60 theo BRD. */
export const MAX_AGE = 60;
export const ADULT_AGE = 18;
export const MATERNITY_MIN_AGE = 18;
export const MATERNITY_MAX_AGE = 45;
export const MATERNITY_PLANS: readonly PlanCode[] = ['HL_KIM_CUONG', 'HL_VANG', 'HL_TITAN'];
/** NĐBH dưới 10 tuổi áp dụng đồng chi trả 30% (BRD §1.5). */
export const CO_PAY_MAX_AGE = 10;
export const MAX_INSURED_PERSONS = 10;

// ── Quan hệ ───────────────────────────────────────────────────────────────

/** NĐBH số 1 ↔ Bên mua bảo hiểm (PVIAD-242 — bỏ "other", không ai chọn
 *  được giá trị không xác định cho người mua bảo hiểm cho chính mình). */
export const RELATION_TO_BUYER = ['self', 'parent', 'spouse', 'child'] as const;
export type RelationToBuyer = (typeof RELATION_TO_BUYER)[number];

/** PVIAD-360 — NĐBH từ số 2 cũng khai quan hệ với Bên mua (trước đây: với
 *  NĐBH số 1), nhưng không có "Bản thân" — chỉ NĐBH số 1 có thể là Bên mua. */
export const RELATION_TO_BUYER_SECONDARY = ['parent', 'spouse', 'child'] as const;

/** Người thụ hưởng ↔ NĐBH — khớp BE `HL_BENEFICIARY_RELATIONSHIPS`. */
export const BENEFICIARY_RELATION = ['self', 'parent', 'spouse', 'child'] as const;
export type BeneficiaryRelation = (typeof BENEFICIARY_RELATION)[number];

/** PVIAD-344 — đồng nhất Loại định danh với NTN: CMND / CCCD / Hộ chiếu. */
export const ID_TYPES = ['cmnd', 'cccd', 'passport'] as const;
export type IdType = (typeof ID_TYPES)[number];

/** PVIAD-254 — Đối tượng xuất hóa đơn. Mặc định "Cá nhân" (AC2). */
export const INVOICE_SUBJECT_TYPES = ['individual', 'passport', 'organization'] as const;

/** Mã quốc tịch mặc định cho NĐBH mới — danh sách đầy đủ lấy qua
 *  `useNationalityOptions` (PVIAD-243 / PVIAD-315, BE `Meta` type
 *  `QUOC_TICH`, tên tiếng Anh ở `refData.nameEn`). */
export const DEFAULT_NATIONALITY = 'VN';

// ── Câu hỏi sức khỏe (BRD §1.6 + §2.2-III.b) ──────────────────────────────

/** Câu Có/Không — trả lời Có → chặn riêng NĐBH đó. Câu 8, 9 tách từng mục. */
export const BLOCKING_QUESTIONS = [
  'q2', 'q3', 'q4', 'q5', 'q6', 'q7',
  'q8a', 'q8b', 'q8c', 'q8d', 'q8e', 'q8f', 'q8g', 'q8h', 'q8i',
  'q9a', 'q9b', 'q9c', 'q9d', 'q9e', 'q9f',
] as const;
/** Câu Có/Không chỉ hỏi NĐBH nữ — Có → chặn. */
export const FEMALE_BLOCKING_QUESTIONS = ['q10Complication', 'q10Breast'] as const;
export type BlockingQuestion =
  | (typeof BLOCKING_QUESTIONS)[number]
  | (typeof FEMALE_BLOCKING_QUESTIONS)[number];

/** Nhóm hiển thị — câu 8, 9 có tiêu đề chung + các mục con. */
export const QUESTION_GROUPS: { titleKey?: string; items: readonly BlockingQuestion[] }[] = [
  { items: ['q2', 'q3', 'q4', 'q5', 'q6', 'q7'] },
  { titleKey: 'q8', items: ['q8a', 'q8b', 'q8c', 'q8d', 'q8e', 'q8f', 'q8g', 'q8h', 'q8i'] },
  { titleKey: 'q9', items: ['q9a', 'q9b', 'q9c', 'q9d', 'q9e', 'q9f'] },
];

// ── Lưu ý sản phẩm (BRD §1.5) ─────────────────────────────────────────────

/**
 * PVIAD-358 — mỗi dòng chỉ hiện khi áp dụng cho ít nhất một NĐBH:
 * `benefit` = quyền lợi bổ sung phải được chọn; `maxAge` = tuổi tròn tối đa
 * tại ngày bắt đầu. Không khai = thuộc quyền lợi chính, luôn hiện.
 */
export const WAITING_PERIODS: {
  key: string;
  days: number | null;
  benefit?: OptionalBenefit;
  maxAge?: number;
}[] = [
  { key: 'accident', days: null },
  { key: 'specialDisease', days: 365 },
  { key: 'childRespiratory', days: 180, maxAge: 6 },
  { key: 'otherIllness', days: 30 },
  { key: 'miscarriage', days: 60, benefit: 'maternity' },
  { key: 'childbirth', days: 365, benefit: 'maternity' },
  { key: 'deathSpecialDisease', days: 730, benefit: 'deathIllness' },
  { key: 'deathOtherIllness', days: 30, benefit: 'deathIllness' },
];

// ── Thanh toán ────────────────────────────────────────────────────────────

/** Cổng thanh toán PGW. BRD: "giữ nguyên danh sách phương thức hiện có" —
 *  TODO(BFF): lấy danh sách từ BE khi PGW map sản phẩm 010704HL. */
export const PAYMENT_GATEWAYS = ['VNPAY'] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const;

/** PVIAD-290 — File PDF Quy tắc bảo hiểm của sản phẩm (tài liệu tĩnh ở
 *  `public/documents/qtbh/`, cùng origin với webview). */
export const RULES_DOC_URL = '/documents/qtbh/QTBH_CSSKTD_1.7.2025.pdf';
