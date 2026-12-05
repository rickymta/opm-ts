import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactElement } from 'react';
import type { PolicyId } from '../../../../contracts/battle';
import type { ProfileView } from '../../../../contracts/api';
import type { ContentIndex } from '../../../../state/types';
import { formatNumber } from '../_shared/format';
import {
  Button,
  Icon,
  InlineError,
  LinkButton,
  Meter,
  Panel,
  Portrait,
  RoleBadge,
  Stat,
  formatRoute,
  navigate,
  t,
  useContentIndex,
  useGame,
  useMentorId,
  usePending,
  useProfileView,
} from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { errorText, isRetryable, policyName, resourceName, stageCode } from '../_shared/text';
import { arenaLockText, lockReasonText, requirementLockReason, zoneLockReason } from '../_shared/unlock';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { useServerNow } from '../../../../state/hooks';
import { storedAt, supplyHubBadge, supplyOf } from '../supply/logic';
import { useGuildHubModel } from '../guild/useGuildHub';
import { IconTag, MiniGrid, Notice, RewardList, ScreenFrame, cx } from '../_shared/ui';
import type { Tone } from '../_shared/ui';
import {
  formationEditRoute,
  formationUnits,
  hubMainAction,
  hubObjectives,
  levelUpReadyCount,
  needsIntro,
  openChallengeIds,
  rosterCounts,
  tutorialStage,
  zoneSummaries,
} from './logic';
import type { HubObjective, TutorialCardInfo, ZoneStatus, ZoneSummary } from './logic';
import { StageCta } from '../../../stage';
import { HarborPromenade } from './HarborPromenade';
import { LobbyCharacterButton } from './CharacterPicker';
import { useLobbyCharacter } from './useLobbyCharacter';
import './HubScreen.css';

const ZONE_TONE: Record<ZoneStatus, Tone> = { locked: 'default', open: 'signal', cleared: 'ok' };
const ZONE_ICON: Record<ZoneStatus, IconName> = { locked: 'lock', open: 'signal', cleared: 'check' };

export interface Shortcut {
  id: 'campaign' | 'roster' | 'contracts' | 'arena';
  route: Route;
  icon: IconName;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { id: 'campaign', route: { name: 'campaign' }, icon: 'campaign' },
  { id: 'roster', route: { name: 'roster' }, icon: 'roster' },
  { id: 'contracts', route: { name: 'contracts' }, icon: 'contracts' },
  { id: 'arena', route: { name: 'arena' }, icon: 'arena' },
];

/** Dữ liệu dùng chung của màn Bến cảng (bản web cũ và cảnh sân khấu): hồ sơ, nhiệm vụ, chuyển intro. */
export function useHubModel() {
  const view = useProfileView();
  const content = useContentIndex();
  const main = hubMainAction(view);
  const toIntro = needsIntro(view);
  const objectives = hubObjectives(view, content);
  const primaryObjective = objectives[0] ?? null;
  const otherObjectives = objectives.slice(1);
  const objectiveKey = primaryObjective ? objectiveId(primaryObjective) : 'none';

  // Bảo hiểm: hồ sơ mới chưa xong mở đầu (vd. đã bỏ qua hướng dẫn nhưng chưa chọn phe) → về intro.
  useEffect(() => {
    if (toIntro) navigate({ name: 'intro' }, { replace: true });
  }, [toIntro]);

  // Thông báo ẩn khi nhiệm vụ kế tiếp tự chuyển sang mục mới (sau khi hồ sơ cập nhật).
  const prevKey = useRef<string | null>(null);
  const [announce, setAnnounce] = useState(false);
  useEffect(() => {
    if (prevKey.current !== null && prevKey.current !== objectiveKey) setAnnounce(true);
    prevKey.current = objectiveKey;
  }, [objectiveKey]);

  return { view, content, main, toIntro, objectives, primaryObjective, otherObjectives, announce };
}

