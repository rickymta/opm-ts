/**
 * Cảnh Thuỷ thủ đoàn trên "cửa sổ game" (sân khấu 1600 × 900–1000, viewport ngang), bố cục kiểu hồ sơ nhân vật:
 * cột thông tin chữ viền bên trái, thuỷ thủ đứng lớn ở giữa, nút tab + nút tròn bên phải, dải thuỷ thủ dọc đáy.
 * MỘT cảnh phục vụ cả `#/roster` (hiện thuỷ thủ đầu tiên đã có, KHÔNG đổi route) lẫn `#/roster/<id>`.
 * Logic dùng chung với màn cũ qua `useRosterController`; ở đây chỉ VẼ. Chỉ `position: absolute`, đơn vị px thiết kế.
 */
import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import type { UnitRole } from '../../../../contracts/battle';
import type { HeroDef } from '../../../../contracts/content';
import { SceneFrame, StageBadge, StageCta, StageFigure, StageLockPlate, StagePopover, StageRoleBadge, StageRoundButton, useScrollFade } from '../../../stage';
import { formatNumber, formatSigned } from '../_shared/format';
import { Icon, audio, formatRoute, t, useContentIndex, useProfileView, useRoute } from '../_shared/platform';
import type { IconName } from '../_shared/platform';
import { rangeText, resourceName, roleName, rowName, skillKindName, slotPositionText, stageCode, statName, unitName } from '../_shared/text';
import { cx } from '../_shared/ui';
import { DEFAULT_FILTER, isFilterActive, skillMeta } from './logic';
import type { RosterFilter, RowFilter } from './logic';
import { unlockSourceText } from './unlockText';
import {
  pagerHeroes,
  statValue,
  useHeroController,
  useRosterCardView,
  useRosterListScroll,
  useRosterModel,
} from './useRosterController';
import type { HeroController, RosterModel } from './useRosterController';
import './RosterScene.css';

type TabId = 'upgrade' | 'profile';

export function RosterScene(): ReactElement {
  const route = useRoute();
  const content = useContentIndex();
  const { profile } = useProfileView();
  const heroId = route.name === 'hero' ? route.heroId : null;
  const routeHero: HeroDef | undefined = heroId !== null ? content.heroes[heroId] : undefined;
  // Lựa chọn "so sánh với" giữ ở đây để còn nguyên khi chuyển sang nhân vật khác.
  const [compareId, setCompareId] = useState('');
  if (heroId !== null && !routeHero) return <HeroMissingScene />;
  // `#/roster` không có id: hiện thuỷ thủ đầu tiên đã có (không đổi route).
  const shown: HeroDef | undefined =
    routeHero ?? content.catalog.heroes.find((h) => profile.roster[h.id] !== undefined) ?? content.catalog.heroes[0];
  return (
    <SceneBody
      hero={shown}
      routeHeroId={routeHero?.id}
      compareId={shown && compareId !== shown.id ? compareId : ''}
      onCompareChange={setCompareId}
    />
  );
}

/** `#/roster/<id>` với id không có trong nội dung. */
function HeroMissingScene(): ReactElement {
  return (
    <SceneFrame
      name="hero"
      title={t('roster.hero.notFound')}
      backdrop="cabin"
      back={{ to: { name: 'roster' }, label: t('roster.hero.back') }}
    >
      <div className="rs-missing st-paper st-paper--note" data-testid="hero-missing">
        <Icon name="warning" size={48} />
        <h2 className="rs-missing__title">{t('roster.hero.notFound')}</h2>
        <p>{t('roster.hero.notFoundHint')}</p>
        <StageCta to={{ name: 'roster' }} icon="back" className="btn--primary rs-missing__cta">
          {t('roster.hero.missingBack')}
        </StageCta>
      </div>
    </SceneFrame>
  );
}

