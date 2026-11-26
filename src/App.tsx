import { Fragment, Suspense, type ComponentType } from 'react';
import { Spin } from 'antd';
import { Navigate, Route, Routes } from 'react-router-dom';

import { ScrollToTop } from './components/ScrollToTop';
import {
  STEP_GUARDS as CSSK_HLB_GUARDS,
  STEP_PAGES as CSSK_HLB_PAGES,
} from './features/cssk_hlb/navigation';
import { PATHS, type CsskHlbStep } from './routes';
import { RouteErrorBoundary } from './wizard/RouteErrorBoundary';
import { loadLazy } from './wizard/moduleLoader';

// WHL-01 — load qua moduleLoader để dùng chung chunk với
// `preloadFeatureModule` ở CsskHlbLayout.
const CsskHlbLayout = loadLazy('cssk_hlb', 'CsskHlbLayout', 'CsskHlbLayout');
const CsskHlbEntry = loadLazy('cssk_hlb', 'CsskHlbLayout', 'CsskHlbEntry');
const csskHlbStepPages = Object.fromEntries(
  PATHS.webviews.csskHlb.steps.map((step) => [
    step,
    loadLazy('cssk_hlb', CSSK_HLB_PAGES[step], CSSK_HLB_PAGES[step]),
  ]),
) as Record<CsskHlbStep, ComponentType>;

function PageLoader() {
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

function App() {
  return (
    <>
      <ScrollToTop />
      <RouteErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route index element={<Navigate to={PATHS.webviews.csskHlb.base()} replace />} />
            <Route path={PATHS.webviews.csskHlb.pattern} element={<CsskHlbLayout />}>
              <Route index element={<CsskHlbEntry />} />
              {PATHS.webviews.csskHlb.steps.map((step) => {
                const Page = csskHlbStepPages[step];
                const Guard = CSSK_HLB_GUARDS[step] ?? Fragment;
                return (
                  <Route
                    key={step}
                    path={step}
                    element={
                      <Guard>
                        <Page />
                      </Guard>
                    }
                  />
                );
              })}
              {/* Bước không tồn tại → về Bước 1 (giữ query). */}
              <Route path="*" element={<CsskHlbEntry />} />
            </Route>
            <Route path="*" element={<Navigate to={PATHS.webviews.csskHlb.base()} replace />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </>
  );
}

export default App;
