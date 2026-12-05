/**
 * Tab SẢNH BANG trên màn đáp ứng (dọc / nhỏ): một cột các thẻ — cờ bang, "Hôm nay", góp quỹ, thưởng chờ nhận, bảng tin.
 * CÙNG controller với `HallScene` (`useHallTabController`), cùng testid; vùng chạm ≥ 44px, không cuộn ngang (360px).
 * Chữ người chơi viết (tên, khẩu hiệu, bảng tin) chỉ là node văn bản.
 */
import { useId } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { Button, Icon, LinkButton, Meter, Panel, t } from '../../_shared/platform';
import { Notice } from '../../_shared/ui';
import { formatNumber } from '../../_shared/format';
import { resourceName } from '../../_shared/text';
import { GuildEmblem } from '../GuildEmblem';
import { NoticeDialog, SettingsDialog } from './HallDialogs';
import { useHallTabController } from './useHallTabController';
import type { HallTabController } from './useHallTabController';
import './HallScreen.css';

function Banner({ c }: { c: HallTabController }): ReactElement {
  const { hall } = c;
  return (
    <Panel className="gh-r-banner" testId="guild-banner" title={undefined}>
      <div className="gh-r-banner__top" data-levelup={c.levelUp ?? undefined}>
        <GuildEmblem emblemId={hall.emblemId} size={96} />
        <div className="gh-r-banner__id">
          <h2 className="gh-r-name" data-testid="guild-name">{hall.name}</h2>
          <div className="gh-r-chips">
            <span className="gh-r-chip gh-r-chip--amber" data-testid="guild-level" data-level={hall.level}><Icon name="star" size={16} />{t('guild.dir.level', { level: hall.level })}</span>
            <span className={`gh-r-chip ${hall.open ? 'gh-r-chip--ok' : ''}`} data-testid="guild-open-state" data-open={hall.open}>
              <Icon name={hall.open ? 'unlock' : 'lock'} size={16} />
              {hall.open ? t('guild.open.on') : t('guild.open.off')}
            </span>
            <span className="gh-r-chip" data-testid="guild-member-count" data-count={hall.memberCount}><Icon name="user" size={16} />{t('guild.dir.members', { n: hall.memberCount, max: hall.capacity })}</span>
          </div>
        </div>
      </div>
      {c.levelUpText ? <Notice tone="ok" role="status" testId="guild-levelup">{c.levelUpText}</Notice> : null}
      <div data-testid="guild-xp-meter" data-xp={hall.xp} data-next={hall.nextLevelXp ?? undefined}>
        <Meter value={hall.nextLevelXp === null ? 1 : hall.xp - hall.levelXp} max={hall.nextLevelXp === null ? 1 : hall.nextLevelXp - hall.levelXp} label={c.xpText} showValue={false} tone="amber" />
      </div>
      <p className={`gh-r-motto${hall.motto ? '' : ' is-empty'}`} data-testid="guild-motto">{hall.motto || t('guild.motto.empty')}</p>
      {c.canManage ? (
        <Button variant="secondary" icon="settings" onClick={c.openSettings} data-testid="guild-settings-open">{t('guild.settings.open')}</Button>
      ) : null}
    </Panel>
  );
}

function Today({ c }: { c: HallTabController }): ReactElement {
  return (
    <Panel title={t('guild.today.title')} testId="guild-today">
      <div className="gh-r-wallet" data-testid="guild-wallet" data-wallet={c.wallet}>
        <span className="gh-r-wallet__label">{t('guild.today.wallet')}</span>
        <span className="gh-r-wallet__num"><Icon name="guild" size={24} />{c.walletText}</span>
      </div>
      <ul className="gh-r-facts">
        <li data-testid="guild-today-raids" data-left={c.raidsLeft}><Icon name="boss" size={18} />{c.raidsText}</li>
        <li data-testid="guild-today-quests" data-count={c.claimableQuests}><Icon name="quest" size={18} />{c.questsText}</li>
        <li data-testid="guild-today-guild"><Icon name="guild" size={18} />{c.guildTodayText}</li>
        <li data-testid="guild-reset-countdown"><Icon name="hourglass" size={18} />{c.resetLine}</li>
      </ul>
      <div className="gh-r-actions">
        <LinkButton to={c.questsRoute} icon="quest" block data-testid="guild-go-quests">{t('guild.today.goQuests')}</LinkButton>
        <LinkButton to={c.bossRoute} icon="boss" block variant={c.bossPrimary ? 'primary' : 'secondary'} data-testid="guild-go-boss">{t('guild.today.goBoss')}</LinkButton>
      </div>
    </Panel>
  );
}

