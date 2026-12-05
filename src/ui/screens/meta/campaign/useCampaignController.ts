/**
 * Logic DUY NHẤT của màn Hải đồ chiến dịch: dữ liệu route/hồ sơ, mô hình từng vùng biển (trạng thái,
 * khoá, truyện, phím di chuyển giữa các màn), mô hình chi tiết một màn (khoá, đội, thưởng, đóng/Esc,
 * chuyển focus) và nhãn trợ năng của nút màn. Cả màn cũ (`CampaignScreen` + `StageDetail`, điện thoại/dọc)
 * lẫn cảnh sân khấu (`CampaignScene`, ngang) dùng chung; hai bên chỉ khác phần VẼ.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import type { StageDef, ZoneDef } from '../../../../contracts/content';
import { navigate, t, useContentIndex, useProfileView, useRoute } from '../_shared/platform';
import type { ContentIndex } from '../_shared/platform';
import { stageCode } from '../_shared/text';
import { lockTargetStage, stageLockReason, zoneLockReason } from '../_shared/unlock';
import type { LockReason } from '../_shared/unlock';
import { stageBoss, stageClears, stageNodeState, teamLevelCheck, zoneCount, zoneState } from './logic';
import type { StageNodeState, TeamLevelCheck, ZoneState } from './logic';

/* ───────── dữ liệu chung của màn ───────── */

export function useCampaignData() {
  const route = useRoute();
  const content = useContentIndex();
  const view = useProfileView();
  const { profile, derived } = view;
  const selectedId = route.name === 'campaign' ? route.stageId : undefined;
  const selected: StageDef | undefined = selectedId ? content.stages[selectedId] : undefined;
  const zones = [...content.catalog.zones].sort((a, b) => a.index - b.index);
  const nextDef = derived.nextStageId ? content.stages[derived.nextStageId] : undefined;
  return { route, content, view, profile, derived, selectedId, selected, zones, nextDef };
}

/** Nhãn trợ năng của nút một màn: "Màn {code}: {name} — {state}" (+ Boss, + Kế tiếp). */
export function stageNodeLabel(content: ContentIndex, stage: StageDef, state: StageNodeState, isNext: boolean): string {
  return [
    t('campaign.stage.aria', { code: stageCode(content, stage), name: t(stage.nameKey), state: t(`campaign.stage.state.${state}`) }),
    stage.isBoss ? t('common.boss') : null,
    isNext ? t('campaign.stage.next') : null,
  ]
    .filter(Boolean)
    .join(t('campaign.list.sep'));
}

/* ───────── một vùng biển ───────── */

/** Truyện dài hơn ngưỡng này thì cắt gọn và có nút "Đọc thêm". */
export const STORY_CLAMP_CHARS = 140;

export interface ZoneModel<E extends HTMLElement> {
  state: ZoneState;
  cleared: number;
  total: number;
  lockReason: LockReason | null;
  lockTarget: string | null;
  lockTargetDef: StageDef | undefined;
  boss: ContentIndex['enemies'][string] | undefined;
  nodeStates: StageNodeState[];
  storyText: string;
  longStory: boolean;
  expanded: boolean;
  toggleExpanded: () => void;
  /** Chỉ số nút có `tabIndex=0` (roving). */
  tabStop: number;
  setActive: (index: number) => void;
  routeRef: RefObject<E | null>;
  onRouteKey: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * Mô hình một vùng biển. `nodeSelector` chọn các nút màn trong `routeRef` để ←/→ di chuyển focus giữa chúng.
 */
export function useZoneModel<E extends HTMLElement>(
  zone: ZoneDef,
  selectedId: string | undefined,
  nodeSelector: string,
): ZoneModel<E> {
  const content = useContentIndex();
  const view = useProfileView();
  const { profile, derived } = view;
  const state = zoneState(zone, derived, profile);
  const { cleared, total } = zoneCount(zone, profile);
  const lockReason = state === 'locked' ? zoneLockReason(zone.id, content, view) ?? { kind: 'server' as const } : null;
  const lockTarget = lockReason ? lockTargetStage(lockReason, view) : null;
  const lockTargetDef = lockTarget ? content.stages[lockTarget] : undefined;
  const boss = content.enemies[zone.bossId];
  const nodeStates: StageNodeState[] = zone.stageIds.map((id) => stageNodeState(id, derived, profile));
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(-1);
  const routeRef = useRef<E>(null);
  const selIdx = selectedId ? (zone.stageIds as readonly string[]).indexOf(selectedId) : -1;
  const tabStop = active >= 0 ? active : selIdx >= 0 ? selIdx : 0;
  const storyText = t(zone.storyIntroKey);
  const longStory = storyText.length > STORY_CLAMP_CHARS;

  const onRouteKey = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const nodes = Array.from(routeRef.current?.querySelectorAll<HTMLElement>(nodeSelector) ?? []);
    const at = nodes.findIndex((n) => n === document.activeElement);
    if (at < 0) return;
    const to = at + (event.key === 'ArrowRight' ? 1 : -1);
    const target = nodes[to];
    if (!target) return;
    event.preventDefault();
    target.focus();
  };

