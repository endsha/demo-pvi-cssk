import { apiPost } from './http';
import { mockMetas } from './metasMock';
import { USE_MOCK } from './mock';

/** Một dòng danh mục hành chính (model `Meta` của admin-api). */
export interface MetaItem {
  code: string;
  name: string;
  /**
   * Tên tiếng Anh — webview có bản VI và bản EN mà `name` chỉ giữ một ngôn
   * ngữ (PVIAD-315). `metas/list` trả NGUYÊN bản ghi Prisma nên field này có
   * sẵn trong payload, không cần sửa BE cho phần đọc.
   */
  nameEn?: string | null;
}

interface MetaListResponse {
  data?: MetaItem[];
  pagination?: { page: number; pageSize: number; total: number };
}

const META_PAGE_SIZE = 200;
const META_MAX_PAGES = 50;

/**
 * Danh mục hành chính lấy từ `/landing/:partnerCode/metas/list` của admin-api
 * (type `CITY`/`WARD`, `WARD` lọc theo `refCode` = mã tỉnh; `QUOC_TICH` —
 * PVIAD-243 — danh mục Quốc tịch dùng chung với Admin Portal, không lọc theo
 * `refCode`) — dùng chung cho WHL-01 (`cssk_hlb`) và YCBT GSM TripCare
 * (`gsm_lookup`). BE phân trang (`pageSize` ≤ 200) và không trả cờ
 * `hasNextPage`, nên lặp tới khi đủ `pagination.total`.
 */
export async function fetchMetas(
  partnerCode: string,
  type: 'CITY' | 'WARD' | 'QUOC_TICH',
  refCode?: string,
): Promise<MetaItem[]> {
  if (USE_MOCK) return mockMetas(type, refCode);

  const items: MetaItem[] = [];

  for (let page = 1; page <= META_MAX_PAGES; page += 1) {
    const res = await apiPost<MetaListResponse>(
      `/landing/${partnerCode}/metas/list`,
      { type, page, pageSize: META_PAGE_SIZE, ...(refCode ? { refCode } : {}) },
    );
    items.push(...(res.data ?? []));

    const total = res.pagination?.total ?? items.length;
    if (items.length >= total) break;
  }

  return items;
}
