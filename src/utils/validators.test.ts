import { describe, expect, it } from 'vitest';
import {
  CCCD_RE,
  formatTaxCode,
  isValidCccd,
  isValidTaxCode,
  maskPhone,
  PHONE_VN_RE,
  PHONE_VN_WEBVIEW_RE,
  PHONE_WEBVIEW_MAX_LENGTH,
  phoneDigits,
  TAX_CODE_DISPLAY_RE,
  TAX_CODE_RE,
} from './validators';

describe('PHONE_VN_RE', () => {
  it.each([
    ['0912345678', true],   // 10-digit mobile
    ['02412345678', true],  // 11-digit landline
    ['84912345678', true],  // country code + 9 digits
    ['849123456789', true], // country code + 10 digits
  ])('accepts valid phone %s', (input, expected) => {
    expect(PHONE_VN_RE.test(input)).toBe(expected);
  });

  it.each([
    ['091234567', 'too short (9 digits)'],
    ['0912345678901', 'too long (13 digits)'],
    ['1912345678', 'does not start with 0 or 84'],
    ['0912a45678', 'contains letters'],
    ['+84912345678', 'has + prefix'],
    ['', 'empty'],
  ])('rejects invalid phone %s (%s)', (input) => {
    expect(PHONE_VN_RE.test(input)).toBe(false);
  });
});

describe('CCCD_RE + isValidCccd', () => {
  it.each([
    ['123456789', true],     // 9-digit CMND
    ['123456789012', true],  // 12-digit CCCD
  ])('accepts %s', (input) => {
    expect(isValidCccd(input)).toBe(true);
  });

  it.each([
    '12345678',          // 8 digits
    '1234567890',        // 10 digits (would collide with tax code base)
    '1234567890123',     // 13 digits
    '12345678A',         // non-digit
    '',                  // empty
  ])('rejects %s', (input) => {
    expect(isValidCccd(input)).toBe(false);
    expect(CCCD_RE.test(input)).toBe(false);
  });
});

describe('TAX_CODE_RE + TAX_CODE_DISPLAY_RE + isValidTaxCode', () => {
  it.each([
    ['0100000000', 'raw 10-digit base'],
    ['0100000000000', 'raw 13-digit base+branch'],
    ['0100000000-001', 'display with branch'],
  ])('accepts %s (%s)', (input) => {
    expect(isValidTaxCode(input)).toBe(true);
  });

  it.each([
    ['010000000', 'too short'],
    ['01000000000', '11 digits — invalid length'],
    ['010000000000', '12 digits — collides with CCCD, must NOT accept'],
    ['0100000000-01', 'branch too short'],
    ['0100000000-0001', 'branch too long'],
  ])('rejects %s (%s)', (input) => {
    expect(isValidTaxCode(input)).toBe(false);
  });

  it('display regex rejects raw 13-digit form', () => {
    expect(TAX_CODE_DISPLAY_RE.test('0100000000000')).toBe(false);
  });

  it('raw regex rejects display form with dash', () => {
    expect(TAX_CODE_RE.test('0100000000-001')).toBe(false);
  });
});

describe('formatTaxCode', () => {
  it('strips non-digits', () => {
    expect(formatTaxCode('01 0000 0000')).toBe('0100000000');
  });

  it('passes through at or below 10 digits (no stray dash while typing)', () => {
    expect(formatTaxCode('')).toBe('');
    expect(formatTaxCode('01000')).toBe('01000');
    expect(formatTaxCode('0100000000')).toBe('0100000000');
  });

  it('inserts dash after 10 digits when branch suffix is present', () => {
    expect(formatTaxCode('01000000001')).toBe('0100000000-1');
    expect(formatTaxCode('0100000000000')).toBe('0100000000-000');
  });

  it('caps at 13 digits (extra chars dropped)', () => {
    expect(formatTaxCode('01000000000001234')).toBe('0100000000-000');
  });

  it('re-formats already-formatted input idempotently', () => {
    const once = formatTaxCode('0100000000-001');
    expect(once).toBe('0100000000-001');
    expect(formatTaxCode(once)).toBe(once);
  });
});

describe('maskPhone', () => {
  it('giữ 4 số đầu và 3 số cuối', () => {
    expect(maskPhone('0912345678')).toBe('0912 *** 678');
    expect(maskPhone('84912345678')).toBe('8491 *** 678');
  });

  it('bỏ định dạng trước khi che', () => {
    expect(maskPhone('0912 345 678')).toBe('0912 *** 678');
  });

  it('số quá ngắn thì trả nguyên, không che', () => {
    expect(maskPhone('12345')).toBe('12345');
  });
});

// PVIAD-346 — SĐT webview HLB: chỉ di động 10 số, đầu 03/05/07/08/09.
describe('PHONE_VN_WEBVIEW_RE', () => {
  it.each(['0312345678', '0512345678', '0712345678', '0812345678', '0912345678'])(
    '%s hợp lệ',
    (v) => {
      expect(PHONE_VN_WEBVIEW_RE.test(v)).toBe(true);
    },
  );

  it.each([
    '0112345678', // đầu số 01
    '0212345678', // đầu số 02 (cố định)
    '02438123456', // số cố định 11 số
    '0412345678', // đầu số 04
    '0612345678', // đầu số 06
    '091234567', // thiếu số
    '09123456789', // di động 11 số
    '0243812345', // cố định 10 số
    '024381234567', // cố định 12 số
    '84912345678', // mã quốc gia
    '091234567a', // chữ cái
    '0912-345678', // ký tự đặc biệt
    '0912 345678', // khoảng trắng
  ])('%s không hợp lệ', (v) => {
    expect(PHONE_VN_WEBVIEW_RE.test(v)).toBe(false);
  });
});

// PVIAD-346 — ô SĐT webview HLB chỉ nhận chữ số, tối đa 10 ký tự.
describe('phoneDigits', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['0912 345 678', '0912345678'],
    ['0912-345-678', '0912345678'],
    ['091234567a', '091234567'],
    ['09123456789', '0912345678'],
    ['+84 912 345 678', '8491234567'],
    ['', ''],
  ])('%s → %s', (raw, expected) => {
    expect(phoneDigits(raw)).toBe(expected);
  });

  it('giới hạn đúng PHONE_WEBVIEW_MAX_LENGTH = 10', () => {
    expect(PHONE_WEBVIEW_MAX_LENGTH).toBe(10);
  });
});
