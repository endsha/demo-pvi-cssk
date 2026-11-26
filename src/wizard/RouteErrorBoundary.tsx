import { Component, type ReactNode } from 'react';
import { Button, Result } from 'antd';
import { useTranslation } from 'react-i18next';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

function ErrorFallback() {
  const { t } = useTranslation('common');
  return (
    <div
      style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Result
        status="warning"
        title={t('routeError.title')}
        subTitle={t('routeError.subtitle')}
        extra={
          <Button type="primary" onClick={() => window.location.reload()}>
            {t('routeError.reload')}
          </Button>
        }
      />
    </div>
  );
}

/**
 * Catches errors thrown while rendering a lazy route chunk (e.g. chunk
 * download failed after a deploy, or a registry entry points at a missing
 * export). Without this the whole app blanks; with it the user sees a retry
 * button that reloads the page.
 *
 * Class component because React error boundaries have no hook API yet;
 * the fallback UI is a functional child so it can `useTranslation`.
 */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[RouteErrorBoundary]', error, info);
  }

  render() {
    if (this.state.error) return <ErrorFallback />;
    return this.props.children;
  }
}
