import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

import { USE_MOCK } from '../../utils/mock';

interface TurnstileRenderOptions {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () =>
        window.turnstile
          ? resolve(window.turnstile)
          : reject(new Error('Turnstile script loaded without window.turnstile'));
      script.onerror = () => reject(new Error('Failed to load Turnstile script'));
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire: () => void;
}

/**
 * Handle imperative expose qua ref — parent gọi `reset()` sau mỗi lần
 * submit thành công/thất bại để widget re-issue token mới. Cloudflare
 * token là 1-time use: BE `siteverify` consume xong → gọi lần 2 với
 * cùng token → 403 "Xác minh Turnstile thất bại".
 */
export interface TurnstileWidgetHandle {
  reset: () => void;
}

/**
 * Renders the Cloudflare Turnstile challenge. Token có TTL ~5' nhưng chỉ
 * dùng được 1 lần với BE `siteverify` — parent bắt buộc gọi `ref.reset()`
 * sau mỗi mutate (thành công hoặc lỗi) để lấy token mới cho submit kế tiếp.
 */
export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget({ onVerify, onExpire }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<string | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        reset: () => {
          if (USE_MOCK && !import.meta.env.VITE_TURNSTILE_SITE_KEY) {
            onVerify('mock-turnstile-token');
            return;
          }
          if (widgetIdRef.current && window.turnstile) {
            window.turnstile.reset(widgetIdRef.current);
          }
        },
      }),
      [onVerify],
    );

    useEffect(() => {
      const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
      // Mock không có BE kiểm token — cấp token giả để form submit được.
      if (USE_MOCK && !siteKey) {
        onVerify('mock-turnstile-token');
        return;
      }
      if (!siteKey || !containerRef.current) return;

      let cancelled = false;
      loadTurnstile().then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: onVerify,
          'expired-callback': onExpire,
        });
      });

      return () => {
        cancelled = true;
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
        }
      };
      // Renders once per mount — onVerify/onExpire are stable setters from the caller.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return <div ref={containerRef} />;
  },
);
