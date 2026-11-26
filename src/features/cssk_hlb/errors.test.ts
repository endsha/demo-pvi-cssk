import { describe, expect, it } from 'vitest';

import { blockedInsuredIndex, fieldPathOf } from './errors';

describe('fieldPathOf', () => {
  it('maps dotted server paths to antd NamePath with numeric indexes', () => {
    expect(fieldPathOf('insuredPersons.2.questionnaire.answers.q8a')).toEqual([
      'insuredPersons',
      2,
      'questionnaire',
      'answers',
      'q8a',
    ]);
  });

  it('accepts bracket notation', () => {
    expect(fieldPathOf('insuredPersons[1].address.wardCode')).toEqual([
      'insuredPersons',
      1,
      'address',
      'wardCode',
    ]);
  });

  it('keeps top-level fields as a single segment', () => {
    expect(fieldPathOf('startDate')).toEqual(['startDate']);
  });
});

describe('blockedInsuredIndex', () => {
  it('returns the insured index of the first questionnaire detail', () => {
    expect(
      blockedInsuredIndex([
        { field: 'buyer.phone', message: 'x' },
        { field: 'insuredPersons.3.questionnaire.answers.q2', message: 'yes' },
        { field: 'insuredPersons.1.questionnaire.answers.q5', message: 'yes' },
      ]),
    ).toBe(3);
  });

  it('returns null when no questionnaire path is present', () => {
    expect(blockedInsuredIndex([{ field: 'insuredPersons.0.fullName', message: 'x' }])).toBeNull();
    expect(blockedInsuredIndex([])).toBeNull();
  });
});
