import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Direct-import — NOT via the `../../wizard` barrel (see
// `.claude/rules/partner-scoping.md`).
import { withDraftPersist } from '../../wizard/persist';
import type { OrderResult, QuoteResult } from './services/csskHlbService';
import type { InformationFormValues, UtmValue } from './types';

interface CsskHlbState {
  form: InformationFormValues;
  utm: UtmValue;
  informationCompleted: boolean;
  reviewConfirmed: boolean;
  /** Snapshot đơn đã tạo ở BE (kèm `orderToken`) — Step 2/3 + màn kết quả
   *  đọc; persist để quay về từ cổng thanh toán vẫn gọi được API theo đơn. */
  order?: OrderResult;
  /** Phí từng NĐBH lúc tạo đơn — Step 2 hiển thị. */
  quote?: QuoteResult;
  updatedAt: number;

  setForm: (form: InformationFormValues) => void;
  setUtm: (utm: UtmValue) => void;
  /** Step 1 "Tiếp tục" — CHỈ lưu phí tính được, KHÔNG tạo đơn (đơn + giao
   *  dịch VNPay chỉ tạo khi khách bấm "Xác nhận" ở Review, xem
   *  `confirmReview`). */
  completeInformation: (quote: QuoteResult) => void;
  /** Review "Xác nhận và thanh toán" — đơn vừa tạo xong ở BE (kèm
   *  `paymentUrl`). */
  confirmReview: (order: OrderResult) => void;
  /** Bỏ đơn + tiến trình, GIỮ dữ liệu form + UTM — dùng khi token đơn hết
   *  hạn: KH về Bước 1 gửi lại là tạo đơn mới. */
  restart: () => void;
  reset: () => void;
}

const emptyForm: InformationFormValues = {
  buyer: {},
  insuredPersons: [],
  invoice: { wanted: false },
};

const initialState = {
  form: emptyForm,
  utm: {},
  informationCompleted: false,
  reviewConfirmed: false,
  order: undefined,
  quote: undefined,
  updatedAt: 0,
};

export const useCsskHlbStore = create<CsskHlbState>()(
  persist(
    (set) => ({
      ...initialState,
      setForm: (form) => set({ form, updatedAt: Date.now() }),
      setUtm: (utm) => set({ utm, updatedAt: Date.now() }),
      completeInformation: (quote) =>
        set({
          quote,
          informationCompleted: true,
          // Sửa Step 1 → phải xác nhận lại cam kết ở Step 2.
          reviewConfirmed: false,
          updatedAt: Date.now(),
        }),
      confirmReview: (order) =>
        set({ order, reviewConfirmed: true, updatedAt: Date.now() }),
      restart: () =>
        set((s) => ({ ...initialState, form: s.form, utm: s.utm, updatedAt: Date.now() })),
      reset: () => {
        set({ ...initialState, updatedAt: Date.now() });
        useCsskHlbStore.persist.clearStorage();
      },
    }),
    withDraftPersist<CsskHlbState>('pvi-cssk-hlb-draft', {
      // Webview đối tác → tab session, không lưu trên thiết bị dùng chung.
      storage: 'session',
      // Không persist PII + khai báo sức khỏe. Chỉ giữ tiến trình + snapshot
      // đơn để quay về từ cổng thanh toán (full reload) vẫn vào được màn kết
      // quả. Reload giữa Step 1–2 → guard đưa về Step 1 nhập lại.
      partialize: (state) => ({ ...state, form: emptyForm }),
    }),
  ),
);

// Không đăng ký `registerPartnerScopedDraft`: webview WHL-01 nằm ngoài luồng
// `/partner/:slug` (không có partner scope để đồng bộ). Cách ly theo tab nhờ
// sessionStorage + chỉ 1 đối tác (`hlbvn`).