export function HubScreen(): ReactElement {
  const bp = useBreakpoint();
  const mobile = bp === 'mobile';
  const { view, content, main, primaryObjective, otherObjectives, announce } = useHubModel();
  const { profile, derived } = view;
  const { character: lobbyCharacter } = useLobbyCharacter();

  const zones = zoneSummaries(content, view);
  const units = formationUnits(profile.formations.campaign, profile.roster);
  const maxUnits = content.catalog.balance.campaign.maxAllyUnits;

  const objective = (
    <ObjectiveCluster
          primary={primaryObjective}
          others={otherObjectives}
          content={content}
          view={view}
          announce={announce}
        />
  );

  return (
    <ScreenFrame
      name="hub"
      title={t('hub.title')}
      subtitle={t('hub.subtitle', { name: view.user.username })}
    >
      <div className="mt-hub__harbor">
        {mobile ? <ResourceChips materials={profile.resources.materials} tokens={profile.resources.tokens} /> : null}
        <HarborPromenade destinations={SHORTCUTS} character={lobbyCharacter} />
        <LobbyCharacterButton />
        {mobile ? objective : null}
        <nav className="mt-hub__shortcuts" aria-label={t('hub.shortcuts.title')}>
          <ul className="mt-hub__shortcut-list">
            {SHORTCUTS.map((shortcut) => (
              <li key={shortcut.id}>
                <ShortcutTile shortcut={shortcut} content={content} view={view} iconSize={mobile ? 24 : 30} />
              </li>
            ))}
            <li>
              <SupplyShortcutTile content={content} view={view} iconSize={mobile ? 24 : 30} />
            </li>
            <li>
              <GuildShortcutTile content={content} view={view} iconSize={mobile ? 24 : 30} />
            </li>
          </ul>
        </nav>
        {profile.faction === 'marine' ? (
          <a className="mt-hub__drill-link" data-testid="hub-drill-link" href={formatRoute({ name: 'drill' })}>
            <Icon name="attack" size={18} />
            {t('drill.link')}
          </a>
        ) : null}
      </div>

      <div className="mt-layout mt-hub__grid">
        {mobile ? null : objective}

        <Panel title={t('hub.formation.title')} className="mt-hub__formation">
          <div className="mt-stack">
            <MiniGrid
              side="ally"
              units={units}
              label={t('hub.formation.aria')}
              rowLabels
              size="sm"
              className="mt-hub__mini"
            />
            <div className="mt-row mt-row--between">
              <span className="mt-small">{t('hub.formation.count', { n: units.length, max: maxUnits })}</span>
              <PolicyLine policy={profile.policies.campaign} />
            </div>
            {units.length === 0 ? <p className="mt-small dim">{t('hub.formation.empty')}</p> : null}
            <div>
              <LinkButton to={formationEditRoute(view)} variant="secondary" icon="roster">
                {t('hub.formation.edit')}
              </LinkButton>
            </div>
          </div>
        </Panel>

        <Panel title={t('hub.progress.title')} testId="hub-progress" className="mt-hub__progress">
          <ProgressBody view={view} content={content} zones={zones} main={main} />
        </Panel>

        <Panel title={mobile ? t('hub.power.title') : t('hub.resources.title')} className="mt-hub__resources">
          <div className="mt-stack">
            {mobile ? null : (
              <ul className="mt-hub__res">
                <ResourceRow kind="materials" amount={profile.resources.materials} />
                <ResourceRow kind="tokens" amount={profile.resources.tokens} />
              </ul>
            )}
            <div className="mt-hub__power">
              <Stat label={t('hub.power.campaign')} icon="attack" value={formatNumber(derived.teamPower.campaign)} />
              <Stat label={t('hub.power.arena')} icon="arena" value={formatNumber(derived.teamPower.arena)} />
            </div>
          </div>
        </Panel>
      </div>
    </ScreenFrame>
  );
}

/** Câu trạng thái một dòng của lối vào (dùng cho ô lối tắt và mô tả ô trong cảnh sân khấu). */
export function shortcutStatus(id: Shortcut['id'], content: ContentIndex, view: ProfileView): string {
  const { derived, profile } = view;
  let status: string;
  switch (id) {
    case 'campaign': {
      const nextStage = derived.nextStageId ? content.stages[derived.nextStageId] : undefined;
      status = nextStage
        ? t('hub.status.campaign', {
            cleared: derived.campaignProgress.cleared,
            total: derived.campaignProgress.total,
            code: stageCode(content, nextStage),
          })
        : t('hub.status.campaignNoNext', {
            cleared: derived.campaignProgress.cleared,
            total: derived.campaignProgress.total,
          });
      break;
    }
    case 'roster': {
      const counts = rosterCounts(content, view);
      status = t('hub.status.roster', { owned: counts.owned, total: counts.total });
      break;
    }
    case 'contracts':
      status = t('hub.status.contracts', {
        n: derived.availableContractIds.length,
        m: openChallengeIds(view).length,
      });
      break;
    case 'arena':
      status = derived.arenaUnlocked
        ? t('hub.status.arena', { rating: formatNumber(profile.arena.rating) })
        : arenaLockText(content, view);
      break;
  }
  return status;
}

