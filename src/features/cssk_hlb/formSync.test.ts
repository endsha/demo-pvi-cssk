import { describe, expect, it } from 'vitest';

import {
  clearSelfAutofill,
  newInsuredPerson,
  removeBlockedInsureds,
  removeInsured,
  syncDerivedFields,
  toOrderInsured,
} from './formSync';
import type { InformationFormValues, InsuredPersonValue } from './types';

const buyer = { fullName: 'Nguyen Van A', idType: 'cccd' as const, idNumber: '001090000001', phone: '0912345678' };

const form = (patch: Partial<InformationFormValues> = {}): InformationFormValues => ({
  buyer,
  startDate: '2026-10-01',
  insuredPersons: [newInsuredPerson(true, buyer)],
  invoice: {},
  ...patch,
});

describe('syncDerivedFields', () => {
  it('copies buyer changes into insured #1 when relation is self', () => {
    const values = form({ buyer: { ...buyer, fullName: 'Nguyen Van B' } });
    const next = syncDerivedFields(values, { buyerChanged: true, primaryBecameSelf: false });
    expect(next?.persons[0].fullName).toBe('Nguyen Van B');
    // PVIAD-237 — báo đúng field vừa bị autofill để revalidate, xoá lỗi cũ.
    expect(next?.changedPaths).toContainEqual([0, 'fullName']);
    // Lỗi tái diễn: `address` phải báo đúng 3 field con của `AddressFields`,
    // không phải path cha `[0, 'address']` (không khớp Form.Item nào nên
    // không revalidate được — lỗi "Vui lòng chọn" cũ còn treo trên ô).
    expect(next?.changedPaths).toContainEqual([0, 'address', 'provinceCode']);
    expect(next?.changedPaths).toContainEqual([0, 'address', 'wardCode']);
    expect(next?.changedPaths).toContainEqual([0, 'address', 'street']);
    expect(next?.changedPaths).not.toContainEqual([0, 'address']);
  });

  it('keeps manual edits on insured #1 when only the insured changed', () => {
    const values = form();
    values.insuredPersons[0] = { ...values.insuredPersons[0], fullName: 'Edited' };
    expect(syncDerivedFields(values, { buyerChanged: false, primaryBecameSelf: false })).toBeNull();
  });

  it('copies the buyer when insured #1 switches to self', () => {
    const values = form({ buyer: { ...buyer, fullName: 'Nguyen Van C' } });
    const next = syncDerivedFields(values, { buyerChanged: false, primaryBecameSelf: true });
    expect(next?.persons[0].fullName).toBe('Nguyen Van C');
  });

  it('does not copy buyer when relation is not self', () => {
    const values = form({ buyer: { ...buyer, fullName: 'X' } });
    values.insuredPersons[0] = { ...values.insuredPersons[0], relationToBuyer: 'spouse' };
    expect(syncDerivedFields(values, { buyerChanged: true, primaryBecameSelf: false })).toBeNull();
  });

  it('fills the beneficiary from the insured when sameAsInsured', () => {
    const values = form();
    values.insuredPersons[0] = {
      ...values.insuredPersons[0],
      birthDate: '1990-01-01',
      beneficiary: { sameAsInsured: true },
    };
    const next = syncDerivedFields(values, { buyerChanged: false, primaryBecameSelf: false });
    expect(next?.persons[0].beneficiary).toEqual({
      sameAsInsured: true,
      fullName: buyer.fullName,
      birthDate: '1990-01-01',
      idNumber: buyer.idNumber,
      relationship: 'self',
    });
    // PVIAD-237 — cả 4 ô người thụ hưởng cần revalidate để xoá lỗi cũ.
    expect(next?.changedPaths).toEqual(
      expect.arrayContaining([
        [0, 'beneficiary', 'fullName'],
        [0, 'beneficiary', 'birthDate'],
        [0, 'beneficiary', 'idNumber'],
        [0, 'beneficiary', 'relationship'],
      ]),
    );
  });
});

