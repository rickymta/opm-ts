import type { ReactElement } from 'react';
import { t } from '../i18n';
import { InlineError, Spinner } from '../ui/components';
import { Icon } from '../ui/art/Icon';
import { GameMark } from '../ui/art/Backdrop';
import { SceneHudMute, StageBackdrop, StageCta } from '../ui/stage';
import { useSplashController } from './useSplashController';
import './SplashScene.css';

/** Cảnh chờ trước vào game: biển ban ngày, cửa sổ giữa sân khấu với logo, dòng trạng thái, và nút thử lại / đăng xuất khi chậm hoặc lỗi. */
export function SplashScene(): ReactElement {
  const { busy, contentError, showBlock, retry, logout, statusKey, connKey, errorKey } = useSplashController();

  return (
    <div className="spl-scene" data-testid="splash">
      <StageBackdrop kind="sea" tone="day" />
      <div className="sf__cluster spl-hud">
        <SceneHudMute />
      </div>
      <div className="st-window spl-window">
        <div className="spl-body">
          <div className="spl-medal"><GameMark size={96} /></div>
          <h1 className="spl-title">{t('app.title')}</h1>
          <div className="spl-status" role="status">
            {contentError ? null : (
              <>
                <Spinner size={20} />
                <span>{t(statusKey)}</span>
              </>
            )}
          </div>
          <p className="spl-conn">{t(connKey)}</p>
          {contentError ? <InlineError message={t(errorKey)} /> : null}
          {showBlock ? (
            <div className="spl-slow">
              <p className="spl-slow__text">{t('app.syncSlow')}</p>
              <div className="spl-row">
                <StageCta
                  size="sm"
                  icon="retry"
                  className="btn--primary"
                  testId="splash-retry"
                  busy={busy}
                  onClick={retry}
                >
                  {t('common.retry')}
                </StageCta>
                <button type="button" className="st-btn st-btn--ghost" data-testid="splash-logout" onClick={logout}>
                  <Icon name="logout" size={22} />
                  <span>{t('auth.logout')}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
