import type { CSSProperties, ReactNode } from 'react';
import { Flex } from 'antd';
import { Outlet } from 'react-router-dom';

import { FlowStepper } from '../components/FlowStepper';
import { LanguageToggle } from '../components/LanguageToggle';
import { useResponsive } from '../hooks/useResponsive';

export interface WizardTheme {
  pageBackground?: string;
  headerBackground?: string;
  headerBorder?: string;
  stepperMaxWidth?: number;
  cardMaxWidth?: number;
  cardBorderRadius?: number;
  cardShadow?: string;
  cardPadding?: string;
  /** Override wrapper card background — set `transparent` để bỏ card
   *  container hoàn toàn cho product tự dựng layout riêng (VD Vinfast port
   *  1:1 từ standalone app có layout `insurance-info-container` riêng). */
  cardBackground?: string;
  /** Override wrapper card border — pair với `cardBackground: transparent`
   *  set `none` để invisible. */
  cardBorder?: string;
  /**
   * Khoảng trống dưới đáy phần thân, mặc định 24px (mobile) / 32px (desktop).
   *
   * Đặt `0` cho luồng tự dựng thanh hành động dính đáy: khoảng trống đó nằm
   * DƯỚI thanh, thành một dải nền thừa cuộn thêm được sau khi đã hết nội
   * dung — nhìn như trang bị lỗi.
   *
   * CHỈ có tác dụng dưới 992px. Thanh dính đáy là thứ của mobile và tablet;
   * từ 992px trở lên bố cục chuyển sang hai cột, panel tóm tắt nằm bên phải
   * và không có thanh nào ở đáy — lúc đó vẫn cần khoảng thở cuối trang như
   * mọi luồng khác.
   */
  bodyPaddingBottom?: number;
}

interface Props {
  steps: { title: string }[];
  current: number;
  theme?: WizardTheme;
  /** Optional custom body. Defaults to `<Outlet />` for route-nested layouts. */
  children?: ReactNode;
  /**
   * Step-back navigation. Receives the target index; the terminal /
   * forward-click locks below still apply.
   */
  onStepClick: (index: number) => void;
  /** Logo click. `null` = logo is not a link (webview has no home). */
  onLogoClick: (() => void) | null;
}

// `bodyPaddingBottom` cố ý nằm ngoài: mặc định của nó khác nhau giữa mobile và
// desktop nên không đặt được một giá trị ở đây; không khai thì `?? ` bên dưới
// giữ nguyên 24/32 như cũ.
const DEFAULTS: Required<Omit<WizardTheme, 'bodyPaddingBottom'>> = {
  pageBackground: '#F5F7FA',
  headerBackground: 'rgba(255,255,255,0.85)',
  headerBorder: '1px solid rgba(0,100,224,0.1)',
  stepperMaxWidth: 800,
  cardMaxWidth: 1040,
  cardBorderRadius: 20,
  cardShadow: '0 1px 2px rgba(15,36,74,0.04), 0 12px 32px rgba(15,36,74,0.08)',
  cardPadding: 'clamp(28px, 4vw, 44px)',
  cardBackground: '#fff',
  cardBorder: '1px solid #ECEFF3',
};

/**
 * Shared wizard shell: sticky logo+language header, responsive stepper, and a
 * centered white card that wraps the current step's `<Outlet />`.
 *
 * On mobile the card renders edge-to-edge (no radius, shadow, or side gutters)
 * per `.claude/rules/responsive-design.md` §5. Per-feature theming is limited
 * to the fields on `WizardTheme` — keep divergences minimal.
 */
export function WizardShell({ steps, current, theme, children, onStepClick, onLogoClick }: Props) {
  const { isMobile, isDesktop } = useResponsive();
  const t = { ...DEFAULTS, ...theme };

  // The last step is always the terminal state (Success / Result) — the order
  // exists at the backend and cannot be edited by walking back. Locking here
  // prevents accidental jumps that would put UI state out of sync with
  // whatever the backend has already recorded.
  const isTerminal = current === steps.length - 1;
  const handleStepClick = (targetIndex: number) => {
    if (isTerminal) return;
    if (targetIndex >= current) return;
    onStepClick(targetIndex);
  };

  const pageStyle: CSSProperties = {
    minHeight: '100vh',
    background: t.pageBackground,
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
  };

  const headerStyle: CSSProperties = {
    background: t.headerBackground,
    backdropFilter: 'blur(12px)',
    borderBottom: t.headerBorder,
    padding: isMobile ? '12px 16px' : '12px 32px',
    position: 'sticky',
    top: 0,
    zIndex: 10,
  };

  const stepperContainerStyle: CSSProperties = {
    maxWidth: t.stepperMaxWidth,
    width: '100%',
    margin: '24px auto 0',
    padding: '0 16px',
  };

  const bodyStyle: CSSProperties = isMobile
    ? {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: `0 0 ${t.bodyPaddingBottom ?? 24}px`,
        position: 'relative',
        zIndex: 1,
      }
    : {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        // Từ 992px không có thanh dính đáy nên bỏ qua `bodyPaddingBottom`.
        padding: `24px 20px ${isDesktop ? 32 : t.bodyPaddingBottom ?? 32}px`,
        position: 'relative',
        zIndex: 1,
      };

  const cardStyle: CSSProperties = isMobile
    ? {
        width: '100%',
        maxWidth: t.cardMaxWidth,
        background: t.cardBackground,
        borderRadius: 0,
        boxShadow: 'none',
        border: 'none',
        padding: t.cardBackground === 'transparent' ? 0 : '24px 16px',
      }
    : {
        width: '100%',
        maxWidth: t.cardMaxWidth,
        background: t.cardBackground,
        borderRadius: t.cardBorderRadius,
        boxShadow: t.cardShadow,
        border: t.cardBorder,
        padding: t.cardBackground === 'transparent' ? 0 : t.cardPadding,
      };

  return (
    <div style={pageStyle}>
      <div style={headerStyle}>
        <Flex align="center" justify="space-between" gap={12}>
          <img
            src="/Logo PVI.svg"
            alt="PVI"
            height={36}
            style={{ display: 'block', cursor: onLogoClick === null ? 'default' : 'pointer' }}
            onClick={onLogoClick ?? undefined}
          />
          <LanguageToggle />
        </Flex>
      </div>

      <div style={stepperContainerStyle}>
        <FlowStepper
          current={current}
          items={steps}
          onStepClick={isTerminal ? undefined : handleStepClick}
        />
      </div>

      <div style={bodyStyle}>
        <div className="animate-fade-slide-up animate-delay-1" style={cardStyle}>
          {children ?? <Outlet />}
        </div>
      </div>
    </div>
  );
}
