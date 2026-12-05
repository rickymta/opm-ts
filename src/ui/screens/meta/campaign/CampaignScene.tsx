/**
 * Cảnh Hải đồ chiến dịch trên "cửa sổ game" (sân khấu 1600 × 900–1000, viewport ngang).
 * Logic dùng chung với màn cũ qua `useCampaignController`; ở đây chỉ VẼ: thẻ ba vùng biển + nhật ký vùng
 * (cột trái), hải đồ của MỘT vùng với tuyến buồm nối các màn (giữa), khung chi tiết màn kiểu truyện tranh
 * với nút "Ra khơi" ghim đáy (cột phải). Chỉ `position: absolute`, đơn vị là px thiết kế.
 */
import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode } from 'react';
import type { StageDef, ZoneDef } from '../../../../contracts/content';
import { Icon, Portrait, audio, formatRoute, t, useProfileView } from '../_shared/platform';
import type { Route } from '../_shared/platform';
import { policyName, slotPositionText, stageCode, unitName } from '../_shared/text';
import { MiniGrid, RewardList, cx } from '../_shared/ui';
import { lockReasonText } from '../_shared/unlock';
import { SceneFrame, StageCta, StageRoleBadge, useScrollFade } from '../../../stage';
import { RegionArt } from './CampaignArt';
import { BOARD_H, BOARD_W, ROUTE_ANCHORS, artKindOf, routePoints, routeSegment } from './chartLayout';
import { formatDecimal, linkLit, nodeIcon, waveUnits, zoneIcon, zoneState } from './logic';
import type { StageNodeState } from './logic';
import { stageNodeLabel, useActiveZone, useCampaignData, useStageDetailModel, useZoneModel } from './useCampaignController';
import './CampaignScene.css';

const SEAL_R = 40;
const SEAL_R_BOSS = 52;

const STATE_CHIP = { locked: 'lock', open: 'info', secured: 'ok' } as const;
const NODE_CHIP = { locked: 'lock', open: 'info', cleared: 'ok' } as const;

/** Liên kết kiểu nút phụ của bộ vật liệu (phát tiếng chạm như nút khác). */
function SceneLink({
  to,
  icon,
  children,
  testId,
  className,
}: {
  to: Route;
  icon: 'forward' | 'swap' | 'roster' | 'back';
  children: ReactNode;
  testId?: string;
  className?: string;
}): ReactElement {
  return (
    <a className={cx('st-btn st-btn--sm', className)} href={formatRoute(to)} data-testid={testId} onClick={() => audio.play('tap')}>
      <Icon name={icon} size={20} />
      {children}
    </a>
  );
}

