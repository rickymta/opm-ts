import { Component, type ErrorInfo, type ReactElement, type ReactNode } from 'react';
import { t } from '../i18n';
import { Icon } from '../ui/art/Icon';
import { StageCta } from '../ui/stage';
import { Button } from '../ui/components';
import { StageBackdrop } from '../ui/stage/StageBackdrop';
import { STAGE_QUERY } from '../ui/stage/useStageMode';
import { formatRoute, navigate, useRoute } from './router';
import type { Route } from './route';
import { TITLE_KEY } from './titleKeys';
import './app-error.css';

/**
 * Khi nào hàng rào lỗi tự gỡ: chỉ khi ĐANG có lỗi và khoá đặt lại (đường dẫn hiện tại) đã đổi. Hàm thuần để test không cần DOM.
 */
export function shouldResetBoundary(hasError: boolean, prevKey: string, nextKey: string): boolean {
  return hasError && prevKey !== nextKey;
}

export interface ErrorBoundaryProps {
  /** `scene`: bọc màn đang định tuyến (khung vẫn còn); `app`: ngoài cùng, không phụ thuộc store. */
  scope: 'scene' | 'app';
  /** Đổi khoá = đặt lại (thường là `formatRoute(route)`). */
  resetKey: string;
  /** Tên màn hiển thị trong thông báo. */
  routeName: string;
  /** Có sân khấu 1600 px: fallback là cửa sổ game; ngược lại bố cục cũ. */
  stage?: boolean;
  children: ReactNode;
}

interface State { error: Error | null }

export class AppErrorBoundary extends Component<ErrorBoundaryProps, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(`[AppErrorBoundary:${this.props.scope}] ${this.props.routeName}`, error, info.componentStack);
  }

  override componentDidUpdate(prev: ErrorBoundaryProps): void {
    if (shouldResetBoundary(this.state.error !== null, prev.resetKey, this.props.resetKey)) this.setState({ error: null });
  }

  private reset = (): void => this.setState({ error: null });

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <ErrorFallback
        scope={this.props.scope}
        routeName={this.props.routeName}
        stage={this.props.stage ?? false}
        error={error}
        onHome={() => {
          navigate({ name: 'hub' });
          this.reset();
        }}
      />
    );
  }
}

interface FallbackProps { scope: 'scene' | 'app'; routeName: string; stage: boolean; error: Error; onHome: () => void }

/** Giao diện lỗi. Chỉ dùng i18n tĩnh + router (không store), nên vẫn dựng được khi chính store là thủ phạm. */
function ErrorFallback({ scope, routeName, stage, error, onHome }: FallbackProps): ReactElement {
  const key = TITLE_KEY[routeName as Route['name']];
  const screen = key ? t(key) : t('app.error.thisScreen');
  const body = (
    <section className="st-window app-err__window" role="alert" data-testid="app-error" data-scope={scope} aria-labelledby="app-error-title">
      <h1 id="app-error-title" className="st-plate st-window__title">{t('app.error.title')}</h1>
      <div className="st-window__body app-err__body">
        <p className="app-err__lead"><Icon name="warning" size={26} />{t('app.error.body', { route: screen })}</p>
        {key ? <p className="app-err__route"><span className="st-chip st-chip--lock">{t('app.error.route', { route: screen })}</span></p> : null}
        {import.meta.env.DEV ? (
          <details className="app-err__detail">
            <summary>{t('app.error.detail')}</summary>
            <pre data-testid="app-error-detail">{error.message}</pre>
          </details>
        ) : null}
        <div className="app-err__actions">
          <button type="button" className="st-btn st-btn--lg" data-testid="app-error-reload" onClick={() => window.location.reload()}>
            <Icon name="retry" size={24} />{t('app.error.reload')}
          </button>
          <StageCta size="sm" icon="hub" testId="app-error-home" onClick={onHome}>{t('common.backToHub')}</StageCta>
        </div>
      </div>
    </section>
  );
  if (!stage) {
    return (
      <div className="app-err app-err--legacy">
        <div className="app-err__legacy-card" role="alert" data-testid="app-error" data-scope={scope}>
          <h1 className="app-err__legacy-title">{t('app.error.title')}</h1>
          <p>{t('app.error.body', { route: screen })}</p>
          {import.meta.env.DEV ? <pre className="app-err__legacy-pre" data-testid="app-error-detail">{error.message}</pre> : null}
          <div className="app-err__legacy-actions">
            <Button variant="primary" icon="hub" data-testid="app-error-home" onClick={onHome}>{t('common.backToHub')}</Button>
            <Button variant="secondary" icon="retry" data-testid="app-error-reload" onClick={() => window.location.reload()}>{t('app.error.reload')}</Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={`app-err app-err--${scope}`}>
      <StageBackdrop kind="sea" tone="dusk" />
      {body}
    </div>
  );
}

/** Tên màn + khoá đặt lại từ route hiện tại (hook, dùng bên trong App). */
export function useBoundaryKeys(): { resetKey: string; routeName: string } {
  const route = useRoute();
  return { resetKey: formatRoute(route), routeName: route.name };
}

/** Hàng rào ngoài cùng cho `main.tsx`: không dùng hook store; đọc route trực tiếp từ hash qua router. */
export function AppRootBoundary({ children }: { children: ReactNode }): ReactElement {
  return <RootInner>{children}</RootInner>;
}

function RootInner({ children }: { children: ReactNode }): ReactElement {
  // `useRoute` chỉ nghe sự kiện hashchange (không store).
  const { resetKey, routeName } = useBoundaryKeys();
  const stage = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia(STAGE_QUERY).matches;
  return <AppErrorBoundary scope="app" resetKey={resetKey} routeName={routeName} stage={stage}>{children}</AppErrorBoundary>;
}
