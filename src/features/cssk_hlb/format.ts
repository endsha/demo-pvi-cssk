import dayjs, { type Dayjs } from 'dayjs';

import type { IsoDate } from './types';

const vnd = new Intl.NumberFormat('vi-VN');

/** `1465000` → `1.465.000 VNĐ`. */
export const formatVnd = (amount: number | undefined): string =>
  amount === undefined ? '—' : `${vnd.format(amount)} VNĐ`;

export const formatDate = (value: IsoDate | undefined): string =>
  value ? dayjs(value).format('DD/MM/YYYY') : '—';

/** ISO datetime (có offset) → `hh:mm dd/mm/yyyy`. */
export const formatDateTime = (value: string): string => dayjs(value).format('HH:mm DD/MM/YYYY');

/**
 * `startDate`/`endDate` của Thời hạn bảo hiểm chỉ lưu ngày (`IsoDate`,
 * không có giờ) — 00:00/23:59 là quy ước hiển thị theo BRD §2.2-II
 * (PVIAD-241), không phải giờ thật được chọn hay lưu trữ, nên gắn tĩnh lúc
 * hiển thị thay vì sửa `endDateOf`/kiểu `IsoDate` sang datetime.
 */
export const formatTermStart = (value: IsoDate | undefined): string =>
  value ? `${formatDate(value)} 00:00` : '—';
export const formatTermEnd = (value: IsoDate | undefined): string =>
  value ? `${formatDate(value)} 23:59` : '—';

/**
 * Props cho `Form.Item` bọc `DatePicker` — form giữ `YYYY-MM-DD` string
 * (serializable cho store) thay vì Dayjs.
 */
export const isoDateItemProps = {
  getValueProps: (value?: IsoDate) => ({ value: value ? dayjs(value) : undefined }),
  normalize: (value: Dayjs | null) => (value ? value.format('YYYY-MM-DD') : undefined),
};
