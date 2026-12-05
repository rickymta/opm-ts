/** Logic thuần của màn Kết quả: dựng từ `BattleReport` do server gửi. */
import type { ProfileDerived } from '../../../../contracts/api';
import type { ArenaBotDef, ChallengeDef, StageDef } from '../../../../contracts/content';
import type { BattleReport, TutorialStep } from '../../../../contracts/profile';
import type { ContentIndex } from '../../../../state/types';
import type { IconName, Route } from '../_shared/platform';
import type { PreBattleSnapshot } from '../_shared/preBattle';

export interface OutcomeView {
  tone: 'ok' | 'danger' | 'amber';
  icon: IconName;
  titleKey: string;
}

export function outcomeView(report: BattleReport): OutcomeView {
  switch (report.result.outcome) {
    case 'victory':
      return { tone: 'ok', icon: 'check', titleKey: 'result.outcome.victory' };
    case 'defeat':
      return { tone: 'danger', icon: 'close', titleKey: 'result.outcome.defeat' };
    case 'draw':
      return { tone: 'amber', icon: 'minus', titleKey: 'result.outcome.draw' };
  }
}

/**
 * Màn kế sau khi thắng một màn chiến dịch: do SERVER tính (`derived.nextStageId` = màn chưa qua đầu tiên
 * đã mở). Không phải chế độ stage / không thắng / không có / trùng màn vừa đánh → null.
 */
export function nextStageAfter(report: BattleReport, derived: Pick<ProfileDerived, 'nextStageId'>): string | null {
  if (report.mode !== 'stage' || report.result.outcome !== 'victory') return null;
  const next = derived.nextStageId;
  if (!next || next === report.contentId) return null;
  return next;
}

export type PrimaryAction = 'ending' | 'next' | 'home' | 'replay';

/**
 * Nút chính của màn kết quả. `guided` = hồ sơ đang ở giữa luồng hướng dẫn (đã qua trận đầu
 * nhưng chưa `done`): thắng thì dẫn VỀ TRẠM để thẻ hướng dẫn (thưởng → người mới → nâng cấp) tiếp tục.
 */
export function primaryAction(report: BattleReport, nextStageId: string | null, guided = false): PrimaryAction {
  if (report.campaignJustCompleted) return 'ending';
  if (report.result.outcome === 'victory') return nextStageId && !guided ? 'next' : 'home';
  return 'replay';
}

/** Đang ở giữa luồng hướng dẫn sau trận đầu (`reward` / `recruit` / `levelUp`). */
export function isGuidedStep(tutorial: TutorialStep): boolean {
  return tutorial === 'reward' || tutorial === 'recruit' || tutorial === 'levelUp';
}

export type ContentTitle =
  | { kind: 'stage'; stage: StageDef }
  | { kind: 'challenge'; challenge: ChallengeDef }
  | { kind: 'bot'; bot: ArenaBotDef }
  | null;

/** Dữ liệu nội dung vừa đánh (không gọi `t`); không tìm thấy → null. */
export function contentTitle(report: BattleReport, content: ContentIndex): ContentTitle {
  switch (report.mode) {
    case 'stage': {
      const stage = content.stages[report.contentId];
      return stage ? { kind: 'stage', stage } : null;
    }
    case 'challenge': {
      const challenge = content.challenges[report.contentId];
      return challenge ? { kind: 'challenge', challenge } : null;
    }
    case 'arena': {
      const bot = content.bots[report.contentId];
      return bot ? { kind: 'bot', bot } : null;
    }
  }
}

/** Lý do không có thưởng, theo kết cục. */
export function noRewardReasonKey(report: BattleReport): string {
  if (report.forfeited) return 'result.noReward.forfeited';
  return `result.noReward.${report.result.outcome}`;
}

// ── Mốc mới (so bản chụp trước trận với hồ sơ hiện tại) ─────────────────────────────
export type MilestoneKind = 'zone' | 'contract' | 'challenge' | 'arena' | 'stage';
export interface Milestone {
  kind: MilestoneKind;
  id: string;
}
type MilestoneDerived = Pick<
  ProfileDerived,
  'unlockedZoneIds' | 'availableContractIds' | 'unlockedChallengeIds' | 'arenaUnlocked' | 'nextStageId'
>;

const MILESTONE_ICON: Record<MilestoneKind, IconName> = {
  zone: 'flag',
  contract: 'contracts',
  challenge: 'target',
  arena: 'arena',
  stage: 'campaign',
};
export function milestoneIcon(kind: MilestoneKind): IconName {
  return MILESTONE_ICON[kind];
}

/**
 * Mốc mới của trận vừa thắng. Có bản chụp `before`: so với `after` (= `derived` hiện tại).
 * Không có bản chụp (tải lại giữa trận…): chỉ suy từ dữ liệu tĩnh khi trận có thưởng `firstClear`
 * và KHÔNG BAO GIỜ đoán Đấu băng. Thua / hoà / bỏ cuộc → rỗng.
 */
