import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';

import {
  ageError,
  csskAge,
  allowedPlans,
  answeredYes,
  endDateOf,
  hasNewYesAnswer,
  isDuplicateIdNumber,
  isHealthComplete,
  isMaternityEligible,
  isOptionCappedByPrimary,
  isPersonalComplete,
  minStartDate,
  normalizeInsuredPersons,
  structureError,
  waitingPeriodsFor,
  yesAnswerKeys,
} from './rules';
import type { InsuredPersonValue } from './types';

const START = '2026-10-01';
const optIn = (patch: Partial<InsuredPersonValue['optIn']> = {}) => ({
  outpatient: false,
  dental: false,
  maternity: false,
  deathIllness: false,
  ...patch,
});

describe('csskAge (PVIAD-347 — tuổi tròn, mirror BE csskAge)', () => {
  it('chưa tới sinh nhật trong năm thì chưa tính thêm tuổi', () => {
    expect(csskAge('1990-10-02', START)).toBe(35);
  });
  it('sinh nhật rơi đúng ngày bắt đầu thì tính là đã qua', () => {
    expect(csskAge('1990-10-01', START)).toBe(36);
  });
  it('ticket: sinh 01/12/2008, bắt đầu 01/12/2026 ⇒ 18 (không phải 19)', () => {
    expect(csskAge('2008-12-01', '2026-12-01')).toBe(18);
  });
  it('trẻ 15 ngày tuổi có tuổi = 1 (sàn — PRD §1.3)', () => {
    expect(csskAge('2026-09-16', START)).toBe(1);
  });
});

describe('structureError (PVIAD-347)', () => {
  it('NĐBH số 1 sinh 02/12/2008, bắt đầu 01/12/2026 (17 tuổi) ⇒ primaryUnderage', () => {
    expect(structureError([{ birthDate: '2008-12-02' }], 0, '2026-12-01')).toBe('primaryUnderage');
    expect(structureError([{ birthDate: '2008-12-01' }], 0, '2026-12-01')).toBeNull();
  });
});

describe('ageError', () => {
  it('rejects < 15 days old', () => {
    expect(ageError('2026-09-17', START)).toBe('tooYoung');
    expect(ageError('2026-09-16', START)).toBeNull();
  });
  it('rejects age > 60 (tuổi tròn — PVIAD-347)', () => {
    expect(ageError('1966-10-01', START)).toBeNull(); // 60 tuổi tròn
    expect(ageError('1965-10-01', START)).toBe('tooOld'); // 61 tuổi tròn
  });
});

describe('term dates', () => {
  it('ends the day before the same date next year', () => {
    expect(endDateOf('2026-08-13')).toBe('2027-08-12');
  });
  it('earliest start is tomorrow', () => {
    expect(minStartDate(dayjs('2026-09-22T15:00:00')).format('YYYY-MM-DD')).toBe('2026-09-23');
  });
});

describe('isMaternityEligible', () => {
  it('female 18–45 on Kim Cương/Vàng/Titan', () => {
    expect(isMaternityEligible('female', 18, 'HL_TITAN')).toBe(true);
    expect(isMaternityEligible('female', 45, 'HL_KIM_CUONG')).toBe(true);
  });
  it('rejects male, out-of-range age, Bạc/Đồng', () => {
    expect(isMaternityEligible('male', 30, 'HL_VANG')).toBe(false);
    expect(isMaternityEligible('female', 17, 'HL_VANG')).toBe(false);
    expect(isMaternityEligible('female', 46, 'HL_VANG')).toBe(false);
    expect(isMaternityEligible('female', 30, 'HL_BAC')).toBe(false);
  });
});

describe('allowedPlans', () => {
  it('primary and adults can pick any plan', () => {
    expect(allowedPlans(0, 10, 'HL_DONG')).toHaveLength(5);
    expect(allowedPlans(1, 30, 'HL_DONG')).toHaveLength(5);
  });
  it('minor from #2 is capped at the primary plan', () => {
    expect(allowedPlans(1, 5, 'HL_TITAN')).toEqual(['HL_TITAN', 'HL_BAC', 'HL_DONG']);
  });
});

