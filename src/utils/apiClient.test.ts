import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { uploadToPresignedUrl } from './apiClient';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uploadToPresignedUrl', () => {
  it('PUT đúng URL, Content-Type đã ký, body là file', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    const file = new File(['x'], 'a.pdf', { type: 'application/pdf' });

    await uploadToPresignedUrl(
      { uploadUrl: 'https://s3.test/put?sig=1', contentType: 'application/pdf' },
      file,
    );

    expect(fetchMock).toHaveBeenCalledWith('https://s3.test/put?sig=1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: file,
    });
  });

  it('non-2xx → throw', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(
      uploadToPresignedUrl(
        { uploadUrl: 'https://s3.test/put', contentType: 'image/png' },
        new File(['x'], 'a.png'),
      ),
    ).rejects.toThrow('S3 upload failed (403)');
  });
});
