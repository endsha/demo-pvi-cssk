/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  /** pvi-partners-api (4P) base, gồm `/api/v1` — flow webview WHL-01. */
  /** `false` = tắt mock, gọi API thật. Mặc định bật. */
  readonly VITE_USE_MOCK?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
