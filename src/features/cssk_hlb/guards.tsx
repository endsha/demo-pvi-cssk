import type { PropsWithChildren } from 'react';
import { Navigate } from 'react-router-dom';

import { PATHS, type CsskHlbStep } from '../../routes';
import { useCsskHlbStore } from './store';

/** Guard bước WHL-01. */
function StepGate({ ok, redirectTo, children }: PropsWithChildren<{ ok: boolean; redirectTo: CsskHlbStep }>) {
  return ok ? (
    <>{children}</>
  ) : (
    <Navigate to={PATHS.webviews.csskHlb.step(redirectTo)} replace />
  );
}

/**
 * Step 2 cần dữ liệu Step 1 trong bộ nhớ (store không persist PII) — KHÔNG
 * còn đòi `order`: đơn chỉ tạo khi khách bấm "Xác nhận" ở chính Review
 * (2026-10-02 — trước đó Step 1 tạo đơn sớm, Review chỉ hiển thị lại).
 */
export function RequireInformation({ children }: PropsWithChildren) {
  const ok = useCsskHlbStore(
    (s) => s.informationCompleted && s.form.insuredPersons.length > 0,
  );
  return <StepGate ok={ok} redirectTo="information">{children}</StepGate>;
}
