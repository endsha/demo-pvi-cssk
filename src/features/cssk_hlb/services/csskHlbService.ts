import { apiGet, apiPost } from '../../../utils/http';
import { fetchMetas } from '../../../utils/metas';
import { USE_MOCK } from '../../../utils/mock';
import {
  LANDING_PRODUCT_SLUG,
  PRODUCT_SLUG,
  type OptionalBenefit,
  type PlanCode,
  type RelationToBuyer,
} from '../config';
import type {
  BlockedInsured,
  BuyerValue,
  Gender,
  InsuredPersonValue,
  InvoiceValue,
  IsoDate,
  UtmValue,
} from '../types';
import {
  fromApiPlanCode,
  toApiBlockedInsured,
  toApiBuyer,
  toApiInvoice,
  toApiOrderInsured,
  toApiQuoteInsured,
  toApiUtm,
} from './csskHlbAdapter';
import { csskHlbMock } from './csskHlbMock';

/**
 * WHL-01 — landing gọi `pvi-admin-api` qua landing proxy
 * `/landing/:partnerCode/cssk/*` (module `src/bh-cssk`). Trước đây gọi thẳng
 * `pvi-partners-api` (4P); đã chuyển vì 4P không có callback thanh toán và
 * luật nghiệp vụ chỉ chạy ở FE.
 *
 * Bề mặt BE: `quote`, `orders` (tạo đơn + khởi tạo thanh toán VNPay trong
 * CÙNG 1 lần gọi, trả `paymentUrl`), `orders/:id/status` và `cskh-requests`
 * (bề mặt CSKH dùng chung). GYCBH bản nháp (`proposal-draft`) là PDF sinh
 * từ dữ liệu Step 1 cho từng NĐBH, KHÔNG tạo đơn — xem `docs/plans/cssk-hlb-landing-plan.md`.
 *
 *   - Turnstile (`x-turnstile-token`): chỉ ở bước tạo đơn, không ở quote.
 *   - Không có mã truy cập đơn: webview đi một chiều, không có bước xem lại
 *     hay sửa đơn.
 *
 * Bản demo mặc định chạy mock (tắt bằng `VITE_USE_MOCK=false`), xem
 * `utils/mock.ts`.
 */

const productBase = (partnerCode: string) =>
  `/landing/${partnerCode}/${LANDING_PRODUCT_SLUG}`;

/** Bề mặt DÙNG CHUNG cho mọi sản phẩm — đi theo `Product.slug`, không theo
 *  đường dẫn riêng của webview. */
const sharedBase = (partnerCode: string) =>
  `/landing/${partnerCode}/${PRODUCT_SLUG}`;

const turnstileHeader = (token: string) => ({ 'x-turnstile-token': token });

// ── Tính phí ──────────────────────────────────────────────────────────────

export interface QuoteInput {
  startDate: IsoDate;
  insuredPersons: {
    birthDate: IsoDate;
    gender: Gender;
    planCode: PlanCode;
    optInBenefits: Record<OptionalBenefit, boolean>;
    /** Bắt buộc BE nhận được với MỌI NĐBH (`assertRelationPositions`, R1 —
     *  PVIAD-360) — thiếu thì `quote` báo lỗi quan hệ. */
    relationToBuyer?: RelationToBuyer;
  }[];
}

export interface QuotePerson {
  index: number;
  /** Tuổi tròn (PVIAD-347, sàn 1) tại ngày bắt đầu. */
  age: number;
  mainPremium: number;
  supplementaryPremium: number;
  totalPremium: number;
}

export interface QuoteResult {
  insuredPersons: QuotePerson[];
  totalPremium: number;
}

interface ApiQuoteResponse {
  insuredPersons: {
    planCode: string;
    ageAtStart: number;
    mainPremium: number;
    supplementaryPremium: number;
    totalPremium: number;
  }[];
  totalPremium: number;
}

// ── Đơn hàng ──────────────────────────────────────────────────────────────

export interface SaveOrderInput {
  startDate: IsoDate;
  buyer: BuyerValue;
  insuredPersons: InsuredPersonValue[];
  /** `null` = không xuất hóa đơn. */
  invoice: InvoiceValue | null;
  utm: UtmValue;
}

/** Body dùng chung cho tạo đơn và xem bản nháp — cùng một hình dạng payload. */
const toOrderBody = (input: SaveOrderInput) => {
  const invoice = toApiInvoice(input.invoice);
  const utm = toApiUtm(input.utm);

  return {
    startDate: input.startDate,
    buyer: toApiBuyer(input.buyer),
    insuredPersons: input.insuredPersons.map((person) => toApiOrderInsured(person)),
    ...(invoice ? { invoice } : {}),
    ...(utm ? { utm } : {}),
  };
};