describe('normalizeInsuredPersons', () => {
  const adultFemale: InsuredPersonValue = {
    birthDate: '1995-01-01',
    gender: 'female',
    planCode: 'HL_VANG',
    optIn: optIn({ outpatient: true, dental: true, maternity: true }),
  };

  it('returns null when nothing needs fixing', () => {
    expect(normalizeInsuredPersons([adultFemale], START)).toBeNull();
  });

  it('unticks dental when outpatient is off', () => {
    const next = normalizeInsuredPersons(
      [{ ...adultFemale, optIn: optIn({ dental: true }) }],
      START,
    );
    expect(next?.[0].optIn?.dental).toBe(false);
  });

  it('unticks maternity when the plan drops to Bạc', () => {
    const next = normalizeInsuredPersons([{ ...adultFemale, planCode: 'HL_BAC' }], START);
    expect(next?.[0].optIn?.maternity).toBe(false);
  });

  it('resets a minor plan that exceeds the primary plan', () => {
    const child: InsuredPersonValue = {
      birthDate: '2020-01-01',
      gender: 'male',
      relationToBuyer: 'child',
      planCode: 'HL_KIM_CUONG',
      optIn: optIn(),
    };
    const next = normalizeInsuredPersons([adultFemale, child], START);
    expect(next?.[1].planCode).toBeUndefined();
  });

  // PVIAD-359 — con dưới 18 tuổi không giữ quyền lợi bổ sung mà NĐBH số 1 không chọn.
  it('unticks a minor optional benefit the primary did not choose', () => {
    const parent: InsuredPersonValue = { ...adultFemale, planCode: 'HL_BAC', optIn: optIn() };
    const child: InsuredPersonValue = {
      birthDate: '2020-01-01',
      gender: 'male',
      relationToBuyer: 'child',
      planCode: 'HL_BAC',
      optIn: optIn({ outpatient: true, dental: true, deathIllness: true }),
    };
    const next = normalizeInsuredPersons([parent, child], START);
    expect(next?.[1].optIn).toEqual(optIn());
  });

  it('keeps a minor optional benefit the primary also chose', () => {
    const child: InsuredPersonValue = {
      birthDate: '2020-01-01',
      gender: 'male',
      relationToBuyer: 'child',
      planCode: 'HL_VANG',
      optIn: optIn({ outpatient: true, dental: true }),
    };
    expect(normalizeInsuredPersons([adultFemale, child], START)).toBeNull();
  });

  it('clears the maternity-waiting ack once no longer shown', () => {
    const next = normalizeInsuredPersons(
      [{ ...adultFemale, maternityWaitingAck: true, questionnaire: { pregnant: 'no' } }],
      START,
    );
    expect(next?.[0].maternityWaitingAck).toBe(false);
  });
});

describe('structureError', () => {
  const adult: InsuredPersonValue = { birthDate: '1990-01-01', planCode: 'HL_TITAN' };
  const minor: InsuredPersonValue = { birthDate: '2015-01-01', planCode: 'HL_DONG' };

  it('primary must be ≥ 18', () => {
    expect(structureError([minor], 0, START)).toBe('primaryUnderage');
    expect(structureError([adult], 0, START)).toBeNull();
  });
  it('minor must be a child of the primary', () => {
    expect(structureError([adult, { ...minor, relationToBuyer: 'spouse' }], 1, START)).toBe(
      'minorNotChild',
    );
    expect(structureError([adult, { ...minor, relationToBuyer: 'child' }], 1, START)).toBeNull();
  });
  it('minor plan must not exceed the primary plan', () => {
    expect(
      structureError(
        [adult, { ...minor, relationToBuyer: 'child', planCode: 'HL_VANG' }],
        1,
        START,
      ),
    ).toBe('minorPlanExceedsPrimary');
  });
});

describe('answeredYes', () => {
  it('only counts female questions for adult women (PVIAD-292)', () => {
    const answers = { q2: 'no', q10Breast: 'yes' } as const;
    expect(answeredYes({ gender: 'male', questionnaire: { answers } }, 30)).toEqual([]);
    expect(answeredYes({ gender: 'female', questionnaire: { answers } }, 30)).toEqual(['q10Breast']);
  });

  it('does not count female-only questions for a girl under 18 (PVIAD-292)', () => {
    const answers = { q2: 'no', q10Breast: 'yes' } as const;
    expect(answeredYes({ gender: 'female', questionnaire: { answers } }, 9)).toEqual([]);
    expect(answeredYes({ gender: 'female', questionnaire: { answers } }, undefined)).toEqual([]);
  });
});

