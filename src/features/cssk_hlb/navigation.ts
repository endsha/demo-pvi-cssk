import { useCallback, useMemo, type ComponentType, type PropsWithChildren } from 'react';
import { useNavigate } from 'react-router-dom';

import { PATHS, type CsskHlbStep } from '../../routes';
import { useCurrentStepIndex } from '../../wizard/useCurrentStepIndex';
import { PARTNER_CODE } from './config';
import { RequireInformation } from './guards';

const ROUTES = PATHS.webviews.csskHlb;

/** File trang (dưới `features/cssk_hlb/`) theo bước — App lazy-load, layout
 *  preload bước kế tiếp. */
export const STEP_PAGES: Record<CsskHlbStep, string> = {
  information: 'InformationPage',
  review: 'ReviewPage',
};

/** Guard theo bước (App bọc trang) — bước không có trong map không cần guard. */
export const STEP_GUARDS: Partial<Record<CsskHlbStep, ComponentType<PropsWithChildren>>> = {
  review: RequireInformation,
};

/** Mã đối tác gọi API — URL không có segment đối tác nên lấy từ config. */
export function useWebviewPartnerCode(): string {
  return PARTNER_CODE;
}

/** Điều hướng giữa các bước WHL-01. */
export function useCsskHlbNav() {
  const navigate = useNavigate();
  const currentIndex = useCurrentStepIndex(ROUTES.steps);

  const goTo = useCallback(
    (step: CsskHlbStep, opts?: { replace?: boolean }) =>
      navigate(ROUTES.step(step), { replace: opts?.replace }),
    [navigate],
  );

  return useMemo(
    () => ({
      currentIndex,
      goTo,
      next: () => {
        const step = ROUTES.steps[currentIndex + 1];
        if (step) goTo(step);
      },
      prev: () => {
        const step = ROUTES.steps[currentIndex - 1];
        if (step) goTo(step);
      },
    }),
    [currentIndex, goTo],
  );
}