export interface OrderResult {
  orderId: string;
  /** Mã đơn hàng hiển thị cho KH (VD `CSSK-20260923-A1B2C3`). */
  orderCode: string;
  totalPremium: number;
  /** Ngày bắt đầu hiệu lực, `YYYY-MM-DD`. */
  startDate: IsoDate;
  /** Ngày kết thúc hiệu lực, `YYYY-MM-DD`. */
  endDate: IsoDate;
  /** VNPay hosted checkout — admin-api tạo giao dịch NGAY khi ghi đơn (Phase
   *  4), không có bước "khởi tạo thanh toán" riêng ở BE. */
  paymentUrl: string;
}

/** Định danh đơn cho các API theo đơn. */
export type OrderRef = Pick<OrderResult, 'orderId'>;

export interface PaymentResult {
  paymentUrl: string;
}

/** Khớp NGUYÊN VĂN `CsskOrderStatus` của admin-api (`cssk-order.service.ts`)
 *  — BE trả `AWAITING_PAYMENT`, không phải `PENDING_PAYMENT`. Sai 1 ký tự ở
 *  đây là `ResultPage` tra `STATUS_UI` ra `undefined` rồi vỡ trang ngay lúc
 *  khách vừa quay về (đúng lúc BE trả trạng thái này nhiều nhất). */
export type OrderStatus = 'AWAITING_PAYMENT' | 'PROCESSING' | 'ISSUED' | 'FAILED';

export interface CertificateItem {
  index: number;
  fullName: string;
  planCode: PlanCode;
  /** `null` khi PIAS chưa trả số GCNBH. */
  certificateNo: string | null;
  certificateUrl: string | null;
}

interface ApiOrderStatusResponse {
  orderId: string;
  orderCode: string;
  status: OrderStatus;
  insureds: { fullName: string; planCode: string }[];
  /** 1 GCNBH cho CẢ đơn (D2) — CÙNG số/link cho mọi NĐBH, không phải theo
   *  từng người. `undefined` khi PIAS chưa trả (kể cả khi status=ISSUED —
   *  admin-api chưa nối bước lấy số GCN, xem docblock `getOrderStatus`). */
  certificateNo?: string;
  certificateUrl?: string;
}

export interface OrderStatusResult {
  orderId: string;
  orderCode: string;
  status: OrderStatus;
  certificates: CertificateItem[];
}

// ── Lead (form để lại thông tin) ──────────────────────────────────────────

export interface LeadInput {
  fullName: string;
  phone: string;
  email?: string;
  content?: string;
  utm: UtmValue;
  buyer: BuyerValue;
  /**
   * MỌI NĐBH bị chặn trong đơn, không phải người đầu tiên.
   *
   * Khách chỉ để lại thông tin MỘT lần cho cả đơn, nên một yêu cầu CSKH
   * phải chở được hết — xem `InformationPage.handleFinish`.
   */
  blockedInsureds: BlockedInsured[];
}

// ── Danh mục địa chỉ ──────────────────────────────────────────────────────

export interface Province {
  code: string;
  name: string;
}

export interface Ward {
  code: string;
  name: string;
}

