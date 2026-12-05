import { useId, useRef } from 'react';
import type { ReactElement } from 'react';
import type { UnitRole } from '../../../../contracts/battle';
import type { HeroDef } from '../../../../contracts/content';
import { formatNumber } from '../_shared/format';
import { Button, EmptyState, Icon, Portrait, RoleBadge, formatRoute, t, useContentIndex } from '../_shared/platform';
import { roleName, unitName } from '../_shared/text';
import { IconTag, cx } from '../_shared/ui';
import { DEFAULT_FILTER, isFilterActive } from './logic';
import type { RosterFilter, RowFilter } from './logic';
import { useRosterCardView, useRosterListScroll } from './useRosterController';
import type { RosterModel } from './useRosterController';
import { unlockSourceText } from './unlockText';
import './roster.css';

export { FILTER_KEY, useRosterModel } from './useRosterController';
export type { RosterModel } from './useRosterController';

export interface RosterListProps {
  model: RosterModel;
  /** Thuỷ thủ đang xem chi tiết (đánh dấu `aria-current="page"`). */
  currentHeroId?: string;
  /** Nút "Xoá bộ lọc" ở trạng thái trống là nút chính duy nhất (chỉ khi màn không có nút chính khác). */
  emptyClearPrimary?: boolean;
}

