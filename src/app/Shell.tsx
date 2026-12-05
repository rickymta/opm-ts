import { useState, type ReactElement, type ReactNode } from 'react';
import { ShellSubtitleContext } from './shellSubtitle';
import { t, hasKey } from '../i18n';
import { useConnection, useGame, usePrefs, useProfileView } from '../state/hooks';
import { Icon, type IconName } from '../ui/art/Icon';
import { IconButton, LinkButton, ResourceChip } from '../ui/components';
import { formatRoute, navigate, useRoute } from './router';
import type { Route } from './route';
import { ConnectionBanner } from './ConnectionBanner';
import { useResourceChips } from './useResourceChips';
import { GameMark } from '../ui/art/Backdrop';
import './Shell.css';

const GAME_TITLE_KEY = 'game.title';

interface NavItem {
  id: 'hub' | 'campaign' | 'roster' | 'contracts' | 'arena';
  route: Route;
}

const NAV: readonly NavItem[] = [
  { id: 'hub', route: { name: 'hub' } },
  { id: 'campaign', route: { name: 'campaign' } },
  { id: 'roster', route: { name: 'roster' } },
  { id: 'contracts', route: { name: 'contracts' } },
  { id: 'arena', route: { name: 'arena' } },
];

type NavId = NavItem['id'] | 'settings';

function activeNav(route: Route): NavId | null {
  switch (route.name) {
    case 'hub': return 'hub';
    case 'campaign': return 'campaign';
    case 'roster':
    case 'hero': return 'roster';
    case 'formation': return route.mode === 'arena' ? 'arena' : 'campaign';
    case 'contracts': return 'contracts';
    case 'arena': return 'arena';
    case 'settings': return 'settings';
    default: return null;
  }
}

const CONN_ICON: Record<string, IconName> = { connected: 'signal', connecting: 'hourglass', reconnecting: 'hourglass', disconnected: 'signalOff' };

function ConnStatus(): ReactElement {
  const { state } = useConnection();
  const key = state === 'idle' ? 'connecting' : state;
  return (
    <span className={`conn conn--${key}`} data-testid="conn-status" data-state={key} role="status">
      <Icon name={CONN_ICON[key]} size={24} />
      <span className="conn__text">{t(`conn.${key}`)}</span>
    </span>
  );
}

export interface ShellProps {
  variant: 'full' | 'focus';
  children: ReactNode;
}

export function Shell({ variant, children }: ShellProps): ReactElement {
  const game = useGame();
  const prefs = usePrefs();
  const profile = useProfileView();
  const resources = useResourceChips();
  const route = useRoute();
  const muted = prefs.settings.muted;
  const full = variant === 'full';
  const current = activeNav(route);
  const title = hasKey(GAME_TITLE_KEY) ? t(GAME_TITLE_KEY) : t('app.title');
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const showBack = !full && (route.name === 'result' || route.name === 'ending');

  return (
    <ShellSubtitleContext.Provider value={{ subtitle, setSubtitle }}>
    <div className={`shell shell--${variant}`}>
      <a className="shell__skip" href="#main-content" onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>
        {t('a11y.skip')}
      </a>
      <header className="topbar" data-testid="topbar">
        <a className="topbar__brand" href={formatRoute({ name: 'hub' })} aria-label={title}>
          <GameMark size={28} />
          <span className="topbar__name">{title}</span>
        </a>
        {full ? (
          <nav className="nav" aria-label={t('nav.main')}>
            {NAV.map((item) => (
              <a
                key={item.id}
                className="nav__item"
                href={formatRoute(item.route)}
                data-testid={`nav-${item.id}`}
                aria-current={current === item.id ? 'page' : undefined}
              >
                <span className="nav__icon">
                  <Icon name={item.id} size={24} />
                  {item.id === 'hub' && profile.activeBattleId ? <i className="nav__dot" aria-hidden="true" /> : null}
                </span>
                <span className="nav__label nav__label--full">{t(`nav.${item.id}`)}</span>
                <span className="nav__label nav__label--short">{t(`nav.short.${item.id}`)}</span>
                {item.id === 'arena' && !profile.derived.arenaUnlocked ? (
                  <span className="nav__lock" aria-hidden="true"><Icon name="lock" size={12} /></span>
                ) : null}
                {item.id === 'hub' && profile.activeBattleId ? <span className="visually-hidden">{t('nav.battleActive')}</span> : null}
              </a>
            ))}
          </nav>
        ) : null}
        {subtitle ? <span className="topbar__subtitle" data-testid="topbar-subtitle" title={subtitle}>{subtitle}</span> : null}
        <div className="topbar__spacer" />
        {full ? (
          <div className="topbar__res">
            <ResourceChip kind="materials" value={resources.materials} testId="res-materials" />
            <ResourceChip kind="tokens" value={resources.tokens} testId="res-tokens" />
          </div>
        ) : null}
        {showBack ? <LinkButton to={{ name: 'hub' }} size="sm" variant="ghost" icon="back">{t('common.backToHub')}</LinkButton> : null}
        <IconButton
          icon={muted ? 'mute' : 'sound'}
          size={20}
          label={t('a11y.mute')}
          pressed={muted}
          data-testid="mute-toggle"
          onClick={() => game.prefs.set({ muted: !muted })}
        />
        {full ? (
          <IconButton
            icon="settings"
            size={20}
            label={t('nav.settings')}
            data-testid="nav-settings"
            aria-current={current === 'settings' ? 'page' : undefined}
            onClick={() => navigate({ name: 'settings' })}
          />
        ) : null}
        <ConnStatus />
      </header>
      <ConnectionBanner />
      <main id="main-content" className="shell__main" tabIndex={-1}>
        <div className="shell__inner">{children}</div>
      </main>
    </div>
    </ShellSubtitleContext.Provider>
  );
}
