import { useState } from 'react';
import type { ReactElement } from 'react';
import type { HeroDef } from '../../../../contracts/content';
import { formatNumber, formatSigned } from '../_shared/format';
import {
  Button,
  EmptyState,
  Icon,
  InlineError,
  LinkButton,
  Panel,
  Portrait,
  RoleBadge,
  t,
  useContentIndex,
  useRoute,
} from '../_shared/platform';
import type { IconName } from '../_shared/platform';
import { rangeText, resourceName, skillKindName, slotPositionText, stageCode, statName, unitName } from '../_shared/text';
import { IconTag, ScreenFrame } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { skillMeta } from './logic';
import { RosterFrame } from './RosterFrame';
import { statValue, useHeroController } from './useRosterController';
import { unlockSourceText } from './unlockText';
import './roster.css';

export function HeroScreen(): ReactElement {
  const route = useRoute();
  const content = useContentIndex();
  const heroId = route.name === 'hero' ? route.heroId : null;
  const hero: HeroDef | undefined = heroId !== null ? content.heroes[heroId] : undefined;
  // Lựa chọn "so sánh với" giữ ở đây để còn nguyên khi chuyển sang nhân vật khác.
  const [compareId, setCompareId] = useState('');
  if (!hero) return <HeroMissing />;
  return (
    <RosterFrame
      name="hero"
      currentHeroId={hero.id}
      detail={
        <HeroDetail
          key={hero.id}
          hero={hero}
          compareId={compareId !== hero.id ? compareId : ''}
          onCompareChange={setCompareId}
        />
      }
    />
  );
}

function HeroMissing(): ReactElement {
  return (
    <ScreenFrame
      name="hero"
      title={t('roster.hero.notFound')}
      back={{ to: { name: 'roster' }, label: t('roster.hero.back') }}
    >
      <EmptyState
        icon="warning"
        title={t('roster.hero.notFound')}
        action={
          <LinkButton to={{ name: 'roster' }} variant="primary" icon="back">
            {t('roster.hero.missingBack')}
          </LinkButton>
        }
      >
        {t('roster.hero.notFoundHint')}
      </EmptyState>
    </ScreenFrame>
  );
}

