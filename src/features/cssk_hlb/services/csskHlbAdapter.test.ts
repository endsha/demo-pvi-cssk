import { describe, expect, it } from 'vitest';

import { toApiBuyer, toApiInvoice, toApiOrderInsured, toApiQuoteInsured } from './csskHlbAdapter';

describe('toApiBuyer', () => {
  it('gửi đủ birthDate (PVIAD-223 — BE bắt buộc, trước đây bị sót khỏi payload tạo đơn)', () => {
    const payload = toApiBuyer({
      fullName: 'Nguyen Van A',
      idType: 'cccd',
      idNumber: '001090000001',
      phone: '0912345678',
      birthDate: '1990-01-01',
      email: 'a@example.com',
    });

    expect(payload.birthDate).toBe('1990-01-01');
  });
});

describe('toApiInvoice', () => {
  it(
    'gửi đủ thông tin hóa đơn khi caller đã tách `wanted` ra khỏi object ' +
      '(PVIAD-252 — trước đây tự kiểm tra lại `.wanted` trên object đã bị ' +
      'tách, luôn `undefined`, hóa đơn không bao giờ lên được BE)',
    () => {
      // Đúng hình dạng `ReviewPage.buildOrderInput` truyền vào: đã tách
      // `wanted` ra khỏi object, không còn field này nữa.
      const payload = toApiInvoice({
        subjectType: 'organization',
        companyName: 'Cong ty A',
        taxCode: '0312345678',
        address: '1 Le Duan',
        email: 'invoice@example.com',
      });

      expect(payload).toEqual({
        subjectType: 'organization',
        companyName: 'Cong ty A',
        taxCode: '0312345678',
        address: '1 Le Duan',
        email: 'invoice@example.com',
      });
    },
  );

  it.each(['individual', 'passport'] as const)(
    'đối tượng %s gửi buyerName + đúng field số định danh tương ứng (PVIAD-254)',
    (subjectType) => {
      const payload = toApiInvoice({
        subjectType,
        buyerName: 'Nguyen Van A',
        idNumber: '012345678901',
        passportNumber: 'C1234567',
        address: '1 Le Duan',
        email: 'a@example.com',
      });

      expect(payload).toEqual({
        subjectType,
        buyerName: 'Nguyen Van A',
        ...(subjectType === 'passport' ? { passportNumber: 'C1234567' } : { idNumber: '012345678901' }),
        address: '1 Le Duan',
        email: 'a@example.com',
      });
    },
  );

  it('không có subjectType → mặc định cá nhân (AC2)', () => {
    const payload = toApiInvoice({
      buyerName: 'Nguyen Van A',
      idNumber: '012345678901',
      address: '1 Le Duan',
      email: 'a@example.com',
    });

    expect(payload).toMatchObject({ subjectType: 'individual' });
  });

  it('null = không xuất hóa đơn → không gửi field invoice', () => {
    expect(toApiInvoice(null)).toBeUndefined();
    expect(toApiInvoice(undefined)).toBeUndefined();
  });
});

// PVIAD-364 — Nghề nghiệp / Nơi công tác phải đi theo payload để BE in lên
// GYCBH bản nháp; ô trống thì không gửi field.
describe('toApiOrderInsured — nghề nghiệp, nơi công tác (PVIAD-364)', () => {
  const person = { planCode: 'HL_VANG', birthDate: '1990-01-01', gender: 'male' } as const;

  it('gửi occupation, workplace đã cắt khoảng trắng', () => {
    const payload = toApiOrderInsured(
      { ...person, occupation: ' Kế toán ', workplace: 'Cty ABC' },
    );
    expect(payload).toMatchObject({ occupation: 'Kế toán', workplace: 'Cty ABC' });
  });

  it('ô trống hoặc chỉ có khoảng trắng → không gửi field', () => {
    const payload = toApiOrderInsured({ ...person, occupation: '  ' });
    expect(payload).not.toHaveProperty('occupation');
    expect(payload).not.toHaveProperty('workplace');
  });
});

// PVIAD-360 — mọi NĐBH gửi quan hệ với Bên mua, không còn relationToPrimary.
describe('quan hệ với Bên mua (PVIAD-360)', () => {
  const person = { planCode: 'HL_VANG', birthDate: '2018-01-01', gender: 'male' } as const;

  it('NĐBH từ số 2 gửi relationToBuyer', () => {
    const quote = toApiQuoteInsured({ ...person, relationToBuyer: 'child' });
    expect(quote).toMatchObject({ relationToBuyer: 'child' });
    expect(quote).not.toHaveProperty('relationToPrimary');
    expect(toApiOrderInsured({ ...person, relationToBuyer: 'child' })).toMatchObject({
      relationToBuyer: 'child',
    });
  });
});