export function milestonesFrom(
  before: PreBattleSnapshot | null,
  after: MilestoneDerived,
  report: BattleReport,
  content: ContentIndex,
): Milestone[] {
  if (report.result.outcome !== 'victory' || report.forfeited) return [];
  const out: Milestone[] = [];
  if (before) {
    for (const id of after.unlockedZoneIds) {
      if (!before.unlockedZoneIds.includes(id)) out.push({ kind: 'zone', id });
    }
    for (const id of after.availableContractIds) {
      if (!before.availableContractIds.includes(id)) out.push({ kind: 'contract', id });
    }
    for (const id of after.unlockedChallengeIds) {
      if (!before.unlockedChallengeIds.includes(id)) out.push({ kind: 'challenge', id });
    }
    if (!before.arenaUnlocked && after.arenaUnlocked) out.push({ kind: 'arena', id: 'arena' });
    const next = after.nextStageId;
    if (next && next !== before.nextStageId && next !== report.contentId) out.push({ kind: 'stage', id: next });
    return out;
  }
  if (report.mode !== 'stage' || !report.granted.some((line) => line.kind === 'firstClear')) return out;
  const stageId = report.contentId;
  for (const contract of Object.values(content.contracts)) {
    if (contract.requiresStageId === stageId && after.availableContractIds.includes(contract.id)) {
      out.push({ kind: 'contract', id: contract.id });
    }
  }
  for (const challenge of Object.values(content.challenges)) {
    if (challenge.requiresStageId === stageId && after.unlockedChallengeIds.includes(challenge.id)) {
      out.push({ kind: 'challenge', id: challenge.id });
    }
  }
  const zones = content.catalog.zones;
  const zone = zones.find((z) => z.stageIds[z.stageIds.length - 1] === stageId);
  const nextZone = zone ? zones.find((z) => z.index === zone.index + 1) : undefined;
  if (nextZone && after.unlockedZoneIds.includes(nextZone.id)) out.push({ kind: 'zone', id: nextZone.id });
  return out;
}

/** Nơi một mốc dẫn tới; null khi không dựng được (dữ liệu thiếu). */
export function milestoneRoute(m: Milestone, content: ContentIndex): Route | null {
  switch (m.kind) {
    case 'zone': {
      const first = content.zones[m.id]?.stageIds[0];
      return first ? { name: 'campaign', stageId: first } : { name: 'campaign' };
    }
    case 'contract':
    case 'challenge':
      return { name: 'contracts' };
    case 'arena':
      return { name: 'arena' };
    case 'stage':
      return { name: 'campaign', stageId: m.id };
  }
}

// ── Hạng đấu băng ───────────────────────────────────────────────────────────────────
export interface RankView {
  rank: number;
  total: number;
  /** Hạng trước trận, chỉ khi khác hạng hiện tại. */
  before: number | null;
}

export function rankView(ladder: ProfileDerived['ladder'], before: PreBattleSnapshot | null): RankView | null {
  const me = ladder.find((e) => e.isPlayer);
  if (!me) return null;
  const prev = before?.rank ?? null;
  return { rank: me.rank, total: ladder.length, before: prev !== null && prev !== me.rank ? prev : null };
}

/** Nút "chọn nội dung khác" sau trận arena / thử thách. */
export function backListTarget(mode: BattleReport['mode']): { route: Route; labelKey: string } | null {
  if (mode === 'arena') return { route: { name: 'arena' }, labelKey: 'result.backList.arena' };
  if (mode === 'challenge') return { route: { name: 'contracts' }, labelKey: 'result.backList.challenge' };
  return null;
}

export interface ActionPlan {
  primary: PrimaryAction;
  /** Nút phụ (secondary): "Về bến cảng" khi nút chính không phải nó. */
  secondaryHome: boolean;
  /** Nút ghost: đánh lại (khi nút chính không phải "Thử lại"/hồi kết) và về danh sách (arena/thử thách). */
  ghostReplay: boolean;
  ghostBackList: boolean;
}

/**
 * Kế hoạch dựng nút theo bảng 4.9: một nút chính + tối đa một nút phụ + các liên kết ghost.
 * Vừa xong chiến dịch: chỉ hồi kết + về bến cảng. Nút không được dựng thì không có trong DOM.
 */
export function actionPlan(report: BattleReport, nextStageId: string | null, guided: boolean): ActionPlan {
  const primary = primaryAction(report, nextStageId, guided);
  const ending = primary === 'ending';
  return {
    primary,
    secondaryHome: primary !== 'home',
    ghostReplay: !ending && primary !== 'replay',
    ghostBackList: !ending && backListTarget(report.mode) !== null,
  };
}
