import { PLAN_CODES, type PlanCode } from '../config';
import { csskAge, endDateOf } from '../rules';
import type {
  OrderResult,
  OrderStatusResult,
  PaymentResult,
  QuoteInput,
  QuoteResult,
  SaveOrderInput,
} from './csskHlbService';

/**
 * MOCK cho `yarn dev` khi chưa trỏ được vào API thật. Biểu phí copy từ BRD
 * WHL-01 §1.3 (Phụ lục 05) — `pvi-admin-api` mới là nơi tính thật, bảng ở
 * đây chỉ để demo UI. Danh mục tỉnh/phường chỉ vài dòng mẫu (dữ liệu danh
 * mục, không phải chuỗi UI). Xóa file này khi BE đủ endpoint.
 */

type AgeBand = '1_3' | '4_10' | '11_40' | '41_50' | '51_60';

const bandOf = (insuredAge: number): AgeBand => {
  if (insuredAge <= 3) return '1_3';
  if (insuredAge <= 10) return '4_10';
  if (insuredAge <= 40) return '11_40';
  if (insuredAge <= 50) return '41_50';
  return '51_60';
};

/** Cột theo thứ tự PLAN_CODES: Kim Cương, Vàng, Titan, Bạc, Đồng. */
const MAIN_RATES: Record<AgeBand, number[]> = {
  '1_3': [12_592_000, 8_913_000, 4_975_000, 4_188_000, 2_617_000],
  '4_10': [7_754_000, 5_486_000, 3_060_000, 2_575_000, 1_609_000],
  '11_40': [7_062_000, 4_996_000, 2_786_000, 2_344_000, 1_465_000],
  '41_50': [7_754_000, 5_486_000, 3_060_000, 2_575_000, 1_609_000],
  '51_60': [9_136_000, 6_465_000, 3_607_000, 3_036_000, 1_897_000],
};

const OUTPATIENT_RATES: Record<AgeBand, number[]> = {
  '1_3': [8_797_000, 7_478_000, 4_949_000, 4_399_000, 2_750_000],
  '4_10': [5_376_000, 4_570_000, 3_024_000, 2_688_000, 1_680_000],
  '11_40': [4_888_000, 4_155_000, 2_750_000, 2_444_000, 1_528_000],
  '41_50': [5_376_000, 4_570_000, 3_024_000, 2_688_000, 1_680_000],
  '51_60': [6_354_000, 5_401_000, 3_574_000, 3_177_000, 1_986_000],
};

const DENTAL_RATES = [1_197_000, 957_000, 599_000, 479_000, 300_000];
const MATERNITY_RATES = [6_534_000, 5_228_000, 3_267_000, 0, 0];
const DEATH_ILLNESS_RATES = [1_500_000, 1_000_000, 500_000, 400_000, 250_000];

const col = (plan: PlanCode) => PLAN_CODES.indexOf(plan);

const delay = <T>(value: T, ms = 300) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

/** Giờ thanh toán giả lập theo orderId — mất khi reload (mock). */
const paidAt = new Map<string, number>();
const orders = new Map<string, SaveOrderInput & OrderResult>();
let sequence = 2407;

const quote = (input: QuoteInput): QuoteResult => {
  const insuredPersons = input.insuredPersons.map((p, index) => {
    const age = csskAge(p.birthDate, input.startDate);
    const band = bandOf(age);
    const c = col(p.planCode);
    const mainPremium = MAIN_RATES[band][c];
    const o = p.optInBenefits;
    const supplementaryPremium =
      (o.outpatient ? OUTPATIENT_RATES[band][c] : 0) +
      (o.dental ? DENTAL_RATES[c] : 0) +
      (o.maternity ? MATERNITY_RATES[c] : 0) +
      (o.deathIllness ? DEATH_ILLNESS_RATES[c] : 0);
    return {
      index,
      age,
      mainPremium,
      supplementaryPremium,
      totalPremium: mainPremium + supplementaryPremium,
    };
  });
  return {
    insuredPersons,
    totalPremium: insuredPersons.reduce((sum, p) => sum + p.totalPremium, 0),
  };
};

export const csskHlbMock = {
  quote: (input: QuoteInput) => delay(quote(input)),

  saveOrder: (input: SaveOrderInput): Promise<OrderResult> => {
    const id = `mock-${Date.now()}`;
    const totalPremium = quote({
      startDate: input.startDate,
      insuredPersons: input.insuredPersons.map((p) => ({
        birthDate: p.birthDate!,
        gender: p.gender!,
        planCode: p.planCode!,
        optInBenefits: p.optIn!,
      })),
    }).totalPremium;
    const result: OrderResult = {
      orderId: id,
      orderCode: `CSSK-MOCK-${sequence++}`,
      totalPremium,
      startDate: input.startDate,
      endDate: endDateOf(input.startDate),
      // Mock bỏ qua cổng thanh toán thật — rỗng, `initPayment` mock tự next().
      paymentUrl: '',
    };
    orders.set(id, { ...input, ...result });
    return delay(result, 600);
  },

  /** Mock bỏ qua cổng thanh toán — trả URL rỗng, UI tự sang màn kết quả. */
  initPayment: (orderId: string): Promise<PaymentResult> => {
    paidAt.set(orderId, Date.now());
    return delay({ paymentUrl: '' });
  },

  /** "Đang xử lý" ~4s sau thanh toán rồi "Đã cấp đơn". */
  getOrderStatus: (orderId: string): Promise<OrderStatusResult> => {
    const order = orders.get(orderId);
    const paid = paidAt.get(orderId);
    const issued = !paid || Date.now() - paid > 4_000;
    return delay({
      orderId,
      orderCode: order?.orderCode ?? '26A1200002407',
      status: issued ? 'ISSUED' : 'PROCESSING',
      certificates: (order?.insuredPersons ?? []).map((p, index) => ({
        index,
        fullName: p.fullName ?? '',
        planCode: p.planCode!,
        certificateNo: issued ? `26/HLB/GCN/${String(index + 1).padStart(6, '0')}` : null,
        certificateUrl: null,
      })),
    });
  },

  submitLead: () => delay(undefined),

};
