import { useLocation } from 'react-router-dom';

/**
 * Given the ordered list of step paths (last URL segment), returns the index
 * of the step matching the current location. Falls back to 0 when no match.
 * Used by wizard layouts to drive the stepper indicator.
 */
export function useCurrentStepIndex(paths: readonly string[]): number {
  const { pathname } = useLocation();
  const idx = paths.findIndex((p) => pathname.endsWith(p));
  return idx >= 0 ? idx : 0;
}
