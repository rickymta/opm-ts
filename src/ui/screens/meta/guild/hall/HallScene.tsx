/**
 * Tab SẢNH BANG trên "cửa sổ game" (`guild-panel-hall`, thân tab phủ cả sân khấu; toạ độ theo đặc tả 6.4):
 * cờ phướn bang (trái trên) · bảng tin gỗ (trái dưới) · góp quỹ (giữa) · thưởng chờ nhận (giữa dưới) · "Hôm nay" (phải).
 * Logic dùng chung với màn đáp ứng qua `useHallTabController`; ở đây chỉ VẼ. Chữ do người chơi viết (tên, khẩu hiệu, bảng tin)
 * chỉ là node văn bản — không bao giờ HTML. Chỉ `position: absolute`, đơn vị px thiết kế.
 */
import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { StageCta, useScrollFade } from '../../../../stage';
import { formatNumber } from '../../_shared/format';
import { Icon, formatRoute, t } from '../../_shared/platform';
import { resourceName } from '../../_shared/text';
import { GuildEmblem } from '../GuildEmblem';
import { ClaimChestArt, TierArt } from './HallArt';
import { NoticeDialog, SettingsDialog } from './HallDialogs';
import { useHallTabController } from './useHallTabController';
import type { HallTabController } from './useHallTabController';
import './HallScene.css';

function Banner({ c }: { c: HallTabController }): ReactElement {
  const { hall } = c;
  const long = [...hall.name].length > 11;
  return (
    <section className="gh-banner" data-testid="guild-banner" data-levelup={c.levelUp ?? undefined} aria-label={hall.name}>
      <span className="gh-banner__rod" aria-hidden="true" />
      <div className="gh-cloth st-paper">
        <div className="gh-banner__top">
          <GuildEmblem emblemId={hall.emblemId} size={140} />
          <div className="gh-banner__id">
            <h2 className={`gh-name${long ? ' gh-name--long' : ''}`} data-testid="guild-name">{hall.name}</h2>
            <div className="gh-chips">
              <span className="st-chip st-chip--brass" data-testid="guild-level" data-level={hall.level}>
                <Icon name="star" size={18} />
                {t('guild.dir.level', { level: hall.level })}
              </span>
              <span className={`st-chip ${hall.open ? 'st-chip--ok' : 'st-chip--lock'}`} data-testid="guild-open-state" data-open={hall.open}>
                <Icon name={hall.open ? 'unlock' : 'lock'} size={18} />
                {hall.open ? t('guild.open.on') : t('guild.open.off')}
              </span>
              <span className="st-chip" data-testid="guild-member-count" data-count={hall.memberCount}>
                <Icon name="user" size={18} />
                {t('guild.dir.members', { n: hall.memberCount, max: hall.capacity })}
              </span>
            </div>
          </div>
        </div>
        <div className="gh-xp" data-testid="guild-xp-meter" data-xp={hall.xp} data-next={hall.nextLevelXp ?? undefined}>
          <p className="gh-xp__label">{c.xpText}</p>
          <div
            className="st-meter"
            style={{ '--value': c.xpFraction } as React.CSSProperties}
            role="meter"
            aria-label={c.xpText}
            aria-valuemin={hall.levelXp}
            aria-valuemax={hall.nextLevelXp ?? hall.xp}
            aria-valuenow={hall.xp}
          />
        </div>
        <p className={`gh-motto${hall.motto ? '' : ' is-empty'}`} data-testid="guild-motto">{hall.motto || t('guild.motto.empty')}</p>
        {c.canManage ? (
          <button type="button" className="st-btn st-btn--sm gh-settings" onClick={c.openSettings} data-testid="guild-settings-open">
            <Icon name="settings" size={18} />
            {t('guild.settings.open')}
          </button>
        ) : null}
      </div>
      {c.levelUpText ? (
        <p className="st-ribbon st-ribbon--ok gh-levelup" role="status" data-testid="guild-levelup">{c.levelUpText}</p>
      ) : null}
    </section>
  );
}