export const csskHlbService = {
  quote: async (partnerCode: string, input: QuoteInput): Promise<QuoteResult> => {
    if (USE_MOCK) return csskHlbMock.quote(input);

    const res = await apiPost<ApiQuoteResponse>(`${productBase(partnerCode)}/quote`, {
      startDate: input.startDate,
      insuredPersons: input.insuredPersons.map((person) =>
        toApiQuoteInsured({ ...person, optIn: person.optInBenefits }),
      ),
    });

    return {
      totalPremium: res.totalPremium,
      insuredPersons: res.insuredPersons.map((person, index) => ({
        index,
        age: person.ageAtStart,
        mainPremium: person.mainPremium,
        supplementaryPremium: person.supplementaryPremium,
        totalPremium: person.totalPremium,
      })),
    };
  },

  /**
   * Tạo đơn. Không có nhánh cập nhật: webview đi một chiều, khách quay lại
   * sửa thì tạo đơn mới.
   */
  saveOrder: async (
    partnerCode: string,
    input: SaveOrderInput,
    turnstileToken: string,
  ): Promise<OrderResult> => {
    if (USE_MOCK) return csskHlbMock.saveOrder(input);

    return apiPost<OrderResult>(
      `${productBase(partnerCode)}/orders`,
      toOrderBody(input),
      { headers: turnstileHeader(turnstileToken) },
    );
  },

  /**
   * GYCBH bản nháp (PDF) của NĐBH thứ `index` trong `input`. Không tạo đơn,
   * không Turnstile — hạn mức theo IP ở BE. Mock trả `null` để bản dev không
   * giả lập một tài liệu thật (UI báo "đang được cập nhật").
   */
  fetchProposal: (
    partnerCode: string,
    index: number,
    input: SaveOrderInput,
  ): Promise<Blob | null> => {
    if (USE_MOCK) return Promise.resolve(null);

    return apiPost<Blob>(
      `${productBase(partnerCode)}/proposal-draft`,
      { ...toOrderBody(input), index },
      { responseType: 'blob' },
    );
  },

  /**
   * KHÔNG gọi admin-api: giao dịch VNPay đã được tạo NGAY lúc `saveOrder`
   * (Phase 4 — 1 lần gọi Hub duy nhất, không có endpoint "khởi tạo thanh
   * toán" riêng cho 1 đơn đã tồn tại). `initPayment` giữ lại như 1 lớp
   * mỏng thay vì xóa hẳn để `PaymentPage`/`useInitPayment` (mutation +
   * trạng thái loading) không phải đổi cấu trúc — chỉ đổi nguồn dữ liệu.
   */
  initPayment: (
    _partnerCode: string,
    order: Pick<OrderResult, 'orderId' | 'paymentUrl'>,
  ): Promise<PaymentResult> => {
    if (USE_MOCK) return csskHlbMock.initPayment(order.orderId);
    if (!order.paymentUrl) {
      return Promise.reject(
        new Error('Đơn hàng chưa có liên kết thanh toán. Vui lòng thử lại.'),
      );
    }
    return Promise.resolve({ paymentUrl: order.paymentUrl });
  },

  /**
   * `waitMs` — long-polling (2026-09-27): thay vì gọi lại theo nhịp cố định
   * ở client, admin-api GIỮ request lại tới khi trạng thái đổi hoặc hết
   * ngân sách chờ (kẹp về 20s phía BE — xem `CsskOrderService.
   * getOrderStatus`). Bỏ trống = đọc 1 lần, trả ngay (dùng khi không cần
   * chờ, VD lần gọi đầu tiên khi vào ResultPage).
   */
  getOrderStatus: async (
    partnerCode: string,
    order: OrderRef,
    waitMs?: number,
  ): Promise<OrderStatusResult> => {
    if (USE_MOCK) return csskHlbMock.getOrderStatus(order.orderId);

    const query = waitMs ? `?waitMs=${waitMs}` : '';
    const res = await apiGet<ApiOrderStatusResponse>(
      `${productBase(partnerCode)}/orders/${order.orderId}/status${query}`,
    );
    return {
      orderId: res.orderId,
      orderCode: res.orderCode,
      status: res.status,
      certificates: res.insureds.map((insured, index) => ({
        index,
        fullName: insured.fullName,
        planCode: fromApiPlanCode(insured.planCode),
        certificateNo: res.certificateNo ?? null,
        certificateUrl: res.certificateUrl ?? null,
      })),
    };
  },

  /**
   * Khách bị chặn ở bước khai báo sức khỏe để lại thông tin nhờ tư vấn.
   *
   * Đi qua bề mặt CSKH DÙNG CHUNG (`/:partnerCode/:productSlug/
   * cskh-requests`), không phải một route `leads` riêng của sản phẩm này:
   * yêu cầu gọi lại thì sản phẩm nào cũng cần, dựng riêng cho từng sản phẩm
   * là nhân bản cùng một thứ.
   *
   * Qua Turnstile như tạo đơn — form mở công khai nên không có gì ngăn bot.
   */
  submitLead: async (
    partnerCode: string,
    input: LeadInput,
    turnstileToken: string,
  ): Promise<void> => {
    if (USE_MOCK) return csskHlbMock.submitLead();

    const utm = toApiUtm(input.utm);

    await apiPost<{ id: string }>(
      `${sharedBase(partnerCode)}/cskh-requests`,
      {
        fullName: input.fullName,
        phone: input.phone,
        ...(input.email ? { email: input.email } : {}),
        ...(input.content ? { content: input.content } : {}),
        // Phần riêng của CSSK nằm gọn trong `payload` — lõi CSKH không biết
        // và không cần biết hình dạng của nó.
        payload: {
          buyer: toApiBuyer(input.buyer),
          blockedInsureds: input.blockedInsureds.map(toApiBlockedInsured),
          ...(utm ? { utm } : {}),
        },
        // Nhãn hiện ngay ở màn danh sách để tư vấn viên biết ca nặng hay
        // nhẹ trước khi nhấc máy. BE tự bỏ trùng.
        tags: input.blockedInsureds.flatMap(({ yesAnswers }) => yesAnswers),
      },
      { headers: turnstileHeader(turnstileToken) },
    );
  },

  fetchProvinces: async (partnerCode: string): Promise<Province[]> =>
    fetchMetas(partnerCode, 'CITY'),

  fetchWards: async (partnerCode: string, provinceCode: string): Promise<Ward[]> =>
    fetchMetas(partnerCode, 'WARD', provinceCode),

};

export { fromApiPlanCode };
