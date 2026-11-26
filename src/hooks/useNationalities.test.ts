import { describe, expect, it } from 'vitest';

import { filterNationalityOption, foldAccents } from './useNationalities';

/**
 * PVIAD-315 yêu cầu "chức năng tìm kiếm Quốc tịch hoạt động thống nhất".
 * Filter mặc định của antd so chuỗi nguyên văn, nên gõ không dấu — cách gõ tự
 * nhiên nhất trên bàn phím điện thoại — không bao giờ khớp.
 */
describe('foldAccents', () => {
  it('bỏ dấu nguyên âm tiếng Việt', () => {
    expect(foldAccents('Việt Nam')).toBe('viet nam');
    expect(foldAccents('Ấn Độ')).toBe('an do');
    expect(foldAccents('Thổ Nhĩ Kỳ')).toBe('tho nhi ky');
  });

  it('bỏ cả đ/Đ — NFD KHÔNG tách ký tự này', () => {
    // Thiếu bước thay tay thì `foldAccents('Đức')` ra `đuc`, và gõ `duc`
    // không khớp. Đây là ca dễ sót nhất vì ba dòng trên vẫn pass.
    expect(foldAccents('Đức')).toBe('duc');
    expect(foldAccents('Đan Mạch')).toBe('dan mach');
    expect(foldAccents('đảo')).toBe('dao');
  });

  it('giữ nguyên chuỗi không dấu, chỉ hạ chữ thường', () => {
    expect(foldAccents('Singapore')).toBe('singapore');
    expect(foldAccents('CHINA')).toBe('china');
  });

  it('xử lý được ký tự có dấu ngoài tiếng Việt', () => {
    // Tên trong danh mục 4Ps có cả `Curaçao`, `Åland Islands`, `Türkiye`.
    expect(foldAccents('Curaçao')).toBe('curacao');
    expect(foldAccents('Åland Islands')).toBe('aland islands');
    expect(foldAccents('Türkiye')).toBe('turkiye');
  });
});

describe('filterNationalityOption', () => {
  const vn = { value: 'VN', label: 'Việt Nam' };
  const de = { value: 'DE', label: 'Đức' };
  const sg = { value: 'SG', label: 'Singapore' };

  it('khớp khi gõ KHÔNG dấu', () => {
    expect(filterNationalityOption('viet nam', vn)).toBe(true);
    expect(filterNationalityOption('duc', de)).toBe(true);
  });

  it('khớp khi gõ CÓ dấu', () => {
    expect(filterNationalityOption('Việt', vn)).toBe(true);
    expect(filterNationalityOption('Đức', de)).toBe(true);
  });

  it('khớp giữa chuỗi, không chỉ đầu chuỗi', () => {
    expect(filterNationalityOption('nam', vn)).toBe(true);
    expect(filterNationalityOption('gapore', sg)).toBe(true);
  });

  it('khớp cả mã ISO', () => {
    expect(filterNationalityOption('vn', vn)).toBe(true);
    expect(filterNationalityOption('DE', de)).toBe(true);
  });

  it('không khớp thì trả false', () => {
    expect(filterNationalityOption('thai', vn)).toBe(false);
    expect(filterNationalityOption('zzz', de)).toBe(false);
  });

  it('ô tìm kiếm rỗng hoặc chỉ khoảng trắng → hiện hết', () => {
    // Trả false ở đây là danh sách trắng xoá lúc người dùng xoá hết chữ.
    expect(filterNationalityOption('', vn)).toBe(true);
    expect(filterNationalityOption('   ', vn)).toBe(true);
  });

  it('option thiếu label/value không làm vỡ filter', () => {
    expect(filterNationalityOption('vn', undefined)).toBe(false);
    expect(filterNationalityOption('vn', {})).toBe(false);
  });
});
