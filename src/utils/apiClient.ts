/**
 * Shared fetch-client factory. Each backend gets its own client instance
 * (`http.ts` → pvi-admin-api) — the
 * factory only owns the mechanics (JSON/FormData body, blob download, error
 * dispatch); header injection and error mapping are per-backend hooks.
 */

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  responseType?: 'json' | 'blob';
}

export interface ApiClientConfig {
  /** Resolved per request so a client whose env var is optional only fails
   *  when it is actually used. */
  baseUrl: () => string;
  /** Add backend-specific headers (auth, attribution). Mutates in place. */
  decorateHeaders?: (headers: Record<string, string>) => void;
  /** Inspect a JSON response; return an Error to throw, or undefined when
   *  the response is a success. */
  checkJson: (response: Response, json: unknown) => Error | undefined;
  /** Error to throw when a blob download fails (non-2xx). */
  blobError: (response: Response) => Promise<Error> | Error;
}

export function createApiClient(config: ApiClientConfig) {
  async function apiFetch<T = unknown>(
    path: string,
    options: ApiFetchOptions = {},
  ): Promise<T> {
    const { body, headers, responseType = 'json', ...rest } = options;

    const finalHeaders: Record<string, string> = {
      ...(headers as Record<string, string> | undefined),
    };
    const isFormData = body instanceof FormData;
    if (!isFormData && body !== undefined && !finalHeaders['Content-Type']) {
      finalHeaders['Content-Type'] = 'application/json';
    }
    config.decorateHeaders?.(finalHeaders);

    const response = await fetch(`${config.baseUrl()}${path}`, {
      ...rest,
      headers: finalHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });

    if (responseType === 'blob') {
      if (!response.ok) throw await config.blobError(response);
      return (await response.blob()) as unknown as T;
    }

    const json = (await response.json().catch(() => null)) as T | null;

    const error = config.checkJson(response, json);
    if (error) throw error;

    if (json === null) {
      throw new Error(`Request failed (${response.status})`);
    }

    return json as T;
  }

  return {
    apiFetch,
    apiGet: <T>(path: string, options?: ApiFetchOptions) =>
      apiFetch<T>(path, { ...options, method: 'GET' }),
    apiPost: <T>(path: string, body?: unknown, options?: ApiFetchOptions) =>
      apiFetch<T>(path, { ...options, method: 'POST', body }),
    apiPut: <T>(path: string, body?: unknown, options?: ApiFetchOptions) =>
      apiFetch<T>(path, { ...options, method: 'PUT', body }),
  };
}

/**
 * PUT file thẳng lên presigned URL của S3. Không đi qua `createApiClient`:
 * đích là S3 (không phải BE), không có envelope JSON, không gắn header
 * auth/partner. `Content-Type` phải đúng giá trị BE đã ký vào URL; không tự
 * set `Content-Length` (trình duyệt gửi theo file — BE ký đúng `file.size`).
 */
export async function uploadToPresignedUrl(
  target: { uploadUrl: string; contentType: string },
  file: File,
): Promise<void> {
  const response = await fetch(target.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': target.contentType },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`S3 upload failed (${response.status})`);
  }
}
