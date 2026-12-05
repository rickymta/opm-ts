import type { ReactElement } from 'react';
import { t } from '../i18n';
import { Button, InlineError, Spinner } from '../ui/components';
import { GameMark } from '../ui/art/Backdrop';
import { useSplashController } from './useSplashController';
import './Splash.css';

export function Splash(): ReactElement {
  const { busy, contentError, showBlock, retry, logout, statusKey, connKey, errorKey } = useSplashController();

  return (
    <main className="splash" data-testid="splash">
      <div className="splash__col">
      <GameMark size={72} />
      <h1 className="splash__title">{t('app.title')}</h1>
      <div className="splash__status" role="status">
        {contentError ? null : (
          <>
            <Spinner size={16} />
            <span>{t(statusKey)}</span>
          </>
        )}
      </div>
      <p className="splash__conn dim">{t(connKey)}</p>
      {contentError ? <InlineError message={t(errorKey)} /> : null}
      {showBlock ? (
        <div className="splash__slow">
          <p className="dim">{t('app.syncSlow')}</p>
          <div className="splash__row">
            <Button variant="primary" icon="retry" busy={busy} onClick={retry} data-testid="splash-retry">
              {t('common.retry')}
            </Button>
            <Button variant="ghost" icon="logout" onClick={logout} data-testid="splash-logout">
              {t('auth.logout')}
            </Button>
          </div>
        </div>
      ) : null}
      </div>
    </main>
  );
}