function NoticeBoard({ c }: { c: HallTabController }): ReactElement {
  const titleId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const overflow = useScrollFade(scrollRef, c.noticeText);
  return (
    <section className="gh-board" aria-labelledby={titleId} data-testid="guild-notice-board">
      <i className="gh-nail gh-nail--tl" aria-hidden="true" /><i className="gh-nail gh-nail--tr" aria-hidden="true" />
      <i className="gh-nail gh-nail--bl" aria-hidden="true" /><i className="gh-nail gh-nail--br" aria-hidden="true" />
      <div className="gh-note st-paper st-paper--note">
        <header className="gh-note__head">
          <h2 className="st-h2" id={titleId}>{t('guild.notice.title')}</h2>
          {c.canManage ? (
            <button type="button" className="st-btn st-btn--sm" onClick={c.openNotice} data-testid="guild-notice-edit">
              <Icon name="book" size={18} />
              {t('guild.notice.edit')}
            </button>
          ) : null}
        </header>
        <div
          className="gh-note__scroll st-scroll st-scroll--fade"
          ref={scrollRef}
          tabIndex={overflow ? 0 : undefined}
          role={overflow ? 'region' : undefined}
          aria-label={overflow ? t('guild.notice.title') : undefined}
        >
          <p className={`gh-note__text${c.noticeText ? '' : ' is-empty'}`} data-testid="guild-notice">{c.noticeText || t('guild.notice.empty')}</p>
        </div>
        {c.noticeEditedText ? <p className="gh-note__meta" data-testid="guild-notice-edited">{c.noticeEditedText}</p> : null}
      </div>
    </section>
  );
}

function DonatePanel({ c }: { c: HallTabController }): ReactElement {
  const titleId = useId();
  const reasonId = useId();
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
    <section className="gh-donate st-frame st-frame--dark st-frame--sm" aria-labelledby={titleId} data-testid="guild-donate" data-done={c.donatedToday || undefined}>
      <header className="gh-donate__head">
        <h2 className="st-h2" id={titleId}>{t('guild.donate.title')}</h2>
        <span className="st-chip st-chip--brass" data-testid="guild-donate-balance" data-materials={c.materials}>
          <Icon name="materials" size={18} />
          {c.materialsText}
        </span>
      </header>
      <div className="gh-tiers" role="radiogroup" aria-label={t('guild.donate.tiers')}>
        {c.tiers.map((tier, index) => (
          <button
            key={tier.tier}
            type="button"
            role="radio"
            className="gh-tier"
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
            <TierArt tier={tier.tier} size={44} />
            <span className="gh-tier__main">
              <span className="gh-tier__name">{tier.name}</span>
              <span className="gh-tier__cost"><Icon name="materials" size={18} />{tier.costText}</span>
            </span>
            <span className="gh-tier__side">
              <span className="gh-tier__gain">{tier.gainText}</span>
              {tier.short > 0 && !c.donatedToday ? (
                <span className="st-chip st-chip--warn" data-testid={`guild-donate-short-${tier.tier}`}>
                  <Icon name="warning" size={18} />
                  {tier.shortText}
                </span>
              ) : null}
            </span>
            {tier.selected ? <Icon name="check" size={22} className="gh-tier__check" /> : null}
          </button>
        ))}
      </div>
      {c.donatedToday && c.doneText ? (
        <p className="gh-donate__done st-paper st-paper--note" role="status" data-testid="guild-donate-done">{c.doneText}</p>
      ) : (
        <p className="visually-hidden" id={reasonId} data-testid="guild-donate-reason">{c.shortText ?? ''}</p>
      )}
      <StageCta
        size="sm"
        icon="gift"
        className={c.bossPrimary ? 'gh-donate__cta' : 'btn--primary gh-donate__cta'}
        disabled={!c.canDonate}
        busy={c.donating}
        onClick={() => void c.donate()}
        aria-describedby={c.shortText ? reasonId : undefined}
        testId="guild-donate-submit"
      >
        {t('guild.donate.submit')}
      </StageCta>
      {c.donateError ? <p className="gh-error" role="alert" data-testid="guild-action-error">{c.donateError}</p> : null}
    </section>
  );
}