function SceneBody({
  hero,
  routeHeroId,
  compareId,
  onCompareChange,
}: {
  hero: HeroDef | undefined;
  routeHeroId: string | undefined;
  compareId: string;
  onCompareChange: (id: string) => void;
}): ReactElement {
  const model = useRosterModel();
  const { profile, derived } = useProfileView();
  const isHero = routeHeroId !== undefined;
  const [tab, setTab] = useState<TabId>('upgrade');

  const tutorial = profile.tutorial;

  return (
    <SceneFrame
      name={isHero ? 'hero' : 'roster'}
      title={t('nav.roster')}
      backdrop="cabin"
      subtitle={
        <span className="st-chip st-chip--brass">
          <Icon name="roster" size={18} />
          {t('roster.subtitle', { owned: model.ownedTotal, total: model.total })}
        </span>
      }
      back={isHero ? { to: { name: 'roster' }, label: t('roster.hero.back') } : undefined}
    >
      <div className="rs-root">
        {hero ? (
          <HeroZones
            key={hero.id}
            hero={hero}
            compareId={compareId}
            onCompareChange={onCompareChange}
            tab={tab}
            onTab={setTab}
            focusName={isHero}
          />
        ) : null}

        {!isHero && tutorial === 'levelUp' ? (
          <p className="rs-tutorial st-paper st-paper--note" role="status">
            <Icon name="star" size={26} />
            <span>{t('roster.tutorial.levelUp')}</span>
          </p>
        ) : null}
        {!isHero && tutorial === 'recruit' ? (
          <div className="rs-tutorial st-paper st-paper--note" role="status">
            <Icon name="star" size={26} />
            <span>{t('roster.tutorial.recruit')}</span>
            {derived.nextStageId ? (
              <StageCta
                to={{ name: 'formation', mode: 'stage', contentId: derived.nextStageId }}
                icon="play"
                size="sm"
                className="rs-tutorial__cta"
              >
                {t('roster.tutorial.recruitAction')}
              </StageCta>
            ) : null}
          </div>
        ) : null}

        <CrewStrip model={model} shownId={hero?.id} routeHeroId={routeHeroId} />
      </div>
    </SceneFrame>
  );
}

/* ───────────────────────── Dải thuỷ thủ (đáy) ───────────────────────── */