function ShortcutTile({
  shortcut,
  content,
  view,
  iconSize,
}: {
  shortcut: Shortcut;
  content: ContentIndex;
  view: ProfileView;
  iconSize: number;
}): ReactElement {
  const { derived } = view;
  const id = shortcut.id;
  const status = shortcutStatus(id, content, view);
  const pendingContracts = derived.availableContractIds.length;
  const openChallenges = openChallengeIds(view).length;
  const levelUpReady = levelUpReadyCount(view);
  const arenaLocked = id === 'arena' && !derived.arenaUnlocked;
  return (
    <a href={formatRoute(shortcut.route)} className="mt-hub__shortcut" data-destination={id} data-testid={`hub-shortcut-${id}`}>
      <span className="mt-hub__shortcut-icon">
        <Icon name={shortcut.icon} size={iconSize} />
      </span>
      <span className="mt-hub__shortcut-label">{t(`hub.shortcut.${id}`)}</span>
      <span className="mt-hub__shortcut-badges">
        {id === 'contracts' && pendingContracts > 0 ? (
          <IconTag icon="tokens" tone="amber">
            {t('hub.shortcut.contractsPending', { n: pendingContracts })}
          </IconTag>
        ) : null}
        {id === 'contracts' && openChallenges > 0 ? (
          <IconTag icon="flag" tone="signal" testId="hub-shortcut-challenges-badge">
            {t('hub.shortcut.challengesOpen', { n: openChallenges })}
          </IconTag>
        ) : null}
        {id === 'roster' && levelUpReady > 0 ? (
          <IconTag icon="plus" tone="signal" testId="hub-shortcut-roster-badge">
            {t('hub.shortcut.rosterReady', { n: levelUpReady })}
          </IconTag>
        ) : null}
        {arenaLocked ? <IconTag icon="lock">{t('hub.shortcut.arenaLocked')}</IconTag> : null}
      </span>
      <span
        className="mt-hub__shortcut-status"
        data-testid={arenaLocked ? 'hub-shortcut-arena-reason' : undefined}
      >
        {status}
      </span>
    </a>
  );
}

/** Ô lối vào Trạm Tiếp Tế (màn đáp ứng): ô thứ 5, ngoài `SHORTCUTS` vì `HarborPromenade` cố định 4 điểm dừng. */
function SupplyShortcutTile({ content, view, iconSize }: { content: ContentIndex; view: ProfileView; iconSize: number }): ReactElement {
  const supply = supplyOf(view.derived);
  const open = supply !== null && supply.unlocked;
  const now = useServerNow(30_000);
  const badge = supplyHubBadge(supply, now);
  const status = supply === null
    ? t('app.featureUnavailable')
    : supply.unlocked
      ? t('hub.status.supply', { amount: formatNumber(storedAt(supply, now)), cap: formatNumber(supply.capAmount) })
      : lockReasonText(requirementLockReason(supply.requiredStageId, view), content);
  return (
    <a href={formatRoute({ name: 'supply' })} className="mt-hub__shortcut" data-destination="supply" data-testid="hub-shortcut-supply">
      <span className="mt-hub__shortcut-icon">
        <Icon name="gift" size={iconSize} />
      </span>
      <span className="mt-hub__shortcut-label">{t('hub.shortcut.supply')}</span>
      <span className="mt-hub__shortcut-badges">
        {badge ? (
          <IconTag icon="gift" tone="signal" testId="hub-shortcut-supply-badge">
            {badge === 'daily' ? t('hub.supply.daily') : t('hub.supply.full')}
          </IconTag>
        ) : null}
        {!open ? <IconTag icon="lock">{t('hub.stage.closed')}</IconTag> : null}
      </span>
      <span className="mt-hub__shortcut-status" data-testid={open ? undefined : 'hub-shortcut-supply-reason'}>
        {status}
      </span>
    </a>
  );
}