function HeroDetail({
  hero,
  compareId,
  onCompareChange,
}: {
  hero: HeroDef;
  compareId: string;
  onCompareChange: (id: string) => void;
}): ReactElement {
  const bp = useBreakpoint();
  const hc = useHeroController(hero, compareId);
  const {
    content, profile, derived, pending, reasonId, nameId, compareSelectId, error, done, nameRef,
    owned, level, maxLevel, materials, info, view, atMax, rows, hasNext, slot, reasonText, farmStage, repeatWin,
    heroList, prevHero, nextHero, sourceStatus, sourceStatusIcon, compareHero, myCompareLevel, compareLevel,
    compareTable, levelUp, unlockLink, rowIcon, rowLabel,
  } = hc;

  const shapeIcon = (shape: string): IconName => shape as IconName;


  const wide = bp !== 'desktop';

  const statsPanel = (
    <Panel title={t('roster.stats.caption')}>
      <div className="mt-hero__tablewrap" data-testid="hero-stats">
        <table className="mt-hero__table">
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
                  <span className="mt-hero__statname">
                    <Icon name={row.stat} size={16} />
                    {statName(row.stat)}
                  </span>
                </th>
                <td className="num">{statValue(row.value)}</td>
                {owned ? (
                  <td className="num">
                    {atMax ? (
                      t('roster.stats.max')
                    ) : hasNext ? (
                      <>
                        {statValue(row.next)}
                        {row.delta !== null ? (
                          <span className={row.delta > 0 ? 'mt-hero__delta' : 'mt-hero__delta is-zero'}>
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
    </Panel>
  );

  return (
    <div className="mt-hero">
      <div className="mt-hero__bar">
        {wide ? (
          <LinkButton to={{ name: 'roster' }} variant="ghost" size="sm" icon="back" className="mt-hero__back">
            {t('roster.hero.back')}
          </LinkButton>
        ) : null}
        {prevHero && nextHero ? (
          <nav className="mt-hero__pager" aria-label={t('roster.pager.label')}>
            <LinkButton
              to={{ name: 'hero', heroId: prevHero.id }}
              variant="ghost"
              size="sm"
              icon="chevronLeft"
              data-testid="hero-prev"
              aria-label={t('roster.pager.prev', { name: unitName(content, prevHero.id) })}
            >
              {t('roster.pager.prevShort')}
            </LinkButton>
            <LinkButton
              to={{ name: 'hero', heroId: nextHero.id }}
              variant="ghost"
              size="sm"
              icon="chevronRight"
              data-testid="hero-next"
              aria-label={t('roster.pager.next', { name: unitName(content, nextHero.id) })}
            >
              {t('roster.pager.nextShort')}
            </LinkButton>
          </nav>
        ) : null}
      </div>

      <section className="mt-hero__profile" aria-labelledby={nameId}>
        <div className="mt-hero__portrait">
          <Portrait defId={hero.id} size={bp === 'mobile' ? 'lg' : 'xl'} dimmed={!owned} label={unitName(content, hero.id)} />
        </div>
        <div className="mt-hero__head">
          <h2 id={nameId} className="mt-hero__name" tabIndex={-1} ref={nameRef}>
            {unitName(content, hero.id)}
          </h2>
          <p className="mt-hero__title">{t(hero.titleKey)}</p>
        </div>
        <div className="mt-hero__tags">
          <RoleBadge role={hero.role} />
          <IconTag icon={rowIcon} tone="signal">
            {rowLabel}
          </IconTag>
          {owned ? (
            <IconTag icon="check" tone="ok">
              {t('common.owned')}
            </IconTag>
          ) : (
            <IconTag icon="lock">{t('roster.card.missing')}</IconTag>
          )}
        </div>
        <p className="mt-hero__lore">{t(hero.loreKey)}</p>
      </section>

      {owned ? (
        <Panel title={t('roster.hero.levelPanel')} tone={info?.ok ? 'amber' : 'default'}>
          <div className="mt-hero__upgrade">
            <p className="mt-hero__level num" data-testid="hero-level">
              {t('roster.hero.level', { level, maxLevel })}
            </p>
            <Button
              variant="primary"
              size="lg"
              icon="plus"
              className="mt-hero__levelbtn"
              data-testid="hero-levelup"
              disabled={!info?.ok}
              busy={pending}
              aria-describedby={reasonText ? reasonId : undefined}
              onClick={() => {
                void levelUp();
              }}
            >
              {view.reason === 'maxLevel' || atMax ? (
                t('roster.levelup.maxLabel')
              ) : (
                <>
                  {t('roster.levelup.button', { n: level + 1 })}
                  {view.cost !== null ? (
                    <span className="mt-hero__cost num">
                      <Icon name="materials" size={16} />
                      {formatNumber(view.cost)} {resourceName('materials')}
                    </span>
                  ) : null}
                </>
              )}
            </Button>
            <p
              id={reasonId}
              className={view.reason === 'maxLevel' ? 'mt-hero__reason is-max' : 'mt-hero__reason'}
              data-testid="hero-levelup-reason"
              hidden={reasonText === null}
            >
              <Icon name={view.reason === 'maxLevel' ? 'check' : 'warning'} size={16} />
              <span>{reasonText}</span>
            </p>
            {view.reason === 'notEnoughMaterials' ? (
              <div className="mt-hero__earn" data-testid="hero-earn-materials">
                <p className="mt-hero__earnlabel">{t('roster.earn.title')}</p>
                <div className="mt-hero__earnlinks">
                  {farmStage ? (
                    <LinkButton
                      to={{ name: 'campaign', stageId: farmStage.id }}
                      variant="secondary"
                      size="sm"
                      icon="materials"
                    >
                      {t('roster.earn.stage', {
                        code: stageCode(content, farmStage),
                        n: formatNumber(farmStage.replayReward.materials),
                      })}
                    </LinkButton>
                  ) : (
                    <span className="mt-hero__have">{t('roster.earn.noStage')}</span>
                  )}
                  {derived.arenaUnlocked ? (
                    <LinkButton to={{ name: 'arena' }} variant="secondary" size="sm" icon="arena">
                      {t('roster.earn.arena', { n: formatNumber(repeatWin) })}
                    </LinkButton>
                  ) : null}
                </div>
              </div>
            ) : null}
            {view.reason !== 'notEnoughMaterials' ? (
              <p className="mt-hero__have num">{t('roster.levelup.have', { have: formatNumber(materials) })}</p>
            ) : null}
            <p className="mt-hero__done" role="status">
              {done ? t('roster.levelup.done', { level }) : null}
            </p>
            {error ? <InlineError message={error} /> : null}
          </div>
        </Panel>
      ) : (
        <Panel title={t('roster.source.title')}>
          <div className="mt-hero__upgrade">
            <p className="mt-hero__level num" data-testid="hero-level">
              {t('roster.hero.levelNone')}
            </p>
            <p className="mt-hero__have mt-hero__source">
              <span>{unlockSourceText(content, hero)}</span>
            </p>
            {sourceStatus ? (
              <p className="mt-hero__sourcestatus" data-testid="hero-source-status">
                <Icon name={sourceStatusIcon} size={16} />
                <span>{sourceStatus}</span>
              </p>
            ) : null}
            {unlockLink ? (
              <LinkButton to={unlockLink.to} variant="primary" size="lg" icon="forward" className="mt-hero__levelbtn">
                {unlockLink.label}
              </LinkButton>
            ) : null}
          </div>
        </Panel>
      )}

      {statsPanel}

      <Panel title={t('roster.skills.title')}>
        <ul className="mt-hero__skills">
          {hero.skills.map((skill) => {
            const meta = skillMeta(skill);
            return (
              <li key={skill.id} className="mt-hero__skill" data-testid={`hero-skill-${skill.id}`}>
                <div className="mt-hero__skillhead">
                  <h3 className="mt-hero__skillname">{t(skill.nameKey)}</h3>
                  <IconTag icon={skill.kind === 'passive' ? 'shield' : skill.kind === 'basic' ? 'attack' : 'energy'} tone="signal">
                    {skillKindName(skill.kind)}
                  </IconTag>
                </div>
                <p className="mt-hero__skilldesc">{t(skill.descKey)}</p>
                <ul className="mt-hero__facts">
                  {meta.energy ? (
                    <li>
                      <Icon name="energy" size={16} />
                      <span className="num">
                        {meta.energy.kind === 'cost'
                          ? t('roster.skill.cost', { cost: meta.energy.amount })
                          : t('roster.skill.gain', { amount: meta.energy.amount })}
                      </span>
                    </li>
                  ) : null}
                  {meta.cooldown !== null ? (
                    <li>
                      <Icon name="hourglass" size={16} />
                      <span className="num">
                        {meta.cooldown > 0
                          ? t('roster.skill.cooldown', { n: meta.cooldown })
                          : t('roster.skill.noCooldown')}
                      </span>
                    </li>
                  ) : null}
                  {meta.shape !== null ? (
                    <li>
                      <Icon name={shapeIcon(meta.shape)} size={16} />
                      {meta.pierce ? <Icon name="pierce" size={16} /> : null}
                      <span>{rangeText(skill.targeting)}</span>
                    </li>
                  ) : null}
                </ul>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel title={t('roster.compare.title')} testId="hero-compare">
        <div className="mt-hero__comparepick">
          <label htmlFor={compareSelectId} className="mt-hero__comparelabel">
            {t('roster.compare.label')}
          </label>
          <select
            id={compareSelectId}
            className="mt-hero__select"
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
            <div className="mt-hero__tablewrap" data-testid="hero-compare-table">
              <table className="mt-hero__table">
                <caption>
                  {t('roster.compare.caption', {
                    a: unitName(content, hero.id),
                    b: unitName(content, compareHero.id),
                  })}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t('roster.stats.stat')}</th>
                    <th scope="col">
                      {t('roster.compare.col', { name: unitName(content, hero.id), level: myCompareLevel })}
                    </th>
                    <th scope="col">
                      {t('roster.compare.col', { name: unitName(content, compareHero.id), level: compareLevel })}
                    </th>
                    <th scope="col">{t('roster.compare.diff')}</th>
                  </tr>
                </thead>
                <tbody>
                  {compareTable.map((row) => (
                    <tr key={row.stat}>
                      <th scope="row">
                        <span className="mt-hero__statname">
                          <Icon name={row.stat} size={16} />
                          {statName(row.stat)}
                        </span>
                      </th>
                      <td className="num">{statValue(row.a)}</td>
                      <td className="num">{statValue(row.b)}</td>
                      <td className="num">
                        {row.delta === null || row.trend === null ? (
                          t('roster.stats.none')
                        ) : (
                          <span className={`mt-hero__cmp mt-hero__cmp--${row.trend}`}>
                            <Icon
                              name={row.trend === 'more' ? 'chevronUp' : row.trend === 'less' ? 'chevronDown' : 'minus'}
                              size={14}
                            />
                            {formatSigned(row.delta)} {t(`roster.compare.${row.trend}`)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-hero__comparenote">{t('roster.compare.note')}</p>
            <ul className="mt-hero__comparemeta">
              {[hero, compareHero].map((h) => (
                <li key={h.id}>
                  <strong>{unitName(content, h.id)}</strong>
                  <RoleBadge role={h.role} />
                  <IconTag icon={h.recommendedRow === 'front' ? 'shield' : 'target'} tone="signal">
                    {h.recommendedRow === 'front' ? t('roster.hero.rowFront') : t('roster.hero.rowBack')}
                  </IconTag>
                </li>
              ))}
            </ul>
            <LinkButton to={{ name: 'hero', heroId: compareHero.id }} variant="secondary" size="sm" icon="forward">
              {t('roster.compare.open', { name: unitName(content, compareHero.id) })}
            </LinkButton>
          </>
        ) : (
          <p className="mt-hero__have">{t('roster.compare.hint')}</p>
        )}
      </Panel>

      {owned ? (
        <div className="mt-hero__foot">
          {derived.nextStageId ? (
            <LinkButton
              to={{ name: 'formation', mode: 'stage', contentId: derived.nextStageId }}
              variant="secondary"
              icon="swap"
            >
              {t('roster.footer.formation')}
            </LinkButton>
          ) : null}
          {slot !== null ? (
            <p className="mt-hero__pos">
              <Icon name="flag" size={16} />
              <span>{t('roster.footer.position', { position: slotPositionText(slot) })}</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