describe('removeInsured', () => {
  // PVIAD-360 — quan hệ khai theo Bên mua, không phụ thuộc NĐBH số 1 nên
  // xóa NĐBH số 1 vẫn giữ nguyên quan hệ của người còn lại.
  it('removing #1 promotes #2 and keeps relationships to the buyer', () => {
    const persons = [
      { fullName: 'A', relationToBuyer: 'self' as const },
      { fullName: 'B', relationToBuyer: 'spouse' as const },
      { fullName: 'C', relationToBuyer: 'child' as const },
    ];
    const next = removeInsured(persons, 0);
    expect(next.map((p) => p.fullName)).toEqual(['B', 'C']);
    expect(next.map((p) => p.relationToBuyer)).toEqual(['spouse', 'child']);
  });

  it('removing another person keeps relationships', () => {
    const persons = [
      { fullName: 'A', relationToBuyer: 'self' as const },
      { fullName: 'B', relationToBuyer: 'spouse' as const },
    ];
    expect(removeInsured(persons, 1)).toEqual([persons[0]]);
  });
});

// PVIAD-340 — nút "Xóa người được bảo hiểm này" ở popup chặn trước đây so
// khớp theo tham chiếu object với bản sao từ `Form.useWatch` → không xóa ai.
describe('removeBlockedInsureds', () => {
  const blockedAnswers = { answers: { q2: 'yes' as const } };

  it('xóa đúng NĐBH đang trả lời Có, giữ nguyên các NĐBH khác', () => {
    const persons: InsuredPersonValue[] = [
      { fullName: 'A', relationToBuyer: 'self', questionnaire: { answers: { q2: 'no' } } },
      { fullName: 'B', relationToBuyer: 'spouse', questionnaire: blockedAnswers },
      { fullName: 'C', relationToBuyer: 'child', questionnaire: { answers: {} } },
    ];
    const next = removeBlockedInsureds(persons, undefined);
    expect(next.map((p) => p.fullName)).toEqual(['A', 'C']);
    expect(next[1].relationToBuyer).toBe('child');
  });

  it('xóa NĐBH số 1 bị chặn → áp đúng luật removeInsured (NĐBH kế tiếp lên số 1)', () => {
    const persons: InsuredPersonValue[] = [
      { fullName: 'A', relationToBuyer: 'self', questionnaire: blockedAnswers },
      { fullName: 'B', relationToBuyer: 'spouse', questionnaire: { answers: {} } },
      { fullName: 'C', relationToBuyer: 'child', questionnaire: blockedAnswers },
    ];
    const next = removeBlockedInsureds(persons, undefined);
    expect(next.map((p) => p.fullName)).toEqual(['B']);
    expect(next[0].relationToBuyer).toBe('spouse');
  });

  it('không ai bị chặn → trả về nguyên danh sách', () => {
    const persons: InsuredPersonValue[] = [{ fullName: 'A', questionnaire: { answers: {} } }];
    expect(removeBlockedInsureds(persons, undefined)).toEqual(persons);
  });
});

// PVIAD-341 — đổi quan hệ NĐBH số 1 từ "Bản thân" sang quan hệ khác.
describe('clearSelfAutofill', () => {
  it('xóa trắng Họ tên, Số định danh, Ngày sinh, SĐT, Email; giữ các trường khác', () => {
    const person = newInsuredPerson(true, {
      ...buyer,
      birthDate: '1990-01-01',
      email: 'a@b.com',
      address: { provinceCode: '01', wardCode: '001', street: '1 Hang Bai' },
    });
    const next = clearSelfAutofill(person);
    expect(next).toMatchObject({
      fullName: undefined,
      idNumber: undefined,
      birthDate: undefined,
      phone: undefined,
      email: undefined,
    });
    expect(next.idType).toBe('cccd');
    expect(next.address).toEqual(person.address);
    expect(next.questionnaire).toEqual(person.questionnaire);
  });
});

describe('toOrderInsured', () => {
  const questionnaire = {
    heightCm: 170,
    answers: { q2: 'no', q10Breast: 'no', q10Complication: 'no' } as const,
    married: 'yes' as const,
    childrenCount: 1,
    pregnant: 'no' as const,
  };

  it('drops female-only declarations for male insured', () => {
    const out = toOrderInsured({ gender: 'male', questionnaire, maternityWaitingAck: false });
    expect(out.questionnaire).toEqual({ heightCm: 170, answers: { q2: 'no' } });
    expect(out).not.toHaveProperty('maternityWaitingAck');
  });

  it('keeps everything for female insured', () => {
    const person = { gender: 'female' as const, questionnaire };
    expect(toOrderInsured(person)).toBe(person);
  });
});
