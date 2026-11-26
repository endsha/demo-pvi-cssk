import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { fetchMetas, type MetaItem } from '../utils/metas';

/**
 * Danh mục Quốc tịch — DÙNG CHUNG cho mọi webview (PVIAD-315, BE `Meta` type
 * `QUOC_TICH`, chung với Admin Portal và 4Ps).
 *
 * Đặt ở `src/hooks` chứ không nằm trong `features/<sp>/services`: trước đây
 * mỗi sản phẩm tự lo một kiểu — CSSK gọi `metas/list`, còn SKTT và Nhà tử
 * nhân giữ mảng 17 mã viết cứng. Hệ quả không phải lỗi hiển thị mà là CHẶN
 * BÁN: khách quốc tịch Lào, Campuchia, Nga mua được CSSK nhưng ở SKTT không
 * có mã để chọn. Và admin sửa danh mục trên Portal thì chỉ CSSK thấy.
 *
 * Nhận `partnerCode` qua tham số thay vì tự gọi `useWebviewPartnerCode()`:
 * hook đó đang có BA bản sao (`cssk_hlb/navigation`, `sktt_hlb/services`,
 * `nhatunhan_hlb/services`), chọn một bản là buộc feature này phụ thuộc
 * feature khác.
 */
export const nationalitiesQueryKey = (partnerCode: string) =>
  ['metas', 'QUOC_TICH', partnerCode] as const;

export function useNationalities(partnerCode: string) {
  return useQuery<MetaItem[], Error>({
    queryKey: nationalitiesQueryKey(partnerCode),
    queryFn: () => fetchMetas(partnerCode, 'QUOC_TICH'),
    // Danh mục hành chính gần như không đổi trong một phiên mua — cùng mức
    // với `useCities`/`useWards`.
    staleTime: 30 * 60 * 1000,
  });
}

/**
 * Bỏ dấu + hạ chữ thường để so khớp khi tìm kiếm.
 *
 * PVIAD-315 yêu cầu tìm kiếm hoạt động thống nhất. Filter mặc định của antd
 * so chuỗi NGUYÊN VĂN, nên gõ `viet nam` không bao giờ ra "Việt Nam" — mà
 * gõ không dấu là cách gõ tự nhiên nhất trên bàn phím điện thoại.
 *
 * `normalize('NFD')` tách dấu thành ký tự tổ hợp rồi xoá. Nhưng `đ`/`Đ` KHÔNG
 * phải nguyên âm có dấu — NFD không tách nó, nên phải thay tay; thiếu bước
 * này thì gõ `duc` không ra "Đức".
 */
export function foldAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** `filterOption` cho antd `Select` — khớp cả khi người dùng gõ không dấu. */
export function filterNationalityOption(
  input: string,
  option?: { label?: string; value?: string },
): boolean {
  const needle = foldAccents(input.trim());
  if (!needle) return true;
  return (
    foldAccents(option?.label ?? '').includes(needle) ||
    // Cho gõ luôn mã ISO (`VN`) — nhanh hơn với người nhập liệu quen tay.
    foldAccents(option?.value ?? '').includes(needle)
  );
}

type Lang = 'vi' | 'en';

/**
 * Tên hiển thị của một dòng danh mục theo ngôn ngữ đang chọn.
 *
 * Thiếu `nameEn` thì về `name` (tiếng Việt) chứ không để trống: thà hiện sai
 * ngôn ngữ còn hơn hiện ô rỗng. Hiện mới điền tiếng Anh cho Quốc tịch, các
 * loại danh mục khác vẫn rơi vào nhánh này.
 */
function labelOfItem(item: MetaItem, lang: Lang): string {
  if (lang === 'en' && item.nameEn && item.nameEn.trim()) {
    return item.nameEn.trim();
  }
  return item.name;
}

/**
 * Danh mục Quốc tịch đã dựng sẵn `options` + `labelOf` theo ngôn ngữ hiện
 * tại. Mọi chỗ gọi dùng hook này, KHÔNG tự map `data` — nếu tự map thì logic
 * chọn ngôn ngữ bị nhân bản ở từng sản phẩm, đúng cái bệnh PVIAD-315 nói.
 */
export function useNationalityOptions(partnerCode: string) {
  const { i18n } = useTranslation();
  const query = useNationalities(partnerCode);
  // Cùng quy ước với `LanguageToggle`: chỉ `en` là tiếng Anh, còn lại tiếng Việt.
  const lang: Lang = i18n.language.startsWith('en') ? 'en' : 'vi';

  const options = useMemo(
    () =>
      (query.data ?? []).map((n) => ({
        value: n.code,
        label: labelOfItem(n, lang),
      })),
    [query.data, lang],
  );

  const labelOf = useMemo(() => {
    const byCode = new Map(options.map((o) => [o.value, o.label]));
    /**
     * Mã KHÔNG có trong danh mục thì trả về NGUYÊN MÃ, không trả `—`: cột
     * `nationality` là `String` trơn không khoá ngoại sang `Meta`, đơn cũ có
     * thể giữ mã đã bị tắt, mà người đọc cần thấy đúng thứ đã lưu.
     *
     * Danh mục chưa tải xong cũng rơi vào nhánh này, nên màn xác nhận hiện mã
     * trước rồi thay bằng tên — không nháy `—`.
     */
    return (code: string | undefined): string =>
      code ? byCode.get(code) ?? code : '—';
  }, [options]);

  return { ...query, options, labelOf };
}
