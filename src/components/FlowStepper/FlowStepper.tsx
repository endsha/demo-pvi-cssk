import { Flex, Steps, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

import { useResponsive } from '../../hooks/useResponsive';

const { Text } = Typography;

export interface FlowStepperProps {
  current: number;
  items: { title: string }[];
  /** Max width of the desktop stepper track. */
  maxWidth?: number;
  /**
   * Enables clicking a completed (`index < current`) step to jump back to it.
   * Wire to `useWizardNav.goTo(stepKey)` at the call site. Undefined = static
   * (non-interactive) stepper — used on terminal steps (e.g. Success) where
   * the order is already at the backend and cannot be edited.
   */
  onStepClick?: (index: number) => void;
}

/**
 * Responsive wizard progress indicator. See `.claude/rules/responsive-design.md` §5.
 * - Mobile: current step name + "Bước X/Y" + a segmented progress bar (no clipping).
 *   Non-interactive — touch targets on the tiny segments would collide.
 * - Tablet/Desktop: full antd Steps with vertical titles, centered and capped.
 *   Past steps are clickable when `onStepClick` is provided.
 */
export function FlowStepper({ current, items, maxWidth = 720, onStepClick }: FlowStepperProps) {
  const { t } = useTranslation('common');
  const { isMobile } = useResponsive();
  const total = items.length;
  const safeCurrent = Math.min(Math.max(current, 0), total - 1);

  if (isMobile) {
    return (
      <Flex vertical gap={10}>
        <Flex justify="space-between" align="baseline" gap={12}>
          <Text strong style={{ color: '#1B365D', fontSize: 16 }}>
            {items[safeCurrent]?.title}
          </Text>
          <Text style={{ color: '#5D6C7B', fontSize: 13, whiteSpace: 'nowrap' }}>
            {t('stepper.progress', { current: safeCurrent + 1, total })}
          </Text>
        </Flex>
        <Flex gap={6} aria-hidden="true">
          {items.map((_, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 2,
                background: i <= safeCurrent ? '#0064E0' : '#DEE3E9',
                transition: 'background 200ms ease',
              }}
            />
          ))}
        </Flex>
      </Flex>
    );
  }

  // antd Steps fires onChange for any item without `disabled: true`. Marking
  // current + future items disabled means only past steps can be clicked.
  const stepItems = items.map((item, i) => ({
    ...item,
    disabled: !onStepClick || i >= safeCurrent,
  }));

  return (
    <Flex justify="center">
      <Steps
        current={safeCurrent}
        responsive={false}
        titlePlacement="vertical"
        size="small"
        items={stepItems}
        onChange={onStepClick}
        style={{ maxWidth, width: '100%' }}
      />
    </Flex>
  );
}
