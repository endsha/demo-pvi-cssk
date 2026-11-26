import { describe, expect, it } from 'vitest';

import { completedAge } from './age';

// PVIAD-347 — dữ liệu kiểm thử của ticket: bắt đầu 01/12/2026, kết thúc 30/11/2027.
describe('completedAge', () => {
  it.each([
    ['2008-12-02', '2026-12-01', 17],
    ['2008-12-01', '2026-12-01', 18],
    ['1956-12-01', '2026-12-01', 70],
    ['1955-12-01', '2026-12-01', 71],
    ['1952-11-30', '2027-11-30', 75],
    ['1951-11-30', '2027-11-30', 76],
  ])('sinh %s, mốc %s ⇒ %i tuổi', (birth, at, expected) => {
    expect(completedAge(birth, at)).toBe(expected);
  });

  it('trẻ 15 ngày tuổi ⇒ 0 tuổi', () => {
    expect(completedAge('2026-11-16', '2026-12-01')).toBe(0);
  });

  it('sinh 29/02, mốc 28/02 năm thường ⇒ chưa qua sinh nhật', () => {
    expect(completedAge('2008-02-29', '2026-02-28')).toBe(17);
    expect(completedAge('2008-02-29', '2026-03-01')).toBe(18);
  });
});