// PVIAD-262 — popup chặn chỉ hiện khi vừa CHỌN "Có" ở một câu hỏi, không
// hiện lại khi đổi Có→Không hay khi sửa field khác của người đang bị chặn.
describe('hasNewYesAnswer', () => {
  const person = (answers: Record<string, 'yes' | 'no'>): InsuredPersonValue => ({
    gender: 'male',
    questionnaire: { answers },
  });

  it('true khi một câu hỏi lần đầu được chọn "Có"', () => {
    const persons = [person({ q2: 'yes' })];
    expect(hasNewYesAnswer(persons, new Set(), START)).toBe(true);
  });

  it('false khi đổi câu trả lời từ "Có" sang "Không" (tái hiện lỗi PVIAD-262)', () => {
    const prevKeys = yesAnswerKeys([person({ q2: 'yes', q3: 'yes' })], START);
    const persons = [person({ q2: 'yes', q3: 'no' })];
    expect(hasNewYesAnswer(persons, prevKeys, START)).toBe(false);
  });

  it('true khi thêm một câu "Có" mới dù vẫn còn câu "Có" cũ', () => {
    const prevKeys = yesAnswerKeys([person({ q2: 'yes' })], START);
    const persons = [person({ q2: 'yes', q3: 'yes' })];
    expect(hasNewYesAnswer(persons, prevKeys, START)).toBe(true);
  });

  it('false khi persons đổi tham chiếu nhưng câu trả lời Có không đổi', () => {
    const prevKeys = yesAnswerKeys([{ ...person({ q2: 'yes' }), phone: '0900000000' }], START);
    const persons = [{ ...person({ q2: 'yes' }), phone: '0911111111' }];
    expect(hasNewYesAnswer(persons, prevKeys, START)).toBe(false);
  });
});

describe('isDuplicateIdNumber', () => {
  it('flags the same id across insured persons', () => {
    const persons = [{ idNumber: '001' }, { idNumber: ' 001 ' }, { idNumber: '002' }];
    expect(isDuplicateIdNumber(persons, 1)).toBe(true);
    expect(isDuplicateIdNumber(persons, 2)).toBe(false);
  });
});

describe('block completeness (auto-expand)', () => {
  const personal: InsuredPersonValue = {
    relationToBuyer: 'self',
    fullName: 'A',
    idType: 'cccd',
    idNumber: '001090000001',
    nationality: 'VN',
    birthDate: '1990-01-01',
    gender: 'male',
    occupation: 'Dev',
    phone: '0912345678',
    email: 'a@b.c',
    address: { provinceCode: 'V01', wardCode: 'W1', street: '1 A' },
  };

  it('personal block needs every required field', () => {
    expect(isPersonalComplete(personal, START)).toBe(true);
    expect(isPersonalComplete({ ...personal, occupation: '' }, START)).toBe(false);
  });

  it('minors do not need occupation/phone/email; everyone needs relationToBuyer (PVIAD-360)', () => {
    const child = { ...personal, relationToBuyer: undefined, birthDate: '2020-01-01', occupation: undefined, phone: undefined, email: undefined };
    expect(isPersonalComplete(child, START)).toBe(false);
    expect(isPersonalComplete({ ...child, relationToBuyer: 'child' }, START)).toBe(true);
  });

  it('health block needs height, weight and every blocking answer', () => {
    const answers = Object.fromEntries(
      ['q2','q3','q4','q5','q6','q7','q8a','q8b','q8c','q8d','q8e','q8f','q8g','q8h','q8i','q9a','q9b','q9c','q9d','q9e','q9f'].map((k) => [k, 'no']),
    );
    const male: InsuredPersonValue = { gender: 'male', questionnaire: { heightCm: 170, weightKg: 60, answers } };
    expect(isHealthComplete(male, 30)).toBe(true);

    // PVIAD-292 — Câu 10 (và q10Complication/q10Breast) chỉ bắt buộc với
    // NĐBH nữ TỪ 18 TUỔI trở lên; bé gái dưới 18 không cần, dù không có
    // thông tin tuổi (age không xác định) cũng coi như chưa đủ 18.
    const female: InsuredPersonValue = { gender: 'female', questionnaire: { heightCm: 160, weightKg: 50, answers } };
    expect(isHealthComplete(female, 10)).toBe(true);
    expect(isHealthComplete(female, undefined)).toBe(true);
    expect(isHealthComplete(female, 30)).toBe(false);
    expect(
      isHealthComplete(
        {
          ...female,
          questionnaire: { ...female.questionnaire, answers: { ...answers, q10Complication: 'no', q10Breast: 'no' }, married: 'no', childrenCount: 0, pregnant: 'no' },
        },
        30,
      ),
    ).toBe(true);

    // PVIAD-342 — "Số con" chỉ bắt buộc khi đã lập gia đình.
    const adultFemaleQ = { ...female.questionnaire, answers: { ...answers, q10Complication: 'no' as const, q10Breast: 'no' as const }, pregnant: 'no' as const };
    expect(isHealthComplete({ ...female, questionnaire: { ...adultFemaleQ, married: 'no' } }, 30)).toBe(true);
    expect(isHealthComplete({ ...female, questionnaire: { ...adultFemaleQ, married: 'yes' } }, 30)).toBe(false);
    expect(isHealthComplete({ ...female, questionnaire: { ...adultFemaleQ, married: 'yes', childrenCount: 2 } }, 30)).toBe(true);
  });
});