function CrewStrip({
  model,
  shownId,
  routeHeroId,
}: {
  model: RosterModel;
  shownId: string | undefined;
  routeHeroId: string | undefined;
}): ReactElement {
  const content = useContentIndex();
  const cardView = useRosterCardView();
  const { filter, setFilter, roles, owned, missing, shown } = model;
  const searchId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const onStripScroll = useRosterListScroll(scrollRef, shownId, 'x');
  const patch = (change: Partial<RosterFilter>): void => setFilter((prev) => ({ ...prev, ...change }));
  const clear = (): void => setFilter({ ...DEFAULT_FILTER });
  const filterOn = isFilterActive(filter);
  const { prevHero, nextHero } = shownId ? pagerHeroes(content.catalog.heroes, shownId) : {};

  const onStripKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    const cards = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a.rs-card'));
    if (cards.length === 0) return;
    const at = cards.indexOf(document.activeElement as HTMLElement);
    let next = at;
    if (e.key === 'ArrowLeft') next = Math.max(0, at - 1);
    else if (e.key === 'ArrowRight') next = Math.min(cards.length - 1, at + 1);
    else if (e.key === 'Home') next = 0;
    else next = cards.length - 1;
    if (at < 0) next = e.key === 'ArrowLeft' || e.key === 'End' ? cards.length - 1 : 0;
    e.preventDefault();
    cards[next]?.focus();
    cards[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const card = (hero: HeroDef, isOwned: boolean): ReactElement => {
    const view = cardView(hero);
    const routeCurrent = hero.id === routeHeroId;
    const selected = hero.id === shownId;
    return (
      <li key={hero.id}>
        <a
          className={cx('rs-card', selected && 'is-current', !isOwned && 'rs-card--locked', isOwned && view.pulse && 'mt-pulse')}
          href={formatRoute({ name: 'hero', heroId: hero.id })}
          data-testid={`hero-card-${hero.id}`}
          data-owned={isOwned ? 'true' : 'false'}
          data-current={selected ? 'true' : undefined}
          aria-current={routeCurrent ? 'page' : selected ? 'true' : undefined}
          onClick={() => audio.play('tap')}
          title={isOwned ? t(hero.titleKey) : unlockSourceText(content, hero)}
        >
          <StageFigure
            defId={hero.id}
            w={88}
            side={isOwned ? 'ally' : 'neutral'}
            tall
            role={hero.role}
            level={isOwned ? view.level : undefined}
            dimmed={!isOwned}
            name={unitName(content, hero.id)}
            tags={isOwned ? tagsFor(isOwned, view).map((tg) => <Tag key={tg.text} icon={tg.icon} tone={tg.tone} text={tg.text} />) : null}
          >
            {!isOwned ? (
              <span className="rs-card__lock">
                <Icon name="lock" size={18} />
                <span className="visually-hidden">{t('roster.card.missing')}</span>
              </span>
            ) : null}
          </StageFigure>
          {!isOwned ? <span className="visually-hidden">{unlockSourceText(content, hero)}</span> : null}
        </a>
      </li>
    );
  };

  return (
    <section className="rs-strip" role="group" aria-label={t('roster.stage.stripLabel')}>
      <div className="rs-strip__filter">
        <StagePopover
          title={t('roster.filter.title')}
          placement="top"
          width={430}
          className="rs-filter-pop"
          trigger={(p) => (
            <button
              type="button"
              className="rs-filterbtn"
              data-testid="roster-filter-toggle"
              aria-label={t('roster.filter.title')}
              {...p}
              onClick={() => {
                audio.play('tap');
                p.onClick();
              }}
            >
              <Icon name="menu" size={34} />
              <span className="rs-filterbtn__cap st-outline">{t('roster.stage.filter')}</span>
              {filterOn ? <StageBadge className="rs-filterbtn__badge">{shown}</StageBadge> : null}
            </button>
          )}
        >
          <div className="rs-search">
            <label htmlFor={searchId} className="visually-hidden">
              {t('roster.filter.searchLabel')}
            </label>
            <Icon name="search" size={22} className="rs-search__icon" />
            <input
              id={searchId}
              type="search"
              className="st-input rs-search__input"
              data-testid="roster-search"
              value={filter.query}
              placeholder={t('roster.filter.searchPlaceholder')}
              autoComplete="off"
              autoFocus
              onChange={(e) => patch({ query: e.target.value })}
            />
            <p className="rs-count" role="status">
              {t('roster.filter.count', { n: shown })}
            </p>
          </div>
          <div className="rs-chips" role="group" aria-label={t('roster.filter.roleGroup')}>
            <button
              type="button"
              className="st-chip st-chip--toggle"
              aria-pressed={filter.role === null}
              data-testid="roster-filter-role-all"
              onClick={() => patch({ role: null })}
            >
              {filter.role === null ? <Icon name="check" size={18} /> : null}
              {t('roster.filter.all')}
            </button>
            {roles.map((role: UnitRole) => (
              <button
                key={role}
                type="button"
                className="st-chip st-chip--toggle"
                aria-pressed={filter.role === role}
                data-testid={`roster-filter-role-${role}`}
                onClick={() => patch({ role: filter.role === role ? null : role })}
              >
                {filter.role === role ? <Icon name="check" size={18} /> : <Icon name={role} size={18} />}
                {roleName(role)}
              </button>
            ))}
          </div>
          <div className="rs-chips" role="group" aria-label={t('roster.filter.rowGroup')}>
            {(['front', 'back'] as const).map((row) => (
              <button
                key={row}
                type="button"
                className="st-chip st-chip--toggle"
                aria-pressed={filter.row === row}
                data-testid={`roster-filter-row-${row}`}
                onClick={() => patch({ row: (filter.row === row ? 'any' : row) as RowFilter })}
              >
                {filter.row === row ? <Icon name="check" size={18} /> : <Icon name={row === 'front' ? 'shield' : 'target'} size={18} />}
                {row === 'front' ? t('roster.filter.rowFront') : t('roster.filter.rowBack')}
              </button>
            ))}
            <button
              type="button"
              className="st-chip st-chip--toggle"
              aria-pressed={filter.upgradable}
              data-testid="roster-filter-upgradable"
              onClick={() => patch({ upgradable: !filter.upgradable })}
            >
              {filter.upgradable ? <Icon name="check" size={18} /> : <Icon name="plus" size={18} />}
              {t('roster.filter.upgradable')}
            </button>
            {filterOn ? (
              <button type="button" className="st-chip st-chip--toggle st-chip--warn" data-testid="roster-filter-clear" onClick={clear}>
                <Icon name="close" size={18} />
                {t('roster.filter.clear')}
              </button>
            ) : null}
          </div>
          {shown === 0 ? (
            <div className="rs-empty" data-testid="roster-empty">
              <Icon name="info" size={36} />
              <p className="rs-empty__title">{t('roster.filter.emptyTitle')}</p>
              <p className="rs-empty__hint">{t('roster.filter.emptyHint')}</p>
              <button type="button" className="st-btn" onClick={clear}>
                <Icon name="close" size={22} />
                {t('roster.filter.clear')}
              </button>
            </div>
          ) : null}
        </StagePopover>
      </div>

      {prevHero ? (
        <StageRoundButton
          to={{ name: 'hero', heroId: prevHero.id }}
          icon="chevronLeft"
          size="sm"
          className="rs-strip__arrow"
          testId="hero-prev"
          label={t('roster.pager.prev', { name: unitName(content, prevHero.id) })}
        />
      ) : null}

      <div className="rs-strip__scroll st-scroll" ref={scrollRef} onScroll={onStripScroll} onKeyDown={onStripKey}>
        {shown === 0 ? (
          <p className="rs-strip__none st-outline">{t('roster.filter.emptyTitle')}</p>
        ) : (
          <ul className="rs-strip__list">
            {owned.map((h) => card(h, true))}
            {missing.map((h) => card(h, false))}
          </ul>
        )}
      </div>

      {nextHero ? (
        <StageRoundButton
          to={{ name: 'hero', heroId: nextHero.id }}
          icon="chevronRight"
          size="sm"
          className="rs-strip__arrow"
          testId="hero-next"
          label={t('roster.pager.next', { name: unitName(content, nextHero.id) })}
        />
      ) : null}
    </section>
  );
}

function tagsFor(isOwned: boolean, view: ReturnType<ReturnType<typeof useRosterCardView>>): { icon: IconName; tone: 'ok' | 'info' | 'brass'; text: string }[] {
  if (!isOwned) return [];
  const all: { icon: IconName; tone: 'ok' | 'info' | 'brass'; text: string }[] = [];
  if (view.canLevel) all.push({ icon: 'plus', tone: 'ok', text: t('roster.card.canLevel') });
  if (view.isNew) all.push({ icon: 'star', tone: 'brass', text: t('common.new') });
  if (view.inCampaign) all.push({ icon: 'flag', tone: 'info', text: t('roster.card.inCampaign') });
  if (view.inArena) all.push({ icon: 'target', tone: 'info', text: t('roster.card.inArena') });
  return all.slice(0, 3);
}

function Tag({ icon, tone, text }: { icon: IconName; tone: 'ok' | 'info' | 'brass'; text: string }): ReactElement {
  return (
    <span className={cx('rs-tag', `rs-tag--${tone}`)} title={text}>
      <Icon name={icon} size={16} />
      <span className="visually-hidden">{text}</span>
    </span>
  );
}

/* ───────────────────────── Thuỷ thủ đang chọn ───────────────────────── */

function HeroZones({
  hero,
  compareId,
  onCompareChange,
  tab,
  onTab,
  focusName,
}: {
  focusName: boolean;
  hero: HeroDef;
  compareId: string;
  onCompareChange: (id: string) => void;
  tab: TabId;
  onTab: (tab: TabId) => void;
}): ReactElement {
  const hc = useHeroController(hero, compareId, focusName);
  return (
    <>
      <InfoColumn hero={hero} hc={hc} />
      <Figure hero={hero} hc={hc} />
      <RightColumn hero={hero} hc={hc} tab={tab} onTab={onTab} onCompareChange={onCompareChange} />
    </>
  );
}

function SkillIcon(kind: string): IconName {
  return kind === 'passive' ? 'shield' : kind === 'basic' ? 'attack' : 'energy';
}

function InfoColumn({ hero, hc }: { hero: HeroDef; hc: HeroController }): ReactElement {
  const { owned, level, maxLevel, rows, rowIcon } = hc;
  return (
    <div className="rs-info">
      <div className="rs-power">
        <span className="rs-power__banner">
          <span className="rs-power__lv num" data-testid="hero-level">
            {owned ? levelParts(t('roster.hero.level', { level, maxLevel })) : t('roster.hero.levelNone')}
          </span>
        </span>
      </div>

      <div className="rs-row">
        <span className="rs-label">{t('roster.stage.roleLabel')}</span>
        <span className="rs-value st-outline">
          <StageRoleBadge role={hero.role} />
          {roleName(hero.role)}
        </span>
      </div>
      <div className="rs-row">
        <span className="rs-label">{t('roster.stage.rowLabel')}</span>
        <span className="rs-value st-outline">
          <Icon name={rowIcon} size={26} />
          {rowName(hero.recommendedRow)}
        </span>
      </div>
      <div className="rs-row rs-row--title">
        <span className="rs-label">{t('roster.stage.titleLabel')}</span>
        <span className="rs-value rs-value--title st-outline">{t(hero.titleKey)}</span>
      </div>

      <div className="rs-sec">
        <span className="rs-label">{t('roster.skills.title')}</span>
        <ul className="rs-meds">
          {hero.skills.map((skill) => {
            const meta = skillMeta(skill);
            return (
              <li key={skill.id} className="rs-skillitem" data-testid={`hero-skill-${skill.id}`}>
                <StagePopover
                  title={t(skill.nameKey)}
                  placement="bottom"
                  width={380}
                  className="rs-skill-pop"
                  trigger={(p) => (
                    <button
                      type="button"
                      className={cx('rs-med', `rs-med--${skill.kind}`)}
                      aria-label={`${t(skill.nameKey)} — ${skillKindName(skill.kind)}`}
                      {...p}
                      onClick={() => {
                        audio.play('tap');
                        p.onClick();
                      }}
                    >
                      <Icon name={SkillIcon(skill.kind)} size={34} />
                    </button>
                  )}
                >
                  <span className="st-chip st-chip--info rs-skill__kind">
                    <Icon name={SkillIcon(skill.kind)} size={18} />
                    {skillKindName(skill.kind)}
                  </span>
                  <p className="rs-skill__desc">{t(skill.descKey)}</p>
                  <ul className="rs-skill__facts">
                    {meta.energy ? (
                      <li>
                        <Icon name="energy" size={20} />
                        <span className="num">
                          {meta.energy.kind === 'cost'
                            ? t('roster.skill.cost', { cost: meta.energy.amount })
                            : t('roster.skill.gain', { amount: meta.energy.amount })}
                        </span>
                      </li>
                    ) : null}
                    {meta.cooldown !== null ? (
                      <li>
                        <Icon name="hourglass" size={20} />
                        <span className="num">
                          {meta.cooldown > 0 ? t('roster.skill.cooldown', { n: meta.cooldown }) : t('roster.skill.noCooldown')}
                        </span>
                      </li>
                    ) : null}
                    {meta.shape !== null ? (
                      <li>
                        <Icon name={meta.shape as IconName} size={20} />
                        {meta.pierce ? <Icon name="pierce" size={20} /> : null}
                        <span>{rangeText(skill.targeting)}</span>
                      </li>
                    ) : null}
                  </ul>
                </StagePopover>
                <span className="rs-skillitem__name st-outline" aria-hidden="true">
                  {t(skill.nameKey)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rs-sec">
        <span className="rs-label">{t('roster.stats.stat')}</span>
        <ul className="rs-meds rs-meds--stats">
          {rows.map((row) => (
            <li key={row.stat} className="rs-statitem">
              <span className="rs-med rs-med--stat">
                <Icon name={row.stat} size={26} />
              </span>
              <span className="rs-statitem__v num st-outline">{statValue(row.value)}</span>
              <span className="visually-hidden">{statName(row.stat)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** "Cấp 9 / 12" → "Cấp 9" lớn + "/ 12" nhỏ (giữ nguyên chữ i18n). */
function levelParts(text: string): ReactElement | string {
  const at = text.indexOf(' / ');
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <small className="rs-power__max">{text.slice(at)}</small>
    </>
  );
}

function firstSentence(text: string): string {
  const m = text.match(/^.*?[.!?…](?=\s|$)/);
  return (m ? m[0] : text).trim();
}

function Figure({ hero, hc }: { hero: HeroDef; hc: HeroController }): ReactElement {
  const { content, owned, level, maxLevel, nameId, nameRef } = hc;
  const name = unitName(content, hero.id);
  return (
    <section className="rs-figure" aria-labelledby={nameId}>
      <StageFigure defId={hero.id} w={300} side="ally" frame="frame" tall dimmed={!owned} className="rs-figure__card">
        <p className="rs-bubble" aria-hidden="true">
          <span className="rs-bubble__text">{firstSentence(t(hero.loreKey))}</span>
        </p>
        {!owned ? <StageLockPlate className="rs-figure__lock">{t('roster.card.missing')}</StageLockPlate> : null}
      </StageFigure>
      <div className="rs-band">
        <span className="rs-band__role" data-role={hero.role}>
          <Icon name={hero.role} size={22} />
          {roleName(hero.role)}
        </span>
        <div className="rs-band__main">
          <h2 id={nameId} className="rs-band__name st-outline" tabIndex={-1} ref={nameRef}>
            {name}
          </h2>
          <span className="rs-pips" role="img" aria-label={owned ? t('roster.hero.level', { level, maxLevel }) : t('roster.hero.levelNone')}>
            {Array.from({ length: maxLevel }, (_, i) => (
              <i key={i} className={cx('rs-pip', owned && i < level && 'is-on')} />
            ))}
          </span>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Cột phải: tab, bảng, nút tròn ───────────────────────── */

const TABS: readonly { id: TabId; icon: IconName }[] = [
  { id: 'upgrade', icon: 'plus' },
  { id: 'profile', icon: 'book' },
];

function RightColumn({
  hero,
  hc,
  tab,
  onTab,
  onCompareChange,
}: {
  hero: HeroDef;
  hc: HeroController;
  tab: TabId;
  onTab: (tab: TabId) => void;
  onCompareChange: (id: string) => void;
}): ReactElement {
  const { owned, derived } = hc;
  const uid = useId();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const tabLabel = (id: TabId): string => (id === 'upgrade' ? t('roster.hero.levelPanel') : t('roster.stage.tabProfile'));
  const tabDom = (id: TabId): string => `${uid}-tab-${id}`;
  const panelDom = `${uid}-panel`;

  const onTabKey = (e: KeyboardEvent<HTMLElement>): void => {
    const idx = TABS.findIndex((x) => x.id === tab);
    let next = idx;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    const target = TABS[next];
    if (!target) return;
    onTab(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <>
      <div className="rs-tabs" role="tablist" aria-orientation="vertical" aria-label={t('roster.stage.tabsLabel')} onKeyDown={onTabKey}>
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={tabDom(x.id)}
            ref={(el) => {
              tabRefs.current[x.id] = el;
            }}
            className={cx('rs-tabbtn', `rs-tabbtn--${x.id}`)}
            aria-selected={tab === x.id}
            aria-controls={panelDom}
            tabIndex={tab === x.id ? 0 : -1}
            data-testid={`hero-tab-${x.id}`}
            onClick={() => {
              audio.play('tap');
              onTab(x.id);
            }}
          >
            <Icon name={x.icon} size={40} />
            <span className="rs-tabbtn__label">{tabLabel(x.id)}</span>
          </button>
        ))}
      </div>

      <section className="rs-panel st-frame st-frame--paper" role="tabpanel" id={panelDom} aria-labelledby={tabDom(tab)}>
        {tab === 'upgrade' ? <UpgradePanel hero={hero} hc={hc} /> : <ProfilePanel hero={hero} hc={hc} />}
      </section>

      <div className="rs-actions">
        <StagePopover
          title={t('roster.compare.title')}
          placement="top"
          width={560}
          className="rs-compare-pop"
          testId="hero-compare"
          trigger={(p) => (
            <StageRoundButton
              size="lg"
              icon="compare"
              label={t('roster.compare.title')}
              caption={t('roster.stage.compare')}
              testId="hero-compare-toggle"
              aria-expanded={p['aria-expanded']}
              aria-controls={p['aria-controls']}
              onClick={p.onClick}
            />
          )}
        >
          <CompareBody hero={hero} hc={hc} onCompareChange={onCompareChange} />
        </StagePopover>
        {owned && derived.nextStageId ? (
          <StageRoundButton
            size="lg"
            icon="play"
            label={t('roster.footer.formation')}
            caption={t('roster.stage.lineup')}
            to={{ name: 'formation', mode: 'stage', contentId: derived.nextStageId }}
            testId="hero-lineup"
          />
        ) : null}
      </div>
    </>
  );
}

function StatsTable({ hc }: { hc: HeroController }): ReactElement {
  const { owned, rows, atMax, hasNext } = hc;
  return (
    <div className="rs-stats" data-testid="hero-stats">
      <table>
        <caption className="visually-hidden">{t('roster.stats.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('roster.stats.stat')}</th>
            <th scope="col">{owned ? t('roster.stats.current') : t('roster.stats.level1')}</th>
            {owned ? <th scope="col">{t('roster.stats.next')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.stat}>
              <th scope="row">
                <span className="rs-statname">
                  <Icon name={row.stat} size={22} />
                  {statName(row.stat)}
                </span>
              </th>
              <td className="num rs-statvalue">{statValue(row.value)}</td>
              {owned ? (
                <td className="num">
                  {atMax ? (
                    t('roster.stats.max')
                  ) : hasNext ? (
                    <>
                      {statValue(row.next)}
                      {row.delta !== null ? (
                        <span className={row.delta > 0 ? 'rs-delta' : 'rs-delta is-zero'}>
                          {t('roster.stats.delta', { delta: formatSigned(row.delta) })}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    t('roster.stats.none')
                  )}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UpgradePanel({ hero, hc }: { hero: HeroDef; hc: HeroController }): ReactElement {
  const {
    content, derived, pending, reasonId, error, done, owned, level, maxLevel, materials, info, view, atMax, reasonText,
    farmStage, repeatWin, sourceStatus, sourceStatusIcon, levelUp, unlockLink,
  } = hc;
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const scrollable = useScrollFade(bodyRef);
  const levelRatio = owned && maxLevel > 0 ? Math.min(1, level / maxLevel) : 0;
  const max = view.reason === 'maxLevel' || atMax;
  return (
    <>
      <div className="rs-panel__body st-scroll st-scroll--fade" ref={bodyRef} tabIndex={scrollable ? 0 : undefined}>
        {owned ? (
          <div className={cx('rs-levelblock', info?.ok && 'is-ready')}>
            <p className="rs-levelblock__num num">{t('roster.hero.level', { level, maxLevel })}</p>
            <span className="st-meter" style={{ ['--value' as string]: levelRatio }} role="img" aria-label={t('roster.stage.levelBar')} />
            <p className="rs-done" role="status">
              {done ? (
                <>
                  <Icon name="check" size={22} />
                  {t('roster.levelup.done', { level })}
                </>
              ) : null}
            </p>
          </div>
        ) : (
          <div className="rs-levelblock rs-levelblock--locked">
            <h3 className="st-h2 st-h2--rule rs-h">{t('roster.source.title')}</h3>
            <p className="rs-source">
              <Icon name="flag" size={22} />
              <span>{unlockSourceText(content, hero)}</span>
            </p>
            {sourceStatus ? (
              <p className="rs-sourcestatus" data-testid="hero-source-status">
                <Icon name={sourceStatusIcon} size={20} />
                <span>{sourceStatus}</span>
              </p>
            ) : null}
          </div>
        )}
        <h3 className="st-h2 st-h2--rule rs-h">{t('roster.stats.caption')}</h3>
        <StatsTable hc={hc} />
      </div>

      <div className="rs-foot">
        {owned ? (
          <>
            <p
              id={reasonId}
              className={cx('rs-reason', view.reason === 'maxLevel' && 'is-max')}
              data-testid="hero-levelup-reason"
              hidden={reasonText === null}
            >
              <Icon name={view.reason === 'maxLevel' ? 'check' : 'warning'} size={22} />
              <span>{reasonText}</span>
            </p>
            {view.reason === 'notEnoughMaterials' ? (
              <div className="rs-earn" data-testid="hero-earn-materials">
                <p className="rs-earn__label">{t('roster.earn.title')}</p>
                <div className="rs-earn__links">
                  {farmStage ? (
                    <a className="st-btn st-btn--sm" href={formatRoute({ name: 'campaign', stageId: farmStage.id })} onClick={() => audio.play('tap')}>
                      <Icon name="materials" size={20} />
                      {t('roster.earn.stage', { code: stageCode(content, farmStage), n: formatNumber(farmStage.replayReward.materials) })}
                    </a>
                  ) : (
                    <span className="rs-earn__none">{t('roster.earn.noStage')}</span>
                  )}
                  {derived.arenaUnlocked ? (
                    <a className="st-btn st-btn--sm" href={formatRoute({ name: 'arena' })} onClick={() => audio.play('tap')}>
                      <Icon name="arena" size={20} />
                      {t('roster.earn.arena', { n: formatNumber(repeatWin) })}
                    </a>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="rs-have num">{t('roster.levelup.have', { have: formatNumber(materials) })}</p>
            )}
            {error ? (
              <p className="rs-error" role="alert">
                <Icon name="warning" size={22} />
                <span>{error}</span>
              </p>
            ) : null}
            <StageCta
              className="btn--primary rs-cta"
              size="sm"
              icon="plus"
              testId="hero-levelup"
              disabled={!info?.ok}
              busy={pending}
              aria-describedby={reasonText ? reasonId : undefined}
              onClick={() => {
                void levelUp();
              }}
            >
              {max ? (
                t('roster.levelup.maxLabel')
              ) : (
                <>
                  {t('roster.levelup.button', { n: level + 1 })}
                  {view.cost !== null ? (
                    <span className="rs-cta__cost num">
                      <Icon name="materials" size={20} />
                      {formatNumber(view.cost)} {resourceName('materials')}
                    </span>
                  ) : null}
                </>
              )}
            </StageCta>
          </>
        ) : unlockLink ? (
          <StageCta to={unlockLink.to} icon="forward" size="sm" className="btn--primary rs-cta">
            {unlockLink.label}
          </StageCta>
        ) : null}
      </div>
    </>
  );
}

function ProfilePanel({ hero, hc }: { hero: HeroDef; hc: HeroController }): ReactElement {
  const { content, owned, slot, sourceStatus, sourceStatusIcon } = hc;
  const cardView = useRosterCardView();
  const view = cardView(hero);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const scrollable = useScrollFade(bodyRef);
  return (
    <div className="rs-panel__body st-scroll st-scroll--fade" ref={bodyRef} tabIndex={scrollable ? 0 : undefined}>
      <h3 className="st-h2 st-h2--rule rs-h">{t('roster.stage.lore')}</h3>
      <p className="rs-lore">{t(hero.loreKey)}</p>

      <h3 className="st-h2 st-h2--rule rs-h">{t('roster.stage.placement')}</h3>
      <div className="rs-marks">
        {owned && view.inCampaign ? (
          <span className="st-chip st-chip--info">
            <Icon name="flag" size={18} />
            {t('roster.card.inCampaign')}
          </span>
        ) : null}
        {owned && view.inArena ? (
          <span className="st-chip st-chip--info">
            <Icon name="target" size={18} />
            {t('roster.card.inArena')}
          </span>
        ) : null}
        {owned && !view.inCampaign && !view.inArena ? <span className="st-chip st-chip--lock">{t('roster.stage.noPosition')}</span> : null}
        {!owned ? (
          <span className="st-chip st-chip--lock">
            <Icon name="lock" size={18} />
            {t('roster.card.missing')}
          </span>
        ) : null}
      </div>
      {owned && slot !== null ? (
        <p className="rs-place__pos">
          <Icon name="flag" size={22} />
          <span>{t('roster.footer.position', { position: slotPositionText(slot) })}</span>
        </p>
      ) : null}

      <h3 className="st-h2 st-h2--rule rs-h">{t('roster.source.title')}</h3>
      <p className="rs-source">
        <Icon name="flag" size={22} />
        <span>{unlockSourceText(content, hero)}</span>
      </p>
      {sourceStatus ? (
        <p className="rs-sourcestatus">
          <Icon name={sourceStatusIcon} size={20} />
          <span>{sourceStatus}</span>
        </p>
      ) : null}
    </div>
  );
}

function CompareBody({
  hero,
  hc,
  onCompareChange,
}: {
  hero: HeroDef;
  hc: HeroController;
  onCompareChange: (id: string) => void;
}): ReactElement {
  const { content, profile, compareSelectId, heroList, compareHero, myCompareLevel, compareLevel, compareTable } = hc;
  return (
    <div className="rs-compare">
      <div className="rs-compare__pick">
        <label htmlFor={compareSelectId} className="rs-compare__label">
          {t('roster.compare.label')}
        </label>
        <select
          id={compareSelectId}
          className="st-select rs-select"
          data-testid="hero-compare-select"
          value={compareHero ? compareHero.id : ''}
          onChange={(e) => onCompareChange(e.target.value)}
        >
          <option value="">{t('roster.compare.none')}</option>
          {heroList
            .filter((h) => h.id !== hero.id)
            .map((h) => {
              const lv = profile.roster[h.id]?.level;
              return (
                <option key={h.id} value={h.id}>
                  {unitName(content, h.id)}
                  {' — '}
                  {lv !== undefined ? t('common.level', { level: lv }) : t('common.notOwned')}
                </option>
              );
            })}
        </select>
      </div>
      {compareHero ? (
        <>
          <div className="rs-stats rs-stats--compare" data-testid="hero-compare-table">
            <table>
              <caption>{t('roster.compare.caption', { a: unitName(content, hero.id), b: unitName(content, compareHero.id) })}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('roster.stats.stat')}</th>
                  <th scope="col">{t('roster.compare.col', { name: unitName(content, hero.id), level: myCompareLevel })}</th>
                  <th scope="col">{t('roster.compare.col', { name: unitName(content, compareHero.id), level: compareLevel })}</th>
                  <th scope="col">{t('roster.compare.diff')}</th>
                </tr>
              </thead>
              <tbody>
                {compareTable.map((row) => (
                  <tr key={row.stat}>
                    <th scope="row">
                      <span className="rs-statname">
                        <Icon name={row.stat} size={22} />
                        {statName(row.stat)}
                      </span>
                    </th>
                    <td className="num">{statValue(row.a)}</td>
                    <td className="num">{statValue(row.b)}</td>
                    <td className="num">
                      {row.delta === null || row.trend === null ? (
                        t('roster.stats.none')
                      ) : (
                        <span className={`rs-cmp rs-cmp--${row.trend}`}>
                          <Icon name={row.trend === 'more' ? 'chevronUp' : row.trend === 'less' ? 'chevronDown' : 'minus'} size={18} />
                          {formatSigned(row.delta)} {t(`roster.compare.${row.trend}`)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="rs-compare__note">{t('roster.compare.note')}</p>
          <a className="st-btn st-btn--sm" href={formatRoute({ name: 'hero', heroId: compareHero.id })} onClick={() => audio.play('tap')}>
            <Icon name="forward" size={20} />
            {t('roster.compare.open', { name: unitName(content, compareHero.id) })}
          </a>
        </>
      ) : (
        <p className="rs-compare__hint">{t('roster.compare.hint')}</p>
      )}
    </div>
  );
}
