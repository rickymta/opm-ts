import type { ReactElement } from 'react';
import type { ZoneDef } from '../../../../contracts/content';
import {
  Button,
  Icon,
  LinkButton,
  Portrait,
  formatRoute,
  t,
  useContentIndex,
  usePrefs,
  useProfileView,
} from '../_shared/platform';
import { stageCode, unitName } from '../_shared/text';
import { IconTag, Notice, ScreenFrame, cx } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { useRowTop } from '../_shared/useRowTop';
import { lockReasonText } from '../_shared/unlock';
import { StageDetail } from './StageDetail';
import { linkLit, nodeIcon, zoneCount, zoneIcon, zoneState } from './logic';
import { stageNodeLabel, useCampaignData, useZoneModel } from './useCampaignController';
import './CampaignScreen.css';

const ZONE_TONE = { locked: 'default', open: 'signal', secured: 'ok' } as const;

/** La bàn trang trí góc khu (SVG nội tuyến, không đọc ra, không ảnh raster). */
function Compass(): ReactElement {
  return (
    <svg className="mt-camp__compass" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <circle cx="48" cy="48" r="44" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="48" cy="48" r="34" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 4" />
      <path d="M48 6 L55 48 L48 90 L41 48 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6 48 L48 41 L90 48 L48 55 Z" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M48 14 L53 48 L43 48 Z" fill="currentColor" />
    </svg>
  );
}

const zoneSectionId = (zoneId: string): string => `camp-zone-${zoneId}`;
const zoneTitleId = (zoneId: string): string => `camp-zone-title-${zoneId}`;

