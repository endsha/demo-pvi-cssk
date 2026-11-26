import { Grid } from 'antd';

/**
 * Single source of truth for imperative breakpoint logic (mobile drawer,
 * compact stepper, table→card swaps). Aligned to antd Grid so it agrees with
 * `Col` breakpoint props. See `.claude/rules/responsive-design.md`.
 *
 * - isMobile : < 768px  (antd md === false)
 * - isTablet : 768–991  (md && !lg)
 * - isDesktop: ≥ 992px  (lg and up)
 */
export function useResponsive() {
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const isTablet = !!screens.md && !screens.lg;
  const isDesktop = !!screens.lg;
  return { screens, isMobile, isTablet, isDesktop };
}