/** Ô lối vào Bang Hội (màn đáp ứng): ô thứ 6; khoá + lý do khi chưa qua `guild.unlockStageId`; huy hiệu khi có việc chờ. */
function GuildShortcutTile({ content, view, iconSize }: { content: ContentIndex; view: ProfileView; iconSize: number }): ReactElement {
  const guild = useGuildHubModel(view, content);
  return (
    <a href={formatRoute({ name: 'guild' })} className="mt-hub__shortcut" data-destination="guild" data-testid="hub-shortcut-guild" data-locked={guild.unlocked ? undefined : 'true'}>
      <span className="mt-hub__shortcut-icon">
        <Icon name="guild" size={iconSize} />
      </span>
      <span className="mt-hub__shortcut-label">{t('hub.shortcut.guild')}</span>
      <span className="mt-hub__shortcut-badges">
        {guild.badge > 0 ? (
          <IconTag icon="guild" tone="signal" testId="hub-guild-badge">
            {t('hub.shortcut.guildBadge', { n: guild.badge })}
          </IconTag>
        ) : null}
        {!guild.unlocked ? <IconTag icon="lock">{t('hub.shortcut.guildLocked')}</IconTag> : null}
      </span>
      <span className="mt-hub__shortcut-status" data-testid={guild.unlocked ? undefined : 'hub-shortcut-guild-reason'}>
        {guild.unlocked ? guild.status : guild.lockText}
      </span>
    </a>
  );
}