/** Hàng chip chọn khu: bấm → cuộn tới khối khu và chuyển focus vào tiêu đề khu (chip khoá vẫn bấm được). */
function ZoneTabs({ zones, currentZoneId }: { zones: ZoneDef[]; currentZoneId: string | undefined }): ReactElement {
  const { profile, derived } = useProfileView();
  const { motionReduced } = usePrefs();

  const jump = (zoneId: string): void => {
    const section = document.getElementById(zoneSectionId(zoneId));
    const title = document.getElementById(zoneTitleId(zoneId));
    if (section && typeof section.scrollIntoView === 'function') {
      section.scrollIntoView({ block: 'start', behavior: motionReduced ? 'auto' : 'smooth' });
    }
    title?.focus({ preventScroll: true });
  };

  return (
    <ul className="mt-camp__tabs" aria-label={t('campaign.tabs.title')}>
      {zones.map((zone) => {
        const state = zoneState(zone, derived, profile);
        const { cleared, total } = zoneCount(zone, profile);
        return (
          <li key={zone.id} className="mt-camp__tabitem">
            <button
              type="button"
              className={cx('mt-camp__tab', `is-${state}`)}
              data-testid={`zone-tab-${zone.id}`}
              data-state={state}
              aria-current={currentZoneId === zone.id ? 'true' : undefined}
              aria-label={t('campaign.tabs.aria', {
                name: t(zone.nameKey),
                cleared,
                total,
                state: t(`campaign.zone.state.${state}`),
              })}
              onClick={() => jump(zone.id)}
            >
              <Icon name={zoneIcon(state)} size={16} />
              <span>{t('campaign.tabs.chip', { name: t(zone.nameKey), cleared, total })}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function CampaignScreen(): ReactElement {
  const { content, derived, selectedId, selected, zones, nextDef } = useCampaignData();
  const breakpoint = useBreakpoint();
  const layoutRef = useRowTop<HTMLDivElement>();
  // Mobile: chi tiết là bảng trượt từ đáy (nằm trong StageDetail) nên cột bên chỉ hiện khi chưa chọn màn hoặc màn sai.
  const showSide = breakpoint !== 'mobile' || !selected;

  return (
    <ScreenFrame
      name="campaign"
      title={t('campaign.title')}
      subtitle={t('campaign.progress', {
        cleared: derived.campaignProgress.cleared,
        total: derived.campaignProgress.total,
      })}
    >
      <div className="mt-layout mt-camp" ref={layoutRef}>
        <nav className="mt-camp__map" aria-label={t('campaign.map.label')}>
          <ZoneTabs zones={zones} currentZoneId={selected?.zoneId} />
          <ol className="mt-camp__zones">
            {zones.map((zone) => (
              <li key={zone.id} className="mt-camp__zoneitem">
                <ZoneBlock zone={zone} selectedId={selectedId} />
              </li>
            ))}
          </ol>
        </nav>
        {/* Mobile + đã chọn màn: StageDetail tự dựng bảng trượt từ đáy (portal) — không cần cột bên. */}
        {breakpoint === 'mobile' && selected ? <StageDetail stage={selected} /> : null}
        {showSide ? (
          <div className="mt-camp__side">
            {selectedId && !selected ? (
              <Notice tone="amber" role="alert" testId="stage-missing">
                <p>{t('campaign.detail.notFound')}</p>
                <LinkButton to={{ name: 'campaign' }} variant="secondary" size="sm" icon="back">
                  {t('campaign.detail.backToMap')}
                </LinkButton>
              </Notice>
            ) : selected ? (
              <StageDetail stage={selected} />
            ) : (
              <div className="mt-camp__hint" data-testid="stage-detail-empty">
                <Icon name="info" size={20} />
                <p>{t('campaign.detail.hint')}</p>
                {nextDef ? (
                  <LinkButton
                    to={{ name: 'campaign', stageId: nextDef.id }}
                    variant="primary"
                    icon="flag"
                  >
                    {t('campaign.detail.goNext', { code: stageCode(content, nextDef) })}
                  </LinkButton>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </ScreenFrame>
  );
}

function ZoneBlock({ zone, selectedId }: { zone: ZoneDef; selectedId: string | undefined }): ReactElement {
  const content = useContentIndex();
  const { derived } = useProfileView();
  const {
    state,
    cleared,
    total,
    lockReason,
    lockTarget,
    lockTargetDef,
    boss,
    nodeStates,
    storyText,
    longStory,
    expanded,
    toggleExpanded,
    tabStop,
    setActive,
    routeRef,
    onRouteKey,
  } = useZoneModel<HTMLOListElement>(zone, selectedId, 'a.mt-camp__node');

  return (
    <section
      id={zoneSectionId(zone.id)}
      className={cx('mt-camp__zone', `is-${state}`)}
      data-testid={`zone-${zone.id}`}
      data-state={state}
    >
      <Compass />
      <header className="mt-camp__zonehead">
        <span className="mt-camp__zonenum num" aria-hidden="true">
          {zone.index}
        </span>
        <div className="mt-camp__zonetitle">
          <h2 id={zoneTitleId(zone.id)} tabIndex={-1} className="mt-camp__zoneh">
            <span className="visually-hidden">{t('campaign.zone.heading', { n: zone.index })} </span>
            {t(zone.nameKey)}
          </h2>
        </div>
        <span className="mt-camp__zoneprog num mt-faint" data-testid={`zone-progress-${zone.id}`}>
          {t('campaign.zone.progress', { cleared, total })}
        </span>
        <IconTag icon={zoneIcon(state)} tone={ZONE_TONE[state]}>
          {t(`campaign.zone.state.${state}`)}
        </IconTag>
      </header>

      {lockReason ? (
        <div className="mt-camp__lockedhint" data-testid={`zone-lock-reason-${zone.id}`}>
          <p>
            <Icon name="lock" size={16} />
            <span>{lockReasonText(lockReason, content)}</span>
          </p>
          {lockTarget && lockTargetDef ? (
            <LinkButton to={{ name: 'campaign', stageId: lockTarget }} variant="secondary" size="sm" icon="forward">
              {t('campaign.lock.goto', { code: stageCode(content, lockTargetDef) })}
            </LinkButton>
          ) : null}
        </div>
      ) : (
        <div className="mt-camp__story">
          <p
            id={`${zoneSectionId(zone.id)}-story`}
            className={cx('mt-camp__intro', longStory && !expanded && 'is-clamped')}
          >
            {storyText}
          </p>
          {longStory ? (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              aria-controls={`${zoneSectionId(zone.id)}-story`}
              onClick={toggleExpanded}
            >
              {t(expanded ? 'campaign.zone.readLess' : 'campaign.zone.readMore')}
            </Button>
          ) : null}
          {state === 'secured' ? <p className="mt-camp__outro">{t(zone.storyOutroKey)}</p> : null}
        </div>
      )}

      {state !== 'locked' && (zone.mechanicKeys.length > 0 || boss) ? (
        <details className="mt-camp__more" open={state === 'open'}>
          <summary className="mt-camp__summary">{t('campaign.zone.mechBoss')}</summary>
          {zone.mechanicKeys.length > 0 ? (
            <div className="mt-camp__mechs">
              <h3 className="mt-camp__sub">{t('campaign.zone.mechanics')}</h3>
              <ul>
                {zone.mechanicKeys.map((key) => (
                  <li key={key}>
                    <Icon name="info" size={16} />
                    <span>
                      {t('campaign.zone.mechanicLine', { name: t(`mechanic.${key}.name`), desc: t(`mechanic.${key}.desc`) })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {boss ? (
            <div className="mt-camp__zoneboss">
              <Portrait defId={boss.id} size="sm" boss />
              <span>
                <span className="mt-faint mt-small">{t('campaign.zone.boss')}</span>
                <br />
                {unitName(content, boss.id)}
              </span>
            </div>
          ) : null}
        </details>
      ) : null}

      <ol
        ref={routeRef}
        className="mt-camp__nodes"
        aria-label={t('campaign.zone.stages', { n: zone.index })}
        onKeyDown={onRouteKey}
      >
        {zone.stageIds.map((stageId, i) => {
          const stage = content.stages[stageId];
          if (!stage) return null;
          const prev = i > 0 ? nodeStates[i - 1] : undefined;
          const ns = nodeStates[i] ?? 'locked';
          const isNext = derived.nextStageId === stageId;
          const code = stageCode(content, stage);
          const name = t(stage.nameKey);
          const label = stageNodeLabel(content, stage, ns, isNext);
          return (
            <li key={stageId} className="mt-camp__nodeitem">
              {prev !== undefined ? (
                <span
                  className={cx('mt-camp__link', linkLit(prev) ? 'is-lit' : 'is-dim')}
                  aria-hidden="true"
                />
              ) : null}
              <a
                href={formatRoute({ name: 'campaign', stageId })}
                className={cx('mt-camp__node', `is-${ns}`, stage.isBoss && 'is-boss', isNext && 'mt-pulse')}
                data-testid={`stage-node-${stageId}`}
                data-state={ns}
                data-boss={stage.isBoss ? 'true' : undefined}
                aria-current={selectedId === stageId ? 'true' : undefined}
                aria-label={label}
                title={name}
                tabIndex={i === tabStop ? 0 : -1}
                onFocus={() => setActive(i)}
              >
                <span className="mt-camp__ord num" aria-hidden="true">
                  {i + 1}
                </span>
                <Icon name={selectedId === stageId ? 'check' : nodeIcon(ns, stage.isBoss)} size={20} />
                <span className="mt-camp__code num">{code}</span>
                <span className="mt-camp__nstate">{t(`campaign.stage.state.${ns}`)}</span>
                {stage.isBoss ? <span className="mt-camp__nboss">{t('common.boss')}</span> : null}
                {isNext ? (
                  <span className="mt-camp__nnext">
                    <Icon name="flag" size={12} /> {t('campaign.stage.next')}
                  </span>
                ) : null}
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