export function CampaignScene(): ReactElement {
  const { content, view, derived, selectedId, selected, zones, nextDef } = useCampaignData();
  const { profile } = view;
  const { activeZone, pickZone } = useActiveZone(zones, selected, nextDef, (z) => zoneState(z, derived, profile));

  return (
    <SceneFrame
      name="campaign"
      title={t('campaign.title')}
      backdrop="chart"
      subtitle={
        <span className="st-chip st-chip--brass">
          <Icon name="flag" size={18} />
          {t('campaign.progress', { cleared: derived.campaignProgress.cleared, total: derived.campaignProgress.total })}
        </span>
      }
    >
      <div className="cs-scene">
        <nav className="cs-rail" aria-label={t('campaign.map.label')}>
          <ZoneTabs zones={zones} activeId={activeZone?.id} onPick={pickZone} />
          {activeZone ? <Logbook key={activeZone.id} zone={activeZone} /> : null}
        </nav>
        {activeZone ? <Chart key={activeZone.id} zone={activeZone} selectedId={selectedId} /> : null}
        <div className="cs-side">
          {selectedId && !selected ? (
            <div className="st-frame st-frame--paper cs-detail cs-detail--empty" role="alert" data-testid="stage-missing">
              <p>{t('campaign.detail.notFound')}</p>
              <SceneLink to={{ name: 'campaign' }} icon="back">
                {t('campaign.detail.backToMap')}
              </SceneLink>
            </div>
          ) : selected ? (
            <Detail key={selected.id} stage={selected} />
          ) : (
            <div className="st-frame st-frame--paper cs-detail cs-detail--empty" data-testid="stage-detail-empty">
              <div className="cs-detail__body cs-detail__body--empty">
                <EmptyCompass />
                <p>{t('campaign.detail.hint')}</p>
              </div>
              {nextDef ? (
                <footer className="cs-detail__foot">
                  <StageCta
                    className="btn--primary cs-deploy"
                    size="sm"
                    icon="flag"
                    to={{ name: 'campaign', stageId: nextDef.id }}
                  >
                    {t('campaign.detail.goNext', { code: stageCode(content, nextDef) })}
                  </StageCta>
                </footer>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </SceneFrame>
  );
}

/** La bàn mực của khung chi tiết trống. */
function EmptyCompass(): ReactElement {
  return (
    <svg className="cs-detail__emptyicon" viewBox="0 0 96 96" width="112" height="112" aria-hidden="true" focusable="false">
      <circle cx="48" cy="48" r="44" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="48" cy="48" r="35" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2 5" />
      <path d="M48 6 L56 48 L48 90 L40 48 Z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M6 48 L48 40 L90 48 L48 56 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 12 L54 48 L42 48 Z" fill="var(--coral)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/* ───────── cột trái: thẻ vùng + nhật ký ───────── */

function ZoneTabs({
  zones,
  activeId,
  onPick,
}: {
  zones: ZoneDef[];
  activeId: string | undefined;
  onPick: (zoneId: string) => void;
}): ReactElement {
  const { profile, derived } = useProfileView();
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
    const at = tabs.findIndex((b) => b === document.activeElement);
    if (at < 0) return;
    const target = tabs[at + (event.key === 'ArrowDown' ? 1 : -1)];
    if (!target) return;
    event.preventDefault();
    target.focus();
  };
  return (
    <ul className="cs-tabs" aria-label={t('campaign.tabs.title')} onKeyDown={onKeyDown}>
      {zones.map((zone) => {
        const state = zoneState(zone, derived, profile);
        const cleared = zone.stageIds.filter((id) => (profile.stages[id]?.clears ?? 0) > 0).length;
        const total = zone.stageIds.length;
        return (
          <li key={zone.id} className="cs-tabs__item">
            <button
              type="button"
              className={cx('cs-tab', `is-${state}`)}
              data-testid={`zone-tab-${zone.id}`}
              data-state={state}
              aria-current={activeId === zone.id ? 'true' : undefined}
              aria-label={t('campaign.tabs.aria', {
                name: t(zone.nameKey),
                cleared,
                total,
                state: t(`campaign.zone.state.${state}`),
              })}
              onClick={() => {
                audio.play('tap');
                onPick(zone.id);
              }}
            >
              <span className="cs-tab__badge">
                <Icon name={zoneIcon(state)} size={26} />
              </span>
              <span className="cs-tab__text">
                <span className="cs-tab__name">{t(zone.nameKey)}</span>
                <span className="cs-tab__meta num">
                  {t(`campaign.zone.state.${state}`)} · {t('campaign.zone.progress', { cleared, total })}
                </span>
              </span>
              {state === 'locked' ? <Icon name="lock" size={22} className="cs-tab__lock" /> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Logbook({ zone }: { zone: ZoneDef }): ReactElement {
  const m = useZoneModel<HTMLDivElement>(zone, undefined, 'a');
  const { content } = useCampaignData();
  const storyId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const overflow = useScrollFade(bodyRef, `${m.expanded}`);
  return (
    <aside className="st-paper st-paper--note cs-log" aria-labelledby={`${storyId}-h`}>
      <h2 id={`${storyId}-h`} tabIndex={-1} className="cs-log__title">
        <span className="visually-hidden">{t('campaign.zone.heading', { n: zone.index })} </span>
        {t('campaign.stage.logbook')}
      </h2>
      <div className="cs-log__body st-scroll st-scroll--fade" ref={bodyRef} tabIndex={overflow ? 0 : undefined}>
        {m.lockReason ? (
          <div className="cs-log__lock" data-testid={`zone-lock-reason-${zone.id}`}>
            <p>
              <Icon name="lock" size={22} />
              <span>{lockReasonText(m.lockReason, content)}</span>
            </p>
            {m.lockTarget && m.lockTargetDef ? (
              <SceneLink to={{ name: 'campaign', stageId: m.lockTarget }} icon="forward">
                {t('campaign.lock.goto', { code: stageCode(content, m.lockTargetDef) })}
              </SceneLink>
            ) : null}
          </div>
        ) : (
          <div className="cs-log__story">
            <p id={`${storyId}-story`} className={cx('cs-log__intro', m.longStory && !m.expanded && 'is-clamped')}>
              {m.storyText}
            </p>
            {m.longStory ? (
              <button
                type="button"
                className="st-btn st-btn--sm st-btn--ghost"
                aria-expanded={m.expanded}
                aria-controls={`${storyId}-story`}
                onClick={m.toggleExpanded}
              >
                {t(m.expanded ? 'campaign.zone.readLess' : 'campaign.zone.readMore')}
              </button>
            ) : null}
            {m.state === 'secured' ? <p className="cs-log__outro">{t(zone.storyOutroKey)}</p> : null}
          </div>
        )}

        {m.state !== 'locked' && (zone.mechanicKeys.length > 0 || m.boss) ? (
          <div className="cs-log__more">
            {zone.mechanicKeys.length > 0 ? (
              <>
                <h3 className="cs-sub">{t('campaign.zone.mechanics')}</h3>
                <ul className="cs-chips">
                  {zone.mechanicKeys.map((key) => (
                    <li key={key} className="st-chip st-chip--info" title={t(`mechanic.${key}.desc`)}>
                      <Icon name="info" size={18} />
                      <span>{t(`mechanic.${key}.name`)}</span>
                      <span className="visually-hidden">
                        {t('campaign.zone.mechanicLine', { name: '', desc: t(`mechanic.${key}.desc`) })}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {m.boss ? (
              <div className="cs-log__boss">
                <Portrait defId={m.boss.id} size="sm" boss />
                <span>
                  <span className="cs-sub-inline">{t('campaign.zone.boss')}</span>
                  <br />
                  <strong>{unitName(content, m.boss.id)}</strong>
                </span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  );
}

/* ───────── giữa: hải đồ một vùng ───────── */

/** Con dấu sáp có mép hình hoa 14 cánh. */
const SEAL_PATH = (() => {
  const pts: string[] = [];
  const steps = 14 * 4;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const r = 46 + 3.4 * Math.cos(a * 14);
    pts.push(`${i === 0 ? 'M' : 'L'} ${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`);
  }
  return `${pts.join(' ')} Z`;
})();

function Crown(): ReactElement {
  return (
    <svg className="cs-node__crown" viewBox="0 0 48 28" aria-hidden="true" focusable="false">
      <path d="M4 24 L2 6 L14 14 L24 2 L34 14 L46 6 L44 24 Z" />
      <path d="M4 24 H44" />
    </svg>
  );
}

function Sloop(): ReactElement {
  return (
    <svg className="cs-node__ship" viewBox="0 0 64 56" aria-hidden="true" focusable="false">
      <path className="cs-ship__sail" d="M30 4 V36 H6 Z" />
      <path className="cs-ship__sail" d="M34 10 V36 H56 Z" />
      <path className="cs-ship__hull" d="M2 40 H62 L52 52 H14 Z" />
      <path d="M32 2 V40" />
    </svg>
  );
}

function Chart({ zone, selectedId }: { zone: ZoneDef; selectedId: string | undefined }): ReactElement {
  const { content, derived } = useCampaignData();
  const m = useZoneModel<HTMLOListElement>(zone, selectedId, 'a.cs-node');
  const kind = artKindOf(zone.index);
  const stages = zone.stageIds.map((id) => content.stages[id]).filter((s): s is StageDef => Boolean(s));
  const points = routePoints(stages.length, ROUTE_ANCHORS[kind]!);
  return (
    <section
      className={cx('st-paper cs-chart', `is-${m.state}`)}
      data-testid={`zone-${zone.id}`}
      data-state={m.state}
      aria-label={t('campaign.zone.stages', { n: zone.index })}
    >
      <header className="cs-chart__head">
        <h2 className="st-plate cs-chart__plate">
          <span className="visually-hidden">{t('campaign.zone.heading', { n: zone.index })} </span>
          {t(zone.nameKey)}
        </h2>
        <span className="st-chip st-chip--brass cs-chart__prog num" data-testid={`zone-progress-${zone.id}`}>
          <Icon name="flag" size={18} />
          {t('campaign.zone.progress', { cleared: m.cleared, total: m.total })}
        </span>
        <span className={cx('st-chip', `st-chip--${STATE_CHIP[m.state]}`)}>
          <Icon name={zoneIcon(m.state)} size={18} />
          {t(`campaign.zone.state.${m.state}`)}
        </span>
      </header>

      <div className={cx('cs-board', `is-${m.state}`)}>
        <RegionArt kind={kind} />
        <svg className="cs-route" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {points.slice(1).map((p, i) => {
            const lit = linkLit(m.nodeStates[i] ?? 'locked');
            const d = routeSegment(points[i]!, p, i);
            return (
              <g key={i} className={lit ? 'is-lit' : 'is-dim'}>
                <path className="cs-route__under" d={d} />
                <path className="cs-route__line" d={d} />
              </g>
            );
          })}
        </svg>
        <ol ref={m.routeRef} className="cs-nodes" aria-label={t('campaign.zone.stages', { n: zone.index })} onKeyDown={m.onRouteKey}>
          {stages.map((stage, i) => {
            const ns: StageNodeState = m.nodeStates[i] ?? 'locked';
            const isNext = derived.nextStageId === stage.id;
            const boss = stage.isBoss;
            const r = boss ? SEAL_R_BOSS : SEAL_R;
            const p = points[i]!;
            const code = stageCode(content, stage);
            const name = t(stage.nameKey);
            return (
              <li key={stage.id} className="cs-nodeitem" style={{ left: `${(p.x / BOARD_W) * 100}%`, top: `calc(${(p.y / BOARD_H) * 100}% - ${r}px)` }}>
                <a
                  href={formatRoute({ name: 'campaign', stageId: stage.id })}
                  className={cx('cs-node', `is-${ns}`, boss && 'is-boss', isNext && 'is-next mt-pulse')}
                  data-testid={`stage-node-${stage.id}`}
                  data-state={ns}
                  data-boss={boss ? 'true' : undefined}
                  aria-current={selectedId === stage.id ? 'true' : undefined}
                  aria-label={stageNodeLabel(content, stage, ns, isNext)}
                  title={name}
                  tabIndex={i === m.tabStop ? 0 : -1}
                  onFocus={() => m.setActive(i)}
                  onClick={() => audio.play('tap')}
                >
                  <span className="cs-node__seal" style={{ width: r * 2, height: r * 2 }}>
                    {boss ? <Crown /> : null}
                    {isNext ? <Sloop /> : null}
                    <svg className="cs-node__wax" viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
                      <path d={SEAL_PATH} />
                      <circle r={boss ? 36 : 33} className="cs-node__ring" />
                      {boss ? <circle r="41" className="cs-node__ring cs-node__ring--outer" /> : null}
                    </svg>
                    <span className="cs-node__code num">{code}</span>
                    <span className="cs-node__badge">
                      <Icon name={nodeIcon(ns, boss)} size={18} />
                    </span>
                  </span>
                  <span className="cs-node__tag">
                    <span className="cs-node__name">{name}</span>
                    <span className="cs-node__state">
                      <Icon name={ns === 'cleared' ? 'check' : ns === 'locked' ? 'lock' : 'flag'} size={16} />
                      {t(`campaign.stage.state.${ns}`)}
                      {boss ? <b className="cs-node__boss"> · {t('common.boss')}</b> : null}
                    </span>
                    {isNext ? (
                      <span className="cs-node__next">
                        <Icon name="flag" size={14} /> {t('campaign.stage.next')}
                      </span>
                    ) : null}
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ───────── phải: chi tiết một màn ───────── */

function Detail({ stage }: { stage: StageDef }): ReactElement {
  const d = useStageDetailModel(stage, true);
  const bodyRef = useRef<HTMLDivElement>(null);
  const overflow = useScrollFade(bodyRef, stage.id);
  const { content } = d;
  return (
    <section
      className={cx('st-frame st-frame--paper cs-detail', stage.isBoss && 'is-boss')}
      data-testid="stage-detail"
      aria-labelledby={`${d.lockId}-title`}
      onKeyDown={d.onKeyDown}
    >
      <header className="cs-detail__head">
        <h2 id={`${d.lockId}-title`} ref={d.titleRef} tabIndex={-1} className="cs-detail__title">
          <span className="cs-code num">{d.code}</span> {t(stage.nameKey)}
        </h2>
        <button type="button" className="st-btn st-btn--sm st-btn--ghost" onClick={d.closeDetail}>
          <Icon name="close" size={20} />
          {t('campaign.detail.close')}
        </button>
      </header>

      <div className="cs-detail__body st-scroll st-scroll--fade" ref={bodyRef} tabIndex={overflow ? 0 : undefined}>
        <div className="cs-chips">
          <span className={cx('st-chip', `st-chip--${NODE_CHIP[d.state]}`)}>
            <Icon name={nodeIcon(d.state, false)} size={18} />
            {t(`campaign.stage.state.${d.state}`)}
          </span>
          {stage.isBoss ? (
            <span className="st-chip st-chip--warn">
              <Icon name="skull" size={18} />
              {t('common.boss')}
            </span>
          ) : null}
        </div>

        {d.state === 'locked' ? (
          <div className="cs-lock">
            <p id={d.lockId} className="cs-lock__why" data-testid="stage-lock-reason">
              <Icon name="lock" size={22} />
              <span>{d.lockReason ? lockReasonText(d.lockReason, content) : t('meta.unlock.generic')}</span>
            </p>
            {d.lockTarget && d.lockTargetDef ? (
              <SceneLink to={{ name: 'campaign', stageId: d.lockTarget }} icon="forward" testId="stage-lock-goto">
                {t('campaign.lock.goto', { code: stageCode(content, d.lockTargetDef) })}
              </SceneLink>
            ) : null}
          </div>
        ) : null}

        <p className="cs-brief">{t(stage.briefingKey)}</p>
        <ul className="cs-facts">
          <li>{t('campaign.detail.archetype', { value: t(stage.archetypeKey) })}</li>
          <li>{t('common.recommendedLevel', { level: stage.recommendedLevel })}</li>
          {stage.enemyPolicy ? <li>{t('campaign.detail.policy', { value: policyName(stage.enemyPolicy) })}</li> : null}
        </ul>

        <section className="cs-sec" aria-labelledby={`${d.lockId}-waves`}>
          <h3 id={`${d.lockId}-waves`} className="cs-sub">
            {t('campaign.detail.waves')}
          </h3>
          {stage.waves.map((wave, i) => (
            <div key={i} className="cs-wave">
              <p className="cs-wave__label">{t('common.wave', { n: i + 1 })}</p>
              <MiniGrid side="enemy" label={t('common.wave', { n: i + 1 })} units={waveUnits(wave, content.enemies)} rowLabels />
              <ul className="cs-enemies">
                {wave.map((p) => {
                  const enemy = content.enemies[p.enemyId];
                  return (
                    <li key={`${p.slot}-${p.enemyId}`}>
                      {enemy ? <StageRoleBadge role={enemy.role} /> : null}
                      <strong>{unitName(content, p.enemyId)}</strong>
                      <span className="num dim">{t('common.levelShort', { level: p.level })}</span>
                      <span className="dim">{slotPositionText(p.slot)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {d.summonIds.length > 0 ? (
            <p className="dim">
              {t('campaign.detail.summons', { names: d.summonIds.map((id) => unitName(content, id)).join(t('campaign.list.sep')) })}
            </p>
          ) : null}
        </section>

        {d.boss ? (
          <section className="cs-sec cs-boss" data-testid="stage-boss" aria-labelledby={`${d.lockId}-boss`}>
            <h3 id={`${d.lockId}-boss`} className="cs-sub">
              {t('campaign.detail.boss')}
            </h3>
            <div className="cs-boss__head">
              <Portrait defId={d.boss.id} size="lg" boss />
              <div>
                <strong>{unitName(content, d.boss.id)}</strong>
                <p>{t(d.boss.descKey)}</p>
              </div>
            </div>
            {d.boss.patternKey ? (
              <div className="cs-tip cs-tip--warn" data-testid="stage-boss-pattern">
                <h4>
                  <Icon name="warning" size={20} />
                  {t('campaign.detail.pattern')}
                </h4>
                <p>{t(d.boss.patternKey)}</p>
              </div>
            ) : null}
            {d.boss.counterKey ? (
              <div className="cs-tip cs-tip--ok" data-testid="stage-boss-counter">
                <h4>
                  <Icon name="shield" size={20} />
                  {t('campaign.detail.counter')}
                </h4>
                <p>{t(d.boss.counterKey)}</p>
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="cs-team" data-testid="stage-team-check" data-status={d.team.status}>
          {d.team.status === 'empty' ? (
            <>
              <p>{t('campaign.team.empty')}</p>
              <SceneLink to={{ name: 'formation', mode: 'stage', contentId: stage.id }} icon="swap">
                {t('campaign.team.setup')}
              </SceneLink>
            </>
          ) : (
            <>
              <p>
                {t('campaign.team.check', { max: d.team.max, avg: formatDecimal(d.team.avg), rec: stage.recommendedLevel })}
              </p>
              {d.team.status === 'below' ? (
                <div className="cs-team__warn">
                  <span className="st-chip st-chip--warn">
                    <Icon name="warning" size={18} />
                    {t('campaign.team.below')}
                  </span>
                  <SceneLink to={{ name: 'roster' }} icon="roster">
                    {t('campaign.team.levelUp')}
                  </SceneLink>
                </div>
              ) : null}
            </>
          )}
        </div>

        <section className="cs-sec" aria-labelledby={`${d.lockId}-rewards`}>
          <h3 id={`${d.lockId}-rewards`} className="cs-sub">
            {t('common.firstClear')}
            {d.firstClaimed ? (
              <span className="st-chip st-chip--ok">
                <Icon name="check" size={18} />
                {t('campaign.detail.claimed')}
              </span>
            ) : null}
          </h3>
          <RewardList reward={stage.firstClearReward} />
          <h3 className="cs-sub">{t('campaign.detail.replayRewards')}</h3>
          <RewardList reward={stage.replayReward} />
        </section>

        <section className="cs-sec" aria-labelledby={`${d.lockId}-stats`}>
          <h3 id={`${d.lockId}-stats`} className="cs-sub">
            {t('campaign.detail.stats')}
          </h3>
          <ul className="cs-facts">
            <li>{t('campaign.detail.clears', { n: d.clears })}</li>
            {d.clears > 0 && d.progress ? <li>{t('campaign.detail.bestRounds', { n: d.progress.bestRounds })}</li> : null}
          </ul>
        </section>
      </div>

      <footer className="cs-detail__foot">
        {d.state === 'locked' ? (
          <StageCta
            className="btn--primary cs-deploy"
            size="sm"
            icon="lock"
            disabled
            silent
            testId="stage-deploy"
            aria-describedby={d.lockId}
          >
            {t('campaign.detail.deploy')}
          </StageCta>
        ) : (
          <StageCta
            className="btn--primary cs-deploy"
            size="sm"
            icon="play"
            to={{ name: 'formation', mode: 'stage', contentId: stage.id }}
            testId="stage-deploy"
          >
            {t('campaign.detail.deploy')}
          </StageCta>
        )}
      </footer>
    </section>
  );
}
