import { Modal } from 'antd';

import i18n from '../i18n';
import { createApiClient } from './apiClient';
import { USE_MOCK } from './mock';

export type { ApiFetchOptions } from './apiClient';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

// Mock không gọi API nên không bắt buộc cấu hình (VD build trên Vercel
// không có `.env`).
if (!API_BASE_URL && !USE_MOCK) {
  throw new Error(
    'VITE_API_BASE_URL is not configured. Set it in .env.',
  );
}

interface ApiError {
  success?: false;
  error?: { code?: string; message?: string; details?: ApiErrorDetail[] };
  /** Lỗi nghiệp vụ của BE trả phẳng: `{ code, message, details }`. */
  code?: string;
  details?: ApiErrorDetail[];
  message?: string;
  http_code?: number;
}

export interface ApiErrorDetail {
  /** Đường dẫn field theo đúng hình dạng payload đã gửi, VD
   *  `insuredPersons.2.planCode`. */
  field: string;
  message: string;
}

/**
 * Lỗi từ pvi-admin-api, giữ lại `code` và `details` thay vì chỉ `message`.
 *
 * Cần thiết vì BE phân biệt nguyên nhân bằng `code` (không bằng HTTP status)
 * và trả `details[].field` để FE gắn lỗi vào đúng ô của form. Ném `Error`
 * trơn là vứt cả hai thứ đó đi. Vẫn kế thừa `Error` nên chỗ nào chỉ đọc
 * `.message` vẫn chạy như cũ.
 */
export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly details: ApiErrorDetail[];

  constructor(
    message: string,
    status: number,
    code?: string,
    details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const isAdminApiError = (
  err: unknown,
  code?: string,
): err is AdminApiError =>
  err instanceof AdminApiError && (code === undefined || err.code === code);

/**
 * 401 mà FEATURE tự xử, không phải phiên đăng nhập admin hết hạn.
 *
 * Modal "Phiên làm việc hết hạn" bên dưới sinh ra cho luồng admin: nó xoá
 * `sessionStorage` rồi reload, và đó là cách đúng khi token đăng nhập chết.
 * Với tra cứu PPT thì sai cả hai vế — khách chưa từng đăng nhập, và reload
 * không cứu được gì vì thứ hết hạn là token phiên tra cứu, phải quay về Màn 1
 * nhập lại SĐT. Nên 401 mang mã dưới đây được trả về như lỗi nghiệp vụ bình
 * thường (giữ nguyên `code`) để feature tự điều hướng.
 */
const FEATURE_HANDLED_401_CODES = new Set([
  'PPT_LOOKUP_SESSION_INVALID',
  // PVIAD-99: token phiên tra cứu GSM hết hạn → feature đưa khách về tab Tra cứu.
  'GSM_LOOKUP_SESSION_INVALID',
]);

let sessionModalOpen = false;

function showSessionExpiredModal() {
  if (sessionModalOpen) return;
  sessionModalOpen = true;
  Modal.error({
    title: i18n.t('session.expiredTitle'),
    content: i18n.t('session.expiredMessage'),
    okText: i18n.t('session.expiredOk'),
    onOk: () => {
      sessionModalOpen = false;
      sessionStorage.clear();
      window.location.reload();
    },
  });
}

/** pvi-admin-api client (landing BFF). */
const adminApi = createApiClient({
  baseUrl: () => API_BASE_URL,

  decorateHeaders: (headers) => {
    const token = sessionStorage.getItem('accessToken');
    if (token && !headers.Authorization) {
      headers.Authorization = `Bearer ${token}`;
    }
  },

  checkJson: (response, json) => {
    const envelope = json as ApiError | null;
    const code = envelope?.error?.code ?? envelope?.code;
    const is401 =
      response.status === 401 || envelope?.http_code === 401;

    if (is401 && !(code && FEATURE_HANDLED_401_CODES.has(code))) {
      showSessionExpiredModal();
      return new Error('Unauthorized');
    }

    if (!response.ok) {
      return toAdminApiError(response, envelope);
    }

    return undefined;
  },

  // PVIAD-238 — trước đây vứt bỏ hẳn body lỗi thật (chỉ ném
  // `Error('Request failed (status)')`), khiến MỌI lỗi backend cho endpoint
  // trả blob (vd `proposal-draft`) đều hiện cùng 1 toast chung chung, không
  // tra được nguyên nhân thật. `GlobalExceptionFilter` luôn trả JSON ngay
  // cả khi route đáng lẽ trả blob (lỗi xảy ra trước khi render xong) — đọc
  // lại y hệt `checkJson` ở trên.
  blobError: async (response) => {
    const envelope = (await response.json().catch(() => null)) as ApiError | null;
    return toAdminApiError(response, envelope);
  },
});

function toAdminApiError(response: Response, envelope: ApiError | null): AdminApiError {
  const code = envelope?.error?.code ?? envelope?.code;
  const message =
    envelope?.error?.message ??
    envelope?.message ??
    `Request failed (${response.status})`;
  const details = envelope?.error?.details ?? envelope?.details ?? [];
  return new AdminApiError(
    message,
    response.status,
    code,
    Array.isArray(details) ? details : [],
  );
}

export const { apiFetch, apiGet, apiPost } = adminApi;
