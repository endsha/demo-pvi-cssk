import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiGetMock = vi.fn();
const apiPostMock = vi.fn();

vi.mock('../../../utils/http', () => ({
  apiGet: (...args: unknown[]) => apiGetMock(...args),
  apiPost: (...args: unknown[]) => apiPostMock(...args),
}));

// Mock tắt qua build prod — nhưng test chạy dưới Vitest (import.meta.env.DEV
// mặc định true), nên phải ép rõ để đi đúng nhánh gọi API thật đang test.
vi.stubEnv('VITE_USE_MOCK', 'false');

const { csskHlbService } = await import('./csskHlbService');

describe('csskHlbService.initPayment', () => {
  beforeEach(() => {
    apiGetMock.mockReset();
    apiPostMock.mockReset();
  });

  it('KHÔNG gọi admin-api — trả thẳng paymentUrl đã có sẵn trên đơn', async () => {
    const result = await csskHlbService.initPayment('hlbvn', {
      orderId: 'order-1',
      paymentUrl: 'https://pay.example/checkout/order-1',
    });

    expect(result).toEqual({ paymentUrl: 'https://pay.example/checkout/order-1' });
    expect(apiGetMock).not.toHaveBeenCalled();
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it('đơn thiếu paymentUrl → reject rõ ràng thay vì gọi API với giá trị rỗng', async () => {
    await expect(
      csskHlbService.initPayment('hlbvn', { orderId: 'order-1', paymentUrl: '' }),
    ).rejects.toThrow(/liên kết thanh toán/);
  });
});

describe('csskHlbService.getOrderStatus', () => {
  beforeEach(() => {
    apiGetMock.mockReset();
  });

  it('gọi đúng endpoint và map insureds → certificates (1 GCNBH dùng chung cho cả đơn)', async () => {
    apiGetMock.mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'CSSK-20261001-ABCDEF',
      status: 'ISSUED',
      insureds: [
        { fullName: 'Nguyễn Văn A', planCode: 'KIM_CUONG' },
        { fullName: 'Trần Thị B', planCode: 'DONG' },
      ],
      certificateNo: '26/HLB/GCN/000001',
      certificateUrl: 'https://cert.example/order-1.pdf',
    });

    const result = await csskHlbService.getOrderStatus('hlbvn', { orderId: 'order-1' });

    expect(apiGetMock).toHaveBeenCalledWith(
      '/landing/hlbvn/cssk/orders/order-1/status',
    );
    expect(result.status).toBe('ISSUED');
    expect(result.certificates).toHaveLength(2);
    expect(result.certificates[0]).toMatchObject({
      index: 0,
      fullName: 'Nguyễn Văn A',
      certificateNo: '26/HLB/GCN/000001',
      certificateUrl: 'https://cert.example/order-1.pdf',
    });
    // Cùng 1 GCNBH cho cả đơn (D2) — số/link GIỐNG NHAU ở mọi NĐBH.
    expect(result.certificates[1].certificateNo).toBe('26/HLB/GCN/000001');
  });

  it('truyền waitMs (long-polling) qua query string, bỏ trống khi không truyền', async () => {
    apiGetMock.mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'CSSK-20261001-ABCDEF',
      status: 'PROCESSING',
      insureds: [],
    });

    await csskHlbService.getOrderStatus('hlbvn', { orderId: 'order-1' }, 20_000);

    expect(apiGetMock).toHaveBeenCalledWith(
      '/landing/hlbvn/cssk/orders/order-1/status?waitMs=20000',
    );
  });

  it('chưa có số GCN (PIAS chưa trả, kể cả khi status=ISSUED) → certificateNo/Url null, không giả lập', async () => {
    apiGetMock.mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'CSSK-20261001-ABCDEF',
      status: 'ISSUED',
      insureds: [{ fullName: 'Nguyễn Văn A', planCode: 'KIM_CUONG' }],
    });

    const result = await csskHlbService.getOrderStatus('hlbvn', { orderId: 'order-1' });

    expect(result.certificates[0].certificateNo).toBeNull();
    expect(result.certificates[0].certificateUrl).toBeNull();
  });
});
