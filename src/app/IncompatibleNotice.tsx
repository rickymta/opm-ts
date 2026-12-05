import { useState, type ReactElement } from 'react';
import { t } from '../i18n';
import { useGame } from '../state/hooks';
import type { Compat } from '../state/compat';
import { Icon } from '../ui/art/Icon';
import { Button } from '../ui/components';
import { StageBackdrop } from '../ui/stage/StageBackdrop';
import { StageCta } from '../ui/stage';
import './app-error.css';

type Bad = Exclude<Compat, { status: 'ok' }>;

export interface IncompatibleNoticeProps {
  compat: Bad;
  /** Có sân khấu 1600 px (cửa sổ game) hay bố cục cũ. */
  stage: boolean;
  /** Đã đăng nhập: có nút "Đăng xuất". */
  authed: boolean;
}

/** Hành động chính: máy chủ mới hơn → tải lại trang; còn lại → thử đồng bộ lại (nạp lại nội dung + đồng bộ phiên). */
function useNoticeActions(compat: Bad, authed: boolean) {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  const reload = compat.status === 'serverNewer';
  const primary = (): void => {
    if (reload) {
      window.location.reload();
      return;
    }
    if (busy) return;
    setBusy(true);
    const run = (async (): Promise<void> => {
      await game.content.load();
      if (authed) await game.commands.sync();
    })();
    void run.catch(() => undefined).finally(() => setBusy(false));
  };
  return { busy, reload, primary, logout: (): void => game.auth.logout() };
}

function Details({ compat }: { compat: Bad }): ReactElement {
  const server = compat.serverVersion === null ? t('app.compat.versionUnknown') : String(compat.serverVersion);
  return (
    <>
      {compat.missing.length > 0 ? (
        <div>
          <p className="app-err__facts">{t('app.compat.missing')}:</p>
          <ul className="app-err__missing">
            {compat.missing.map((m) => <li key={m}><code className="st-chip st-chip--warn">{m}</code></li>)}
          </ul>
        </div>
      ) : null}
      <p className="app-err__facts">{t('app.compat.versions', { server, client: compat.clientVersion })}</p>
    </>
  );
}

/**
 * Thông báo toàn cửa sổ khi máy chủ lệch phiên bản với client (xem `state/compat.ts`). Không có màn game nào được dựng bên dưới.
 * Một hành động chính (Thử lại / Tải lại trang) + "Đăng xuất" khi đã đăng nhập.
 */
export function IncompatibleNotice({ compat, stage, authed }: IncompatibleNoticeProps): ReactElement {
  const { busy, reload, primary, logout } = useNoticeActions(compat, authed);
  const title = t(`app.compat.title.${compat.status}`);
  const label = reload ? t('app.compat.reload') : t('common.retry');

  if (!stage) {
    return (
      <main id="main-content" tabIndex={-1} className="app-err app-err--legacy">
        <div className="app-err__legacy-card" role="alert" data-testid="app-incompatible" data-status={compat.status}>
          <h1 className="app-err__legacy-title">{title}</h1>
          <p>{t(`app.compat.body.${compat.status}`)}</p>
          <Details compat={compat} />
          <p><strong>{t(`app.compat.todo.${compat.status}`)}</strong></p>
          <div className="app-err__legacy-actions">
            <Button variant="primary" icon="retry" busy={busy} data-testid="app-incompatible-action" onClick={primary}>{label}</Button>
            {authed ? <Button variant="ghost" icon="logout" data-testid="app-incompatible-logout" onClick={logout}>{t('auth.logout')}</Button> : null}
          </div>
        </div>
      </main>
    );
  }
  return (
    <div className="app-err app-err--scene">
      <StageBackdrop kind="sea" tone="dusk" />
      <section className="st-window app-err__window" role="alert" data-testid="app-incompatible" data-status={compat.status} aria-labelledby="app-incompatible-title">
        <h1 id="app-incompatible-title" className="st-plate st-window__title">{title}</h1>
        <div className="st-window__body app-err__body">
          <p className="app-err__lead"><Icon name="warning" size={26} />{t(`app.compat.body.${compat.status}`)}</p>
          <Details compat={compat} />
          <p className="app-err__lead"><Icon name="info" size={26} />{t(`app.compat.todo.${compat.status}`)}</p>
          <div className="app-err__actions">
            {authed ? <button type="button" className="st-btn st-btn--lg" data-testid="app-incompatible-logout" onClick={logout}><Icon name="logout" size={24} />{t('auth.logout')}</button> : null}
            <StageCta size="sm" icon="retry" busy={busy} testId="app-incompatible-action" onClick={primary}>{label}</StageCta>
          </div>
        </div>
      </section>
    </div>
  );
}