  return {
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
    toggleExpanded: () => setExpanded((v) => !v),
    tabStop,
    setActive,
    routeRef,
    onRouteKey,
  };
}

/* ───────── chi tiết một màn ───────── */

/**
 * Mô hình chi tiết một màn. `focusTitle`: đổi màn thì chuyển focus tới tiêu đề chi tiết (≥ 768; ở mobile bảng trượt
 * tự lo focus). Effect của `App` (cha) chạy SAU effect của con và đưa focus về nội dung chính, nên việc của ta
 * phải được hoãn tới sau đó (rAF lồng setTimeout) và huỷ khi dọn dẹp.
 */
export function useStageDetailModel(stage: StageDef, focusTitle: boolean) {
  const content = useContentIndex();
  const view = useProfileView();
  const { profile, derived } = view;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const lockId = useId();

  useEffect(() => {
    if (!focusTitle) return undefined;
    let timer: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        titleRef.current?.focus({ preventScroll: true });
      }, 0);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [stage.id, focusTitle]);

  const zone = content.zones[stage.zoneId];
  const state = stageNodeState(stage.id, derived, profile);
  const code = stageCode(content, stage);
  const clears = stageClears(stage.id, profile);
  const progress = profile.stages[stage.id];
  const boss = stage.isBoss ? stageBoss(stage, zone, content.enemies) : undefined;
  const summonIds = [...new Set((stage.summons ?? []).flatMap((s) => (s.enemyId ? [s.enemyId] : [])))];
  const lockReason: LockReason | null =
    state === 'locked' ? stageLockReason(stage.id, content, view) ?? { kind: 'server' as const } : null;
  const lockTarget = lockReason ? lockTargetStage(lockReason, view) : null;
  const lockTargetDef = lockTarget && lockTarget !== stage.id ? content.stages[lockTarget] : undefined;
  const team: TeamLevelCheck = teamLevelCheck(profile.formations.campaign, profile.roster, stage.recommendedLevel);
  const firstClaimed = profile.claimedTx.includes(`stage:${stage.id}:first`);

  const closeDetail = (): void => {
    navigate({ name: 'campaign' }, { replace: true });
    window.setTimeout(() => {
      document.querySelector<HTMLElement>(`[data-testid="stage-node-${stage.id}"]`)?.focus({ preventScroll: true });
    }, 0);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeDetail();
    }
  };

  return {
    content,
    profile,
    zone,
    state,
    code,
    clears,
    progress,
    boss,
    summonIds,
    lockReason,
    lockTarget,
    lockTargetDef,
    team,
    firstClaimed,
    titleRef,
    lockId,
    closeDetail,
    onKeyDown,
  };
}

/* ───────── vùng biển đang xem (chỉ cảnh sân khấu) ───────── */

/**
 * Vùng biển đang vẽ trên hải đồ của cảnh: theo màn đang chọn (đổi màn sang vùng khác thì đổi theo), người chơi
 * bấm thẻ vùng thì chuyển (không đổi route); chưa chọn gì thì vùng của màn kế tiếp, không có thì vùng mở cuối cùng.
 */
export function useActiveZone(
  zones: readonly ZoneDef[],
  selected: StageDef | undefined,
  nextDef: StageDef | undefined,
  stateOf: (zone: ZoneDef) => ZoneState,
): { activeZone: ZoneDef | undefined; pickZone: (zoneId: string) => void } {
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const selectedZoneId = selected?.zoneId;
  useEffect(() => {
    if (selectedZoneId) setPicked(selectedZoneId);
  }, [selectedZoneId]);
  const fallback =
    (nextDef ? zones.find((z) => z.id === nextDef.zoneId) : undefined) ??
    [...zones].reverse().find((z) => stateOf(z) !== 'locked') ??
    zones[0];
  const wanted = picked ?? selectedZoneId;
  const activeZone = zones.find((z) => z.id === wanted) ?? fallback;
  const pickZone = (zoneId: string): void => {
    // Chọn vùng khác vùng của màn đang mở: bỏ chọn màn (về #/campaign) để khung chi tiết khớp hải đồ đang xem.
    if (selected && selected.zoneId !== zoneId) navigate({ name: 'campaign' }, { replace: true });
    setPicked(zoneId);
  };
  return { activeZone, pickZone };
}
