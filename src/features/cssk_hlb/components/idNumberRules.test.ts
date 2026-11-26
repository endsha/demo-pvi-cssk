import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';

import { ID_TYPES } from '../config';
import { idNumberRules } from './idNumberRules';

const t = ((key: string) => key) as unknown as TFunction<'csskHlb'>;
const patternOf = (idType: 'cccd' | 'passport') =>
  (idNumberRules(idType, t)[1] as { pattern: RegExp }).pattern;

// PVIAD-343 — test data của ticket: Hộ chiếu tối đa 12 ký tự, bắt buộc có ít
// nhất 1 chữ cái và 1 chữ số, không ký tự đặc biệt / khoảng trắng.
describe('idNumberRules', () => {
  it.each(['A1234567', 'AB123456789', 'A12345678901'])('Hộ chiếu: %s hợp lệ', (value) => {
    expect(patternOf('passport').test(value)).toBe(true);
  });

  it.each(['123456789', 'ABCDEFGH', 'A123456789012', 'A@1234567', 'A 1234567', 'B123', 'b1234567'])(
    'Hộ chiếu: %s không hợp lệ',
    (value) => {
      expect(patternOf('passport').test(value)).toBe(false);
    },
  );

  it('CCCD: giữ nguyên 12 chữ số', () => {
    expect(patternOf('cccd').test('001090000001')).toBe(true);
    expect(patternOf('cccd').test('B1234567')).toBe(false);
  });
});

// PVIAD-344 — Loại định danh đồng nhất 3 webview HLB: CMND / CCCD / Hộ chiếu.
describe('idNumberRules — CMND (PVIAD-344)', () => {
  const ruleOf = (idType: (typeof ID_TYPES)[number]) =>
    idNumberRules(idType, t)[1] as { pattern: RegExp; message: string };

  it('có đủ 3 loại theo thứ tự CMND, CCCD, Hộ chiếu', () => {
    expect(ID_TYPES).toEqual(['cmnd', 'cccd', 'passport']);
  });

  it('CMND: đúng 9 chữ số', () => {
    expect(ruleOf('cmnd').pattern.test('123456789')).toBe(true);
    expect(ruleOf('cmnd').pattern.test('123456789012')).toBe(false);
    expect(ruleOf('cmnd').pattern.test('12345678')).toBe(false);
    expect(ruleOf('cmnd').message).toBe('validation.cmnd');
  });

  it('CCCD không nhận 9 số', () => {
    expect(ruleOf('cccd').pattern.test('123456789')).toBe(false);
    expect(ruleOf('cccd').message).toBe('validation.cccd');
  });
});
