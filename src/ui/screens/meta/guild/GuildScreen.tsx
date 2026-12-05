/**
 * Màn BANG HỘI đáp ứng (dọc / không khớp `STAGE_QUERY`). CÙNG controller `useGuildController` với `GuildScene`; một cột:
 * khoá → đang tải → lỗi → thư mục → sảnh (tab là `nav` cuộn ngang TRONG khối tab, không cuộn ngang trang). Tab dùng cùng bộ testid với cảnh
 * (`guild-tabs`, `guild-tab-<tab>`, `guild-panel-<tab>`); chi tiết mở bằng `BottomSheet` là việc của người làm từng tab.
 */
import { useId } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import type { GuildTab } from '../../../../contracts/guild';
import { Button, Icon, t } from '../_shared/platform';
import { IconTag, ScreenFrame } from '../_shared/ui';
import { GuildDirectoryScreenPanel } from './directory/GuildDirectoryPanel';
import { GuildLocked } from './GuildLocked';
import { GUILD_TAB_PANELS } from './panels';
import { useGuildController } from './useGuildController';
import './GuildScreen.css';

function RTabs({ tabs, value, onSelect, base }: {
  tabs: { id: GuildTab; label: string; dot: boolean }[];
  value: GuildTab;
  onSelect: (id: GuildTab) => void;
  base: string;
}): ReactElement {
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, id: GuildTab): void => {
    const at = tabs.findIndex((tab) => tab.id === id);
    let next = -1;
    if (e.key === 'ArrowRight') next = (at + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (at - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = tabs[next]!;
    onSelect(target.id);
    document.getElementById(`${base}-tab-${target.id}`)?.focus();
  };
  return (
    <div className="gd-rtabs" role="tablist" aria-label={t('guild.tabs.label')} data-testid="guild-tabs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={`${base}-tab-${tab.id}`}
          type="button"
          role="tab"
          className="gd-rtab"
          aria-selected={tab.id === value}
          aria-controls={`${base}-panel-${tab.id}`}
          tabIndex={tab.id === value ? 0 : -1}
          data-testid={`guild-tab-${tab.id}`}
          onKeyDown={(e) => onKey(e, tab.id)}
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
          {tab.dot ? <span className="gd-rtab__dot" aria-hidden="true">!</span> : null}
        </button>
      ))}
    </div>
  );
}

export function GuildScreen(): ReactElement {
  const c = useGuildController();
  const base = useId();
  const panelBase = `guild${base.replace(/:/g, '')}`;
  const subtitle = c.walletText ? (
    <IconTag icon="guild" tone="amber" testId="guild-wallet-chip">{c.walletText}</IconTag>
  ) : undefined;
  const Panel = GUILD_TAB_PANELS[c.tab].Screen;
  return (
    <ScreenFrame name="guild" title={t('guild.title')} subtitle={subtitle} back={{ to: { name: 'hub' }, label: t('common.backToHub') }}>
      {c.mode === 'locked' ? <GuildLocked layout="page" lock={c.lock} /> : null}
      {c.mode === 'loading' ? (
        <p className="gd-rstate" role="status" data-testid="guild-loading"><Icon name="hourglass" size={22} />{t('guild.loading')}</p>
      ) : null}
      {c.mode === 'error' ? (
        <div className="gd-rstate" role="alert" data-testid="guild-error">
          <p><Icon name="warning" size={22} />{t('guild.frame.error')}</p>
          <p>{t('guild.frame.errorHint')}</p>
          <Button variant="primary" icon="retry" busy={c.retrying} onClick={() => void c.retry()} data-testid="guild-retry">{t('common.retry')}</Button>
        </div>
      ) : null}
      {c.mode === 'directory' ? <GuildDirectoryScreenPanel /> : null}
      {c.mode === 'hall' ? (
        <div data-testid="guild-hall" className="gd-rhall">
          <nav className="gd-rtabs-wrap" aria-label={t('guild.tabs.label')}>
            <RTabs tabs={c.tabs} value={c.tab} onSelect={c.selectTab} base={panelBase} />
          </nav>
          <div id={`${panelBase}-panel-${c.tab}`} role="tabpanel" aria-labelledby={`${panelBase}-tab-${c.tab}`} data-testid={`guild-panel-${c.tab}`}>
            <Panel />
          </div>
        </div>
      ) : null}
    </ScreenFrame>
  );
}