function Claimables({ c }: { c: HallTabController }): ReactElement {
  const titleId = useId();
  const scrollRef = useRef<HTMLUListElement>(null);
  useScrollFade(scrollRef, c.claimables.length);
  return (
    <section className="gh-claims st-frame st-frame--dark st-frame--sm" aria-labelledby={titleId} data-testid="guild-claimables">
      <h2 className="st-h2" id={titleId}>{t('guild.claim.title')}</h2>
      <ul className="gh-claims__list st-scroll st-scroll--fade" ref={scrollRef}>
        {c.claimables.map((item) => (
          <li key={item.id} className="gh-claim" data-testid={`guild-claimable-${item.id}`}>
            <ClaimChestArt size={44} />
            <p className="gh-claim__title">{item.title}</p>
            <button
              type="button"
              className="st-btn st-btn--sm gh-claim__btn"
              aria-disabled={c.claimingId !== null || undefined}
              aria-busy={c.claimingId === item.id || undefined}
              onClick={() => {
                if (c.claimingId === null) void c.claim(item.id);
              }}
              data-testid={`guild-claimable-claim-${item.id}`}
            >
              {t('guild.claim.button')}
            </button>
            <p className="gh-claim__rewards">
              {item.contribution > 0 ? <span className="st-chip st-chip--brass"><Icon name="guild" size={18} />{t('guild.quests.ok', { ch: formatNumber(item.contribution) })}</span> : null}
              {item.materials > 0 ? <span className="st-chip"><Icon name="materials" size={18} />{`+${formatNumber(item.materials)} ${resourceName('materials')}`}</span> : null}
              {item.tokens > 0 ? <span className="st-chip st-chip--info"><Icon name="tokens" size={18} />{`+${formatNumber(item.tokens)} ${resourceName('tokens')}`}</span> : null}
              <span className="gh-claim__expires">{item.expiresText}</span>
            </p>
          </li>
        ))}
      </ul>
      {c.claimError ? <p className="gh-error" role="alert" data-testid="guild-action-error">{c.claimError}</p> : null}
    </section>
  );
}

function TodayPanel({ c }: { c: HallTabController }): ReactElement {
  const titleId = useId();
  return (
    <aside className="gh-today st-frame st-frame--paper" aria-labelledby={titleId} data-testid="guild-today">
      <header className="gh-today__head"><h2 className="st-h2" id={titleId}>{t('guild.today.title')}</h2></header>
      <div className="gh-today__body">
        <div className="gh-wallet" data-testid="guild-wallet" data-wallet={c.wallet}>
          <span className="gh-wallet__label">{t('guild.today.wallet')}</span>
          <span className="gh-wallet__num st-num-xl"><Icon name="guild" size={34} />{c.walletText}</span>
        </div>
        <ul className="gh-facts">
          <li data-testid="guild-today-raids" data-left={c.raidsLeft}><Icon name="boss" size={22} />{c.raidsText}</li>
          <li data-testid="guild-today-quests" data-count={c.claimableQuests}><Icon name="quest" size={22} />{c.questsText}</li>
          <li data-testid="guild-today-guild"><Icon name="guild" size={22} />{c.guildTodayText}</li>
          <li data-testid="guild-reset-countdown"><Icon name="hourglass" size={22} />{c.resetLine}</li>
        </ul>
      </div>
      <footer className="gh-today__foot">
        <a className="st-btn st-btn--block" href={formatRoute(c.questsRoute)} data-testid="guild-go-quests">
          <Icon name="quest" size={22} />
          {t('guild.today.goQuests')}
        </a>
        {c.bossPrimary ? (
          <StageCta size="sm" icon="boss" className="btn--primary" to={c.bossRoute} testId="guild-go-boss">{t('guild.today.goBoss')}</StageCta>
        ) : (
          <a className="st-btn st-btn--block" href={formatRoute(c.bossRoute)} data-testid="guild-go-boss">
            <Icon name="boss" size={22} />
            {t('guild.today.goBoss')}
          </a>
        )}
      </footer>
    </aside>
  );
}

export function HallScene(): ReactElement {
  const c = useHallTabController();
  return (
    <>
      <Banner c={c} />
      <NoticeBoard c={c} />
      <DonatePanel c={c} />
      {c.claimables.length > 0 ? <Claimables c={c} /> : null}
      <TodayPanel c={c} />
      <NoticeDialog c={c} layout="stage" />
      <SettingsDialog c={c} layout="stage" />
    </>
  );
}