function ResourceChips({ materials, tokens }: { materials: number; tokens: number }): ReactElement {
  return (
    <ul className="mt-hub__chips" aria-label={t('hub.resources.mobile')}>
      {(['materials', 'tokens'] as const).map((kind) => (
        <li key={kind} className={cx('mt-hub__chip', `mt-hub__chip--${kind}`)}>
          <Icon name={kind} size={20} />
          <span className="mt-hub__chip-name">{resourceName(kind)}</span>
          <span className="mt-hub__chip-amount num">{formatNumber(kind === 'materials' ? materials : tokens)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Thân bảng tiến độ: thanh Meter, các vùng biển, thông báo hoàn tất (+ nút đọc lại hồi kết khi `endingReview`). */
export function ProgressBody({
  view,
  content,
  zones,
  main,
  endingReview = true,
}: {
  view: ProfileView;
  content: ContentIndex;
  zones: ZoneSummary[];
  main: ReturnType<typeof hubMainAction>;
  endingReview?: boolean;
}): ReactElement {
  const { derived } = view;
  return (
          <div className="mt-stack">
            <Meter
              label={t('hub.progress.meter')}
              value={derived.campaignProgress.cleared}
              max={derived.campaignProgress.total}
            />
            <ul className="mt-hub__zones" aria-label={t('hub.progress.zones')}>
              {zones.map((zone) => (
                <li key={zone.zoneId}>
                  <ZoneRow zone={zone} content={content} view={view} />
                </li>
              ))}
            </ul>
            {main.kind === 'ending' ? (
              <>
                <Notice tone="ok" role="status">
                  {t('hub.progress.complete')}
                </Notice>
                {endingReview && main.seen ? (
                  <div>
                    <LinkButton to={{ name: 'ending' }} variant="ghost" icon="book" data-testid="hub-ending-review">
                      {t('hub.ending.review')}
                    </LinkButton>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
  );
}

export function ZoneRow({
  zone,
  content,
  view,
}: {
  zone: ZoneSummary;
  content: ContentIndex;
  view: ProfileView;
}): ReactElement {
  const body = (
    <>
      <span className="mt-hub__zone-name">{t(zone.nameKey)}</span>
      <span className="mt-hub__zone-count num">{t('hub.zone.progress', { cleared: zone.cleared, total: zone.total })}</span>
      <IconTag icon={ZONE_ICON[zone.status]} tone={ZONE_TONE[zone.status]}>
        {t(`hub.zone.${zone.status}`)}
      </IconTag>
    </>
  );
  const testId = `hub-zone-${zone.zoneId}`;
  if (zone.status === 'locked') {
    const reason = lockReasonText(
      zoneLockReason(zone.zoneId, content, view) ?? { kind: 'server' },
      content,
    );
    return (
      <div className="mt-hub__zone" data-status={zone.status} data-testid={testId}>
        {body}
        <p className="mt-hub__zone-reason mt-small">
          <Icon name="lock" size={14} />
          <span>{reason}</span>
        </p>
      </div>
    );
  }
  if (!zone.targetStageId) {
    return (
      <div className="mt-hub__zone" data-status={zone.status} data-testid={testId}>
        {body}
      </div>
    );
  }
  return (
    <a
      href={formatRoute({ name: 'campaign', stageId: zone.targetStageId })}
      className="mt-hub__zone mt-hub__zone--link"
      data-status={zone.status}
      data-testid={testId}
    >
      {body}
      <Icon name="forward" size={16} />
    </a>
  );
}

/**
 * Giao diện nút trong nội dung nhiệm vụ: `web` (mặc định, màn cũ) dùng `LinkButton`/`Button`; `stage` (cảnh sân khấu) dùng
 * `StageCta` cỡ sm (nút chính) và `st-btn` (nút phụ). Chỉ đổi cách VẼ nút, không đổi dữ liệu hay hành vi.
 */
const ObjectiveLook = createContext<'web' | 'stage'>('web');
export const ObjectiveLookProvider = ObjectiveLook.Provider;

function ObjLink(props: ComponentProps<typeof LinkButton>): ReactElement {
  const stage = useContext(ObjectiveLook) === 'stage';
  if (!stage) return <LinkButton {...props} />;
  const { to, variant, icon, className, children } = props;
  const testId = (props as unknown as Record<string, unknown>)['data-testid'] as string | undefined;
  if (variant === 'primary') {
    return (
      <StageCta to={to} icon={icon} size="sm" className={cx('btn--primary', className)} testId={testId}>
        {children}
      </StageCta>
    );
  }
  return (
    <a className="st-btn st-btn--sm" href={formatRoute(to)} data-testid={testId}>
      {icon ? <Icon name={icon} size={22} /> : null}
      {children}
    </a>
  );
}

function ObjButton(props: ComponentProps<typeof Button>): ReactElement {
  const stage = useContext(ObjectiveLook) === 'stage';
  if (!stage) return <Button {...props} />;
  const { variant, icon, className, busy, onClick, children } = props;
  const testId = (props as unknown as Record<string, unknown>)['data-testid'] as string | undefined;
  if (variant === 'primary') {
    return (
      <StageCta icon={icon} size="sm" busy={busy} onClick={onClick ? (e) => onClick(e as unknown as Parameters<typeof onClick>[0]) : undefined} className={cx('btn--primary', className)} testId={testId}>
        {children}
      </StageCta>
    );
  }
  return (
    <button type="button" className="st-btn st-btn--sm" aria-busy={busy ? 'true' : undefined} aria-disabled={busy ? 'true' : undefined} onClick={busy ? undefined : onClick} data-testid={testId}>
      {icon ? <Icon name={icon} size={22} /> : null}
      {children}
    </button>
  );
}

function ObjectiveCluster({
  primary,
  others,
  content,
  view,
  announce,
}: {
  primary: HubObjective | null;
  others: HubObjective[];
  content: ContentIndex;
  view: ProfileView;
  announce: boolean;
}): ReactElement {
  return (
    <Panel tone="amber" className="mt-hub__objective" testId="hub-next-objective">
      <ObjectiveBody primary={primary} others={others} content={content} view={view} announce={announce} />
    </Panel>
  );
}

/** Nội dung cụm "Nhiệm vụ kế tiếp"; `showTitle` = false khi tiêu đề do khung chứa đảm nhiệm (cảnh sân khấu). */
export function ObjectiveBody({
  primary,
  others,
  content,
  view,
  announce,
  showTitle = true,
  status = true,
}: {
  primary: HubObjective | null;
  others: HubObjective[];
  content: ContentIndex;
  view: ProfileView;
  announce: boolean;
  showTitle?: boolean;
  /** Vùng `role="status"` ẩn thông báo đổi nhiệm vụ; tắt khi chỗ khác đã có. */
  status?: boolean;
}): ReactElement {
  return (
      <div className="mt-stack">
        {showTitle ? <h2 className="mt-hub__objective-title">{t('hub.next.title')}</h2> : null}
        {status ? (
          <p className="visually-hidden" role="status">
            {announce ? t('hub.next.updated') : ''}
          </p>
        ) : null}
        {primary ? (
          <PrimaryObjective objective={primary} content={content} view={view} />
        ) : (
          <div className="mt-stack">
            <p>{t('hub.next.idle')}</p>
            <div className="mt-hub__cta">
              <ObjLink to={{ name: 'campaign' }} variant="primary" size="lg" icon="campaign">
                {t('hub.next.idleAction')}
              </ObjLink>
            </div>
          </div>
        )}
        {others.length > 0 ? (
          <section className="mt-hub__others" aria-labelledby="hub-others-title">
            <h3 id="hub-others-title" className="mt-hub__others-title">
              {t('hub.other.title')}
            </h3>
            <ul className="mt-hub__other-list">
              {others.map((objective) => (
                <OtherObjective key={objectiveId(objective)} objective={objective} content={content} view={view} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
  );
}

export function objectiveId(objective: HubObjective): string {
  return objective.kind === 'tutorial' ? `tutorial-${objective.card.step}` : objective.kind;
}

function PrimaryObjective({
  objective,
  content,
  view,
}: {
  objective: HubObjective;
  content: ContentIndex;
  view: ProfileView;
}): ReactElement {
  switch (objective.kind) {
    case 'battle':
      return (
        <div className="mt-stack">
          <p className="mt-hub__objective-name">{t('hub.battle.title')}</p>
          <p>{t('hub.battle.body')}</p>
          <div className="mt-hub__cta">
            <ObjLink to={{ name: 'battle' }} variant="primary" size="lg" icon="battle" data-testid="hub-continue-battle">
              {t('hub.battle.continue')}
            </ObjLink>
          </div>
        </div>
      );
    case 'faction': {
      const bodyKey = objective.prompt === 'choose' ? 'hub.faction.body' : 'hub.faction.bodyMentor';
      const actionKey = objective.prompt === 'choose' ? 'hub.faction.action' : 'hub.faction.actionMentor';
      return (
        <div className="mt-stack" data-testid="hub-choose-faction" data-kind={objective.prompt}>
          <div className="mt-hub__speaker">
            <Portrait defId="mentor_common" size="md" />
            <span className="mt-hub__speaker-name">{t('mentor.mentor_common.name')}</span>
          </div>
          <p className="mt-hub__objective-name">{t('hub.faction.title')}</p>
          <p>{t(bodyKey)}</p>
          <div className="mt-hub__cta">
            <ObjLink to={{ name: 'intro' }} variant="primary" size="lg" icon="flag" className="mt-pulse">
              {t(actionKey)}
            </ObjLink>
          </div>
        </div>
      );
    }
    case 'tutorial':
      return <TutorialPrimary card={objective.card} />;
    case 'stage': {
      const stage = content.stages[objective.stageId];
      const zone = stage ? content.zones[stage.zoneId] : undefined;
      return (
        <div className="mt-stack">
          {stage ? (
            <>
              <p className="mt-hub__objective-name">
                <span className="num">{stageCode(content, stage)}</span> {t(stage.nameKey)}
              </p>
              <ul className="mt-hub__objective-facts">
                {zone ? <li>{t('hub.next.zone', { name: t(zone.nameKey) })}</li> : null}
                <li>{t('common.recommendedLevel', { level: stage.recommendedLevel })}</li>
              </ul>
              <div className="mt-stack">
                <span className="dim mt-small">{t('common.firstClear')}</span>
                <RewardList reward={stage.firstClearReward} />
              </div>
            </>
          ) : null}
          <div className="mt-hub__cta">
            <ObjLink
              to={{ name: 'campaign', stageId: objective.stageId }}
              variant="primary"
              size="lg"
              icon="play"
              data-testid="hub-next-stage"
            >
              {stage
                ? t('hub.next.sail', { code: stageCode(content, stage), name: t(stage.nameKey) })
                : t('hub.progress.nextUnknown')}
            </ObjLink>
          </div>
        </div>
      );
    }
    case 'ending':
      return (
        <div className="mt-stack">
          <p className="mt-hub__objective-name">{t('hub.next.endingTitle')}</p>
          <p>{t('hub.progress.complete')}</p>
          <div className="mt-hub__cta">
            <ObjLink to={{ name: 'ending' }} variant="primary" size="lg" icon="flag" data-testid="hub-ending">
              {t('hub.ending.open')}
            </ObjLink>
          </div>
        </div>
      );
    case 'suggestion':
      return objective.suggestion.kind === 'challenges' ? (
        <div className="mt-stack">
          <p>{t('hub.next.challenges', { n: objective.suggestion.count })}</p>
          <div className="mt-hub__cta">
            <ObjLink to={{ name: 'contracts' }} variant="primary" size="lg" icon="contracts" data-testid="hub-next-challenges">
              {t('hub.next.challengesAction')}
            </ObjLink>
          </div>
        </div>
      ) : (
        <div className="mt-stack">
          <p>{t('hub.next.arena')}</p>
          <div className="mt-hub__cta">
            <ObjLink to={{ name: 'arena' }} variant="primary" size="lg" icon="arena" data-testid="hub-next-arena">
              {t('hub.next.arenaAction')}
            </ObjLink>
          </div>
        </div>
      );
  }
}

/** Một dòng "Việc khác": biểu tượng + một câu + nút secondary sm (giữ data-testid của mục). */
function OtherObjective({
  objective,
  content,
  view,
}: {
  objective: HubObjective;
  content: ContentIndex;
  view: ProfileView;
}): ReactElement {
  const row = (icon: IconName, text: string, action: ReactElement, rowProps: Record<string, string> = {}): ReactElement => (
    <li className="mt-hub__other" {...rowProps}>
      <Icon name={icon} size={18} />
      <span className="mt-hub__other-text">{text}</span>
      <span className="mt-hub__other-action">{action}</span>
    </li>
  );
  switch (objective.kind) {
    case 'battle':
      return row(
        'battle',
        t('hub.other.battle'),
        <ObjLink to={{ name: 'battle' }} variant="secondary" size="sm" icon="battle" data-testid="hub-continue-battle">
          {t('hub.battle.continue')}
        </ObjLink>,
      );
    case 'faction':
      return row(
        'flag',
        objective.prompt === 'choose' ? t('hub.other.faction.choose') : t('hub.other.faction.greet'),
        <ObjLink to={{ name: 'intro' }} variant="secondary" size="sm" icon="flag">
          {objective.prompt === 'choose' ? t('hub.faction.action') : t('hub.faction.actionMentor')}
        </ObjLink>,
        { 'data-testid': 'hub-choose-faction', 'data-kind': objective.prompt },
      );
    case 'tutorial':
      return (
        <TutorialOther card={objective.card} />
      );
    case 'stage': {
      const stage = content.stages[objective.stageId];
      return row(
        'campaign',
        stage ? t('hub.other.stage', { code: stageCode(content, stage), name: t(stage.nameKey) }) : t('hub.progress.nextUnknown'),
        <ObjLink
          to={{ name: 'campaign', stageId: objective.stageId }}
          variant="secondary"
          size="sm"
          icon="play"
          data-testid="hub-next-stage"
        >
          {stage
            ? t('hub.next.sail', { code: stageCode(content, stage), name: t(stage.nameKey) })
            : t('hub.progress.nextUnknown')}
        </ObjLink>,
      );
    }
    case 'ending':
      return row(
        'flag',
        t('hub.other.ending'),
        <ObjLink to={{ name: 'ending' }} variant="secondary" size="sm" icon="flag" data-testid="hub-ending">
          {t('hub.ending.open')}
        </ObjLink>,
      );
    case 'suggestion':
      return objective.suggestion.kind === 'challenges'
        ? row(
            'contracts',
            t('hub.next.challenges', { n: objective.suggestion.count }),
            <ObjLink to={{ name: 'contracts' }} variant="secondary" size="sm" icon="contracts" data-testid="hub-next-challenges">
              {t('hub.next.challengesAction')}
            </ObjLink>,
          )
        : row(
            'arena',
            t('hub.next.arena'),
            <ObjLink to={{ name: 'arena' }} variant="secondary" size="sm" icon="arena" data-testid="hub-next-arena">
              {t('hub.next.arenaAction')}
            </ObjLink>,
          );
  }
}

function PolicyLine({ policy }: { policy: PolicyId }): ReactElement {
  return (
    <span className="mt-hub__policy">
      <Icon name={policy} size={16} />
      <span>{t('hub.formation.policy', { name: policyName(policy) })}</span>
    </span>
  );
}

function ResourceRow({ kind, amount }: { kind: 'materials' | 'tokens'; amount: number }): ReactElement {
  return (
    <li className={cx('mt-hub__res-row', `mt-hub__res-row--${kind}`)}>
      <Icon name={kind} size={22} />
      <span className="mt-hub__res-text">
        <span className="mt-hub__res-name">{resourceName(kind)}</span>
        <span className="mt-faint mt-small">{t(`hub.resource.${kind}`)}</span>
      </span>
      <span className="mt-hub__res-amount num">{formatNumber(amount)}</span>
    </li>
  );
}

/** Nút hành động của thẻ hướng dẫn (bước reward = lệnh, còn lại = liên kết) kèm lỗi nghiệp vụ ngay trên nút. */
function TutorialAction({ card, primary }: { card: TutorialCardInfo; primary: boolean }): ReactElement | null {
  const content = useContentIndex();
  const game = useGame();
  const busy = usePending('tutorialRewardSeen');
  const [error, setError] = useState<string | null>(null);
  const heroes = card.heroIds.map((id) => content.heroes[id]).filter((hero) => hero !== undefined);
  const firstName = heroes[0] ? t(heroes[0].nameKey) : '';
  const noName = card.step === 'recruit' && !firstName;
  const actionKey = noName ? 'hub.card.recruit.actionNoName' : `hub.card.${card.step}.action`;
  const variant = primary ? 'primary' : 'secondary';
  const size = primary ? 'lg' : 'sm';
  const pulse = primary ? 'mt-pulse' : undefined;

  const confirmSeen = async (): Promise<void> => {
    setError(null);
    const result = await game.commands.tutorialRewardSeen();
    // Lỗi thử-lại-được đã có toast của nền tảng.
    if (!result.ok && !isRetryable(result.code)) setError(errorText(result.code));
  };

  return (
    <>
      {error ? <InlineError message={error} /> : null}
      {card.step === 'reward' ? (
        <ObjButton
          variant={variant}
          size={size}
          icon="gift"
          className={pulse}
          busy={busy}
          onClick={() => void confirmSeen()}
          data-testid="hub-tutorial-action"
        >
          {t('hub.card.reward.action')}
        </ObjButton>
      ) : card.route ? (
        <ObjLink
          to={card.route}
          variant={variant}
          size={size}
          icon="forward"
          className={pulse}
          data-testid="hub-tutorial-action"
        >
          {t(actionKey, { name: firstName })}
        </ObjLink>
      ) : null}
    </>
  );
}

function TutorialPrimary({ card }: { card: TutorialCardInfo }): ReactElement {
  const content = useContentIndex();
  const mentorId = useMentorId();
  const heroes = card.heroIds.map((id) => content.heroes[id]).filter((hero) => hero !== undefined);
  const firstName = heroes[0] ? t(heroes[0].nameKey) : '';
  const stage = tutorialStage(content);
  // Bước recruit mà không có tên nhân vật: dùng câu dự phòng không nêu tên.
  const noName = card.step === 'recruit' && !firstName;
  const bodyKey = noName ? 'hub.card.recruit.bodyNoName' : `hub.card.${card.step}.body`;

  return (
    <div className="mt-stack" data-testid="hub-tutorial-card" data-step={card.step}>
      <div className="mt-hub__speaker" data-testid="hub-tutorial-speaker" data-mentor={mentorId}>
        <Portrait defId={mentorId} size="md" />
        <span className="mt-hub__speaker-name">{t(`mentor.${mentorId}.name`)}</span>
      </div>
      <p className="mt-hub__objective-name">{t(`hub.card.${card.step}.title`)}</p>
      <p>{t(bodyKey, { name: firstName })}</p>

      {card.step === 'reward' && stage ? (
        <div className="mt-stack">
          {/* Nhân vật mới đã có thẻ riêng bên dưới → bỏ dòng "Nhân vật mới" trong danh sách thưởng. */}
          <RewardList reward={{ ...stage.firstClearReward, unlockHeroes: [] }} />
          {heroes.map((hero) => (
            <article key={hero.id} className="mt-hub__hero">
              <Portrait defId={hero.id} size="lg" />
              <div className="mt-hub__hero-text">
                <h3 className="mt-hub__hero-name">{t(hero.nameKey)}</h3>
                <p className="dim mt-small">{t(hero.titleKey)}</p>
                <RoleBadge role={hero.role} />
                <p className="mt-small">{t(hero.loreKey)}</p>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {card.step === 'recruit'
        ? heroes.map((hero) => (
            <div key={hero.id} className="mt-hub__hero mt-hub__hero--compact">
              <Portrait defId={hero.id} size="md" />
              <div className="mt-hub__hero-text">
                <span className="mt-hub__hero-name">{t(hero.nameKey)}</span>
                <span className="mt-row">
                  <IconTag icon="star" tone="amber">
                    {t('common.new')}
                  </IconTag>
                  <RoleBadge role={hero.role} />
                </span>
              </div>
            </div>
          ))
        : null}

      <div className="mt-hub__cta mt-stack">
        <TutorialAction card={card} primary />
      </div>
    </div>
  );
}

/** Dòng "Việc khác" của thẻ hướng dẫn: giữ testid thẻ / người nói / hành động. */
function TutorialOther({ card }: { card: TutorialCardInfo }): ReactElement {
  const mentorId = useMentorId();
  return (
    <li className="mt-hub__other mt-hub__other--tutorial" data-testid="hub-tutorial-card" data-step={card.step}>
      <span className="mt-hub__other-speaker" data-testid="hub-tutorial-speaker" data-mentor={mentorId}>
        <Portrait defId={mentorId} size="sm" />
        <span className="visually-hidden">{t(`mentor.${mentorId}.name`)}</span>
      </span>
      <span className="mt-hub__other-text">{t(`hub.other.tutorial.${card.step}`)}</span>
      <span className="mt-hub__other-action">
        <TutorialAction card={card} primary={false} />
      </span>
    </li>
  );
}
