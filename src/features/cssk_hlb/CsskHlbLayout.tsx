import { useEffect } from 'react';
import { Result, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';

import { useLandingProductConfig } from '../../hooks/useLandingConfig';
import { PATHS } from '../../routes';
import { USE_MOCK } from '../../utils/mock';
import { preloadFeatureModule } from '../../wizard/moduleLoader';
import { WizardShell } from '../../wizard/WizardShell';
import { LANDING_PRODUCT_SLUG, PARTNER_CODE } from './config';
import { STEP_PAGES, useCsskHlbNav } from './navigation';
import './csskHlb.css';

const ROUTES = PATHS.webviews.csskHlb;

/**
 * Shell WHL-01 (`/cssk/*`). Hỏi `landing/config/<PARTNER_CODE>/cssk`,
 * endpoint này 404 khi đối tác không tồn tại HOẶC chưa được gán sản phẩm
 * này (`PartnerProductScope` — do admin gán trên Portal).
 */
export function CsskHlbLayout() {
  const { t } = useTranslation('csskHlb');
  const {
    data: config,
    isLoading,
    isError,
  } = useLandingProductConfig(USE_MOCK ? undefined : PARTNER_CODE, LANDING_PRODUCT_SLUG);
  // Mock: không hỏi BE, coi như sản phẩm luôn được bán.
  const valid = USE_MOCK || (!isError && !!config);
  const nav = useCsskHlbNav();
  const current = nav.currentIndex;

  // Warm chunk bước kế tiếp (rule lazy-chunk-preload) — như WizardLayoutRoute.
  useEffect(() => {
    if (!valid) return;
    const next = ROUTES.steps[current + 1];
    if (next) preloadFeatureModule('cssk_hlb', STEP_PAGES[next]);
  }, [current, valid]);

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: '60vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Spin size="large" />
      </div>
    );
  }

  // 404 cứng (không link về trang chủ PVI — webview không có "home"). Không
  // dùng `pages/NotFound` vì trang đó đọc partner store của luồng /partner.
  if (!valid) {
    return (
      <Result
        status="404"
        title={t('common:notFound.title')}
        subTitle={t('common:notFound.subtitle')}
        style={{ padding: 'clamp(32px, 6vw, 64px) 16px' }}
      />
    );
  }

  return (
    <WizardShell
      current={current}
      steps={ROUTES.steps.map((s) => ({ title: t(`steps.${s}`) }))}
      // Feature tự dựng layout (section card + panel tóm tắt, tràn viền
      // mobile) → bỏ card bọc của shell.
      theme={{
        cardMaxWidth: 1200,
        cardBackground: 'transparent',
        cardBorder: 'none',
        cardShadow: 'none',
        cardPadding: '0',
        stepperMaxWidth: 880,
        // Thanh "Tổng phí + Tiếp tục" dính đáy là thứ cuối cùng của trang.
        // Để shell chừa thêm khoảng trống dưới nó thì sau khi cuộn hết nội
        // dung vẫn còn một dải nền xám cuộn được — xem `bodyPaddingBottom`.
        bodyPaddingBottom: 0,
      }}
      onStepClick={(index) => nav.goTo(ROUTES.steps[index])}
      onLogoClick={null}
    />
  );
}

/**
 * Entry `/cssk` — vào thẳng Bước 1 (BRD §0.2), giữ nguyên query UTM để
 * InformationPage lưu kèm đơn.
 */
export function CsskHlbEntry() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: ROUTES.step(ROUTES.steps[0]), search }} replace />;
}
