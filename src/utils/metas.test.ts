import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiPostMock = vi.fn();

vi.stubEnv('VITE_API_BASE_URL', import.meta.env.VITE_API_BASE_URL || 'https://admin.test/api/v1');
// Test nhánh gọi API thật — bản demo mặc định bật mock.
vi.stubEnv('VITE_USE_MOCK', 'false');

vi.mock('./http', async (orig) => ({
  ...(await orig<typeof import('./http')>()),
  apiPost: (...a: unknown[]) => apiPostMock(...a),
}));

const { fetchMetas } = await import('./metas');

beforeEach(() => apiPostMock.mockReset());

describe('fetchMetas', () => {
  it('CITY: 1 trang đủ total → gọi 1 lần, không gửi refCode', async () => {
    apiPostMock.mockResolvedValue({ data: [{ code: '79', name: 'HCM' }], pagination: { page: 1, pageSize: 200, total: 1 } });
    await expect(fetchMetas('gsm', 'CITY')).resolves.toEqual([{ code: '79', name: 'HCM' }]);
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    expect(apiPostMock).toHaveBeenCalledWith('/landing/gsm/metas/list', { type: 'CITY', page: 1, pageSize: 200 });
  });

  it('WARD: lặp trang tới khi đủ total, gửi refCode = mã tỉnh', async () => {
    apiPostMock
      .mockResolvedValueOnce({ data: [{ code: 'w1', name: 'A' }], pagination: { page: 1, pageSize: 200, total: 2 } })
      .mockResolvedValueOnce({ data: [{ code: 'w2', name: 'B' }], pagination: { page: 2, pageSize: 200, total: 2 } });
    await expect(fetchMetas('gsm', 'WARD', '79')).resolves.toEqual([
      { code: 'w1', name: 'A' },
      { code: 'w2', name: 'B' },
    ]);
    expect(apiPostMock).toHaveBeenLastCalledWith('/landing/gsm/metas/list', { type: 'WARD', page: 2, pageSize: 200, refCode: '79' });
  });
});