export function RosterList({ model, currentHeroId, emptyClearPrimary = true }: RosterListProps): ReactElement {
  const content = useContentIndex();
  const cardView = useRosterCardView();
  const { filter, setFilter, roles, owned, missing, shown } = model;
  const searchId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const patch = (change: Partial<RosterFilter>): void => setFilter((prev) => ({ ...prev, ...change }));
  const clear = (): void => setFilter({ ...DEFAULT_FILTER });
  const filterOn = isFilterActive(filter);

  const onListScroll = useRosterListScroll(scrollRef, currentHeroId);

  const ownedCard = (hero: HeroDef): ReactElement => {
    const { level, canLevel, nextCost, inCampaign, inArena, isNew, pulse } = cardView(hero);
    const current = hero.id === currentHeroId;
    return (
      <li key={hero.id}>
        <a
          className={cx('mt-roster__card', current && 'is-current', pulse && 'mt-pulse')}
          href={formatRoute({ name: 'hero', heroId: hero.id })}
          data-testid={`hero-card-${hero.id}`}
          data-owned="true"
          aria-current={current ? 'page' : undefined}
        >
          <Portrait defId={hero.id} size="sm" />
          <span className="mt-roster__body">
            <span className="mt-roster__name">{unitName(content, hero.id)}</span>
            <span className="mt-roster__title">{t(hero.titleKey)}</span>
            <span className="mt-roster__tags">
              <RoleBadge role={hero.role} />
              <span className="mt-roster__level num">{t('common.level', { level })}</span>
              {isNew ? (
                <IconTag icon="star" tone="amber">
                  {t('common.new')}
                </IconTag>
              ) : null}
              {inCampaign ? (
                <IconTag icon="flag" tone="signal">
                  {t('roster.card.inCampaign')}
                </IconTag>
              ) : null}
              {inArena ? (
                <IconTag icon="target" tone="signal">
                  {t('roster.card.inArena')}
                </IconTag>
              ) : null}
              {canLevel ? (
                <IconTag icon="plus" tone="ok">
                  {t('roster.card.canLevel')}
                </IconTag>
              ) : null}
            </span>
            {canLevel && nextCost !== null ? (
              <span className="mt-roster__cost num">
                <Icon name="materials" size={14} />
                {t('roster.card.levelCost', { cost: formatNumber(nextCost) })}
              </span>
            ) : null}
          </span>
          <Icon name="chevronRight" size={18} className="mt-roster__go" />
        </a>
      </li>
    );
  };

  const missingCard = (hero: HeroDef): ReactElement => {
    const current = hero.id === currentHeroId;
    return (
      <li key={hero.id}>
        <a
          className={cx('mt-roster__card', 'mt-roster__card--locked', current && 'is-current')}
          href={formatRoute({ name: 'hero', heroId: hero.id })}
          data-testid={`hero-card-${hero.id}`}
          data-owned="false"
          aria-current={current ? 'page' : undefined}
        >
          <Portrait defId={hero.id} size="sm" dimmed />
          <span className="mt-roster__body">
            <span className="mt-roster__name">{unitName(content, hero.id)}</span>
            <span className="mt-roster__tags">
              <IconTag icon="lock">{t('roster.card.missing')}</IconTag>
            </span>
            <span className="mt-roster__source">{unlockSourceText(content, hero)}</span>
          </span>
          <Icon name="chevronRight" size={18} className="mt-roster__go" />
        </a>
      </li>
    );
  };

  return (
    <div className="mt-roster__list-wrap" aria-label={t('roster.list.label')} role="group">
      <section className="mt-roster__filters" aria-label={t('roster.filter.title')}>
        <div className="mt-roster__searchbox">
          <label htmlFor={searchId} className="mt-roster__searchlabel">
            {t('roster.filter.searchLabel')}
          </label>
          <input
            id={searchId}
            type="search"
            className="mt-roster__search"
            data-testid="roster-search"
            value={filter.query}
            placeholder={t('roster.filter.searchPlaceholder')}
            autoComplete="off"
            onChange={(e) => patch({ query: e.target.value })}
          />
        </div>
        <div className="mt-roster__chips mt-roster__chips--scroll" role="group" aria-label={t('roster.filter.roleGroup')}>
          <button
            type="button"
            className="mt-roster__chip"
            aria-pressed={filter.role === null}
            data-testid="roster-filter-role-all"
            onClick={() => patch({ role: null })}
          >
            {filter.role === null ? <Icon name="check" size={14} /> : null}
            {t('roster.filter.all')}
          </button>
          {roles.map((role: UnitRole) => (
            <button
              key={role}
              type="button"
              className="mt-roster__chip"
              aria-pressed={filter.role === role}
              data-testid={`roster-filter-role-${role}`}
              onClick={() => patch({ role: filter.role === role ? null : role })}
            >
              {filter.role === role ? <Icon name="check" size={14} /> : <Icon name={role} size={16} />}
              {roleName(role)}
            </button>
          ))}
        </div>
        <div className="mt-roster__chips" role="group" aria-label={t('roster.filter.rowGroup')}>
          {(['front', 'back'] as const).map((row) => (
            <button
              key={row}
              type="button"
              className="mt-roster__chip"
              aria-pressed={filter.row === row}
              data-testid={`roster-filter-row-${row}`}
              onClick={() => patch({ row: (filter.row === row ? 'any' : row) as RowFilter })}
            >
              {filter.row === row ? <Icon name="check" size={14} /> : <Icon name={row === 'front' ? 'shield' : 'target'} size={16} />}
              {row === 'front' ? t('roster.filter.rowFront') : t('roster.filter.rowBack')}
            </button>
          ))}
          <button
            type="button"
            className="mt-roster__chip"
            aria-pressed={filter.upgradable}
            data-testid="roster-filter-upgradable"
            onClick={() => patch({ upgradable: !filter.upgradable })}
          >
            {filter.upgradable ? <Icon name="check" size={14} /> : <Icon name="plus" size={16} />}
            {t('roster.filter.upgradable')}
          </button>
          {filterOn ? (
            <Button variant="ghost" size="sm" icon="close" data-testid="roster-filter-clear" onClick={clear}>
              {t('roster.filter.clear')}
            </Button>
          ) : null}
        </div>
        <p className="mt-roster__count" role="status">
          {t('roster.filter.count', { n: shown })}
        </p>
      </section>

      <div
        className="mt-roster__scroll"
        ref={scrollRef}
        onScroll={onListScroll}
      >
        {shown === 0 ? (
          <div data-testid="roster-empty">
            <EmptyState
              icon="info"
              title={t('roster.filter.emptyTitle')}
              action={
                <Button variant={emptyClearPrimary ? 'primary' : 'secondary'} icon="close" onClick={clear}>
                  {t('roster.filter.clear')}
                </Button>
              }
            >
              {t('roster.filter.emptyHint')}
            </EmptyState>
          </div>
        ) : null}

        {owned.length > 0 ? (
          <section className="mt-roster__group" aria-labelledby="roster-owned">
            <h2 id="roster-owned" className="mt-roster__heading">
              {t('roster.group.owned', { n: owned.length })}
            </h2>
            <ul className="mt-roster__list">{owned.map(ownedCard)}</ul>
          </section>
        ) : null}

        {missing.length > 0 ? (
          <section className="mt-roster__group" aria-labelledby="roster-missing">
            <h2 id="roster-missing" className="mt-roster__heading">
              {t('roster.group.missing', { n: missing.length })}
            </h2>
            <ul className="mt-roster__list">{missing.map(missingCard)}</ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