// PVIAD-358 — bảng Thời gian chờ chỉ hiện dòng của quyền lợi NĐBH thực tham
// gia và áp dụng cho NĐBH (gộp mọi NĐBH trong đơn).
describe('waitingPeriodsFor (PVIAD-358)', () => {
  const keys = (persons: InsuredPersonValue[]) =>
    waitingPeriodsFor(persons, START).map((w) => w.key);
  const adultMale: InsuredPersonValue = { birthDate: '1990-01-01', gender: 'male', optIn: optIn() };

  it('chỉ quyền lợi chính: bỏ Thai sản, Tử vong do bệnh và viêm phế quản trẻ em', () => {
    expect(keys([adultMale])).toEqual(['accident', 'specialDisease', 'otherIllness']);
  });

  it('tham gia Thai sản thì hiện Sẩy thai/Thai sản và Sinh đẻ', () => {
    const p: InsuredPersonValue = {
      birthDate: '1995-01-01',
      gender: 'female',
      optIn: optIn({ maternity: true }),
    };
    expect(keys([p])).toEqual([
      'accident',
      'specialDisease',
      'otherIllness',
      'miscarriage',
      'childbirth',
    ]);
  });

  it('tham gia Tử vong do ốm đau, bệnh tật thì hiện 2 dòng tử vong', () => {
    const p = { ...adultMale, optIn: optIn({ deathIllness: true }) };
    expect(keys([p])).toEqual([
      'accident',
      'specialDisease',
      'otherIllness',
      'deathSpecialDisease',
      'deathOtherIllness',
    ]);
  });

  it('viêm phế quản trẻ em: hiện khi có NĐBH đủ 6 tuổi trở xuống, ẩn từ 7 tuổi', () => {
    const child = (birthDate: string): InsuredPersonValue => ({ birthDate, gender: 'male', optIn: optIn() });
    // START = 01/10/2026: sinh 02/10/2019 → 6 tuổi tròn; sinh 01/10/2019 → tròn 7.
    expect(keys([adultMale, child('2019-10-02')])).toContain('childRespiratory');
    expect(keys([adultMale, child('2019-10-01')])).not.toContain('childRespiratory');
  });

  it('gộp nhiều NĐBH: dòng hiện khi ít nhất một NĐBH áp dụng', () => {
    const wife: InsuredPersonValue = {
      birthDate: '1995-01-01',
      gender: 'female',
      optIn: optIn({ maternity: true }),
    };
    expect(keys([adultMale, wife])).toContain('childbirth');
    expect(keys([adultMale, wife])).not.toContain('deathOtherIllness');
  });
});

// PVIAD-359 — NĐBH từ số 2 dưới 18 tuổi chỉ chọn quyền lợi bổ sung NĐBH số 1 đã chọn.
describe('isOptionCappedByPrimary (PVIAD-359)', () => {
  const primary = optIn({ deathIllness: true });

  it('khóa quyền lợi NĐBH số 1 không chọn với con dưới 18 tuổi', () => {
    expect(isOptionCappedByPrimary(1, 6, primary, 'outpatient')).toBe(true);
    expect(isOptionCappedByPrimary(1, 17, primary, 'outpatient')).toBe(true);
  });
  it('mở quyền lợi NĐBH số 1 đã chọn', () => {
    expect(isOptionCappedByPrimary(1, 6, primary, 'deathIllness')).toBe(false);
  });
  it('không áp cho NĐBH số 1, người từ 18 tuổi, hoặc chưa biết tuổi', () => {
    expect(isOptionCappedByPrimary(0, 30, primary, 'outpatient')).toBe(false);
    expect(isOptionCappedByPrimary(1, 18, primary, 'outpatient')).toBe(false);
    expect(isOptionCappedByPrimary(1, undefined, primary, 'outpatient')).toBe(false);
  });
});