function Donate({ c }: { c: HallTabController }): ReactElement {
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (c.donatedToday) return;
    const list = c.tiers;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % list.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + list.length) % list.length;
    if (next < 0) return;
    e.preventDefault();
    const target = list[next]!;
    c.setTier(target.tier);
    document.querySelector<HTMLButtonElement>(`[data-testid="guild-donate-${target.tier}"]`)?.focus();
  };
  return (
    <Panel title={t('guild.donate.title')} testId="guild-donate" className="gh-r-donate">
      <p className="gh-r-balance" data-testid="guild-donate-balance" data-materials={c.materials}><Icon name="materials" size={18} />{c.materialsText}</p>
      <div className="gh-r-tiers" role="radiogroup" aria-label={t('guild.donate.tiers')}>
        {c.tiers.map((tier, index) => (
          <button
            key={tier.tier}
            type="button"
            role="radio"
            className="gh-r-tier"
            aria-checked={tier.selected}
            aria-disabled={c.donatedToday || undefined}
            tabIndex={tier.selected ? 0 : -1}
            data-state={tier.done ? 'done' : tier.short > 0 ? 'short' : 'ok'}
            data-testid={`guild-donate-${tier.tier}`}
            onClick={() => {
              if (!c.donatedToday) c.setTier(tier.tier);
            }}
            onKeyDown={(e) => onKey(e, index)}
          >
            <span className="gh-r-tier__head">
              <strong>{tier.name}</strong>
              <span className="gh-r-tier__cost"><Icon name="materials" size={16} />{tier.costText}</span>
              {tier.selected ? <Icon name="check" size={20} /> : null}
            </span>
            <span className="gh-r-tier__gain">{tier.gainText}</span>
            {tier.short > 0 && !c.donatedToday ? (
              <span className="gh-r-chip gh-r-chip--warn" data-testid={`guild-donate-short-${tier.tier}`}><Icon name="warning" size={16} />{tier.shortText}</span>
            ) : null}
          </button>
        ))}
      </div>
      {c.donatedToday && c.doneText ? (
        <Notice tone="ok" role="status" testId="guild-donate-done">{c.doneText}</Notice>
      ) : c.shortText ? (
        <p className="gh-r-reason" data-testid="guild-donate-reason">{c.shortText}</p>
      ) : null}
      <Button variant={c.bossPrimary ? 'secondary' : 'primary'} icon="gift" block disabled={!c.canDonate} busy={c.donating} onClick={() => void c.donate()} data-testid="guild-donate-submit">
        {t('guild.donate.submit')}
      </Button>
      {c.donateError ? <p className="gh-r-error" role="alert" data-testid="guild-action-error">{c.donateError}</p> : null}
    </Panel>
  );
}

function Claimables({ c }: { c: HallTabController }): ReactElement {
  return (
    <Panel title={t('guild.claim.title')} testId="guild-claimables">
      <ul className="gh-r-claims">
        {c.claimables.map((item) => (
          <li key={item.id} className="gh-r-claim" data-testid={`guild-claimable-${item.id}`}>
            <p className="gh-r-claim__title">{item.title}</p>
            <p className="gh-r-claim__rewards">
              {item.contribution > 0 ? <span className="gh-r-chip gh-r-chip--amber"><Icon name="guild" size={16} />{t('guild.quests.ok', { ch: formatNumber(item.contribution) })}</span> : null}
              {item.materials > 0 ? <span className="gh-r-chip"><Icon name="materials" size={16} />{`+${formatNumber(item.materials)} ${resourceName('materials')}`}</span> : null}
              {item.tokens > 0 ? <span className="gh-r-chip"><Icon name="tokens" size={16} />{`+${formatNumber(item.tokens)} ${resourceName('tokens')}`}</span> : null}
            </p>
            <p className="gh-r-claim__expires">{item.expiresText}</p>
            <Button
              variant="secondary"
              block
              busy={c.claimingId === item.id}
              disabled={c.claimingId !== null && c.claimingId !== item.id}
              onClick={() => void c.claim(item.id)}
              data-testid={`guild-claimable-claim-${item.id}`}
            >
              {t('guild.claim.button')}
            </Button>
          </li>
        ))}
      </ul>
      {c.claimError ? <p className="gh-r-error" role="alert" data-testid="guild-action-error">{c.claimError}</p> : null}
    </Panel>
  );
}

function Notices({ c }: { c: HallTabController }): ReactElement {
  const id = useId();
  return (
    <Panel title={t('guild.notice.title')} testId="guild-notice-board">
      <p className={`gh-r-notice${c.noticeText ? '' : ' is-empty'}`} id={id} data-testid="guild-notice">{c.noticeText || t('guild.notice.empty')}</p>
      {c.noticeEditedText ? <p className="gh-r-meta" data-testid="guild-notice-edited">{c.noticeEditedText}</p> : null}
      {c.canManage ? <Button variant="secondary" icon="book" onClick={c.openNotice} data-testid="guild-notice-edit">{t('guild.notice.edit')}</Button> : null}
    </Panel>
  );
}

export function HallScreen(): ReactElement {
  const c = useHallTabController();
  return (
    <div className="gh-rpage">
      <Banner c={c} />
      <Today c={c} />
      <Donate c={c} />
      {c.claimables.length > 0 ? <Claimables c={c} /> : null}
      <Notices c={c} />
      <NoticeDialog c={c} layout="page" />
      <SettingsDialog c={c} layout="page" />
    </div>
  );
}
