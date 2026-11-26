import { Modal } from 'antd';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Regression net cho `http.ts` sau khi tách factory `apiClient.ts` — hành vi
 * với caller cũ (admin-api) phải giữ nguyên: Bearer,
 * modal hết phiên khi 401, message từ envelope.
 */

type HttpModule = typeof import('./http');
let http: HttpModule;

const fetchMock = vi.fn<typeof fetch>();
const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeAll(async () => {
  vi.stubEnv('VITE_API_BASE_URL', import.meta.env.VITE_API_BASE_URL || 'https://admin.test/api/v1');
  http = await import('./http');
});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin-api http client', () => {
  it('injects Bearer token', async () => {
    sessionStorage.setItem('accessToken', 'tok');
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await http.apiPost('/landing/x', { a: 1 });

    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('throws the envelope message on non-2xx', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: { message: 'Bad input' } }));
    await expect(http.apiGet('/x')).rejects.toThrow('Bad input');
  });

  it('opens the session-expired modal on 401 and throws Unauthorized', async () => {
    const spy = vi.spyOn(Modal, 'error').mockImplementation(() => ({}) as never);
    fetchMock.mockResolvedValueOnce(jsonResponse(401, {}));
    await expect(http.apiGet('/x')).rejects.toThrow('Unauthorized');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('401 GSM_LOOKUP_SESSION_INVALID: không mở modal, ném AdminApiError giữ code', async () => {
    const spy = vi.spyOn(Modal, 'error').mockImplementation(() => ({}) as never);
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        success: false,
        error: { code: 'GSM_LOOKUP_SESSION_INVALID', message: 'Phiên tra cứu hết hạn' },
      }),
    );
    const err = await http.apiGet('/landing/lookup/gsm/claims').catch((e: unknown) => e);
    expect(http.isAdminApiError(err, 'GSM_LOOKUP_SESSION_INVALID')).toBe(true);
    expect((err as InstanceType<typeof http.AdminApiError>).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('surfaces the real envelope message for failed blob downloads (PVIAD-238)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: { message: 'boom' } }));
    await expect(http.apiFetch('/x', { responseType: 'blob' })).rejects.toThrow('boom');
  });
});
