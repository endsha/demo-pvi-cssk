import type { MetaItem } from './metas';

/** Danh mục hành chính mock — đủ để đi hết form, không phải dữ liệu thật. */
const CITIES: MetaItem[] = [
  { code: '01', name: 'Thành phố Hà Nội' },
  { code: '79', name: 'Thành phố Hồ Chí Minh' },
  { code: '48', name: 'Thành phố Đà Nẵng' },
  { code: '31', name: 'Thành phố Hải Phòng' },
  { code: '92', name: 'Thành phố Cần Thơ' },
];

const WARDS: Record<string, MetaItem[]> = {
  '01': [
    { code: '00004', name: 'Phường Ba Đình' },
    { code: '00070', name: 'Phường Hoàn Kiếm' },
    { code: '00163', name: 'Phường Cầu Giấy' },
    { code: '00256', name: 'Phường Đống Đa' },
  ],
  '79': [
    { code: '26734', name: 'Phường Sài Gòn' },
    { code: '26740', name: 'Phường Bến Thành' },
    { code: '27139', name: 'Phường Thủ Đức' },
  ],
  '48': [
    { code: '20194', name: 'Phường Hải Châu' },
    { code: '20209', name: 'Phường Thanh Khê' },
  ],
  '31': [
    { code: '11311', name: 'Phường Hồng Bàng' },
    { code: '11329', name: 'Phường Lê Chân' },
  ],
  '92': [
    { code: '31117', name: 'Phường Ninh Kiều' },
    { code: '31120', name: 'Phường Cái Khế' },
  ],
};

const NATIONALITIES: MetaItem[] = [
  { code: 'VN', name: 'Việt Nam', nameEn: 'Vietnam' },
  { code: 'US', name: 'Hoa Kỳ', nameEn: 'United States' },
  { code: 'JP', name: 'Nhật Bản', nameEn: 'Japan' },
  { code: 'KR', name: 'Hàn Quốc', nameEn: 'South Korea' },
  { code: 'CN', name: 'Trung Quốc', nameEn: 'China' },
  { code: 'LA', name: 'Lào', nameEn: 'Laos' },
  { code: 'KH', name: 'Campuchia', nameEn: 'Cambodia' },
  { code: 'DE', name: 'Đức', nameEn: 'Germany' },
];

export function mockMetas(
  type: 'CITY' | 'WARD' | 'QUOC_TICH',
  refCode?: string,
): Promise<MetaItem[]> {
  const items =
    type === 'CITY' ? CITIES : type === 'WARD' ? (WARDS[refCode ?? ''] ?? []) : NATIONALITIES;
  return new Promise((resolve) => setTimeout(() => resolve(items), 200));
}
