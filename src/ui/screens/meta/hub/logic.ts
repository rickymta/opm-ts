/**
 * Logic thuần của màn Tổng quan trạm: chỉ ĐỌC dữ liệu server gửi (ProfileView + nội dung),
 * không tự tính luật mở khoá hay thưởng.
 */
import type { ProfileView } from '../../../../contracts/api';
import type { Slot } from '../../../../contracts/battle';
import type { HeroId, StageDef, ZoneDef } from '../../../../contracts/content';
import type { FormationSlots, Profile, TutorialStep } from '../../../../contracts/profile';
import type { ContentIndex } from '../../../../state/types';
import type { Route } from '../../../../app/route';
import type { MiniGridUnit } from '../_shared/ui';

/** Màn hướng dẫn: màn có `tutorial === true`, không có thì màn đầu chiến dịch. */
export function tutorialStage(content: ContentIndex): StageDef | null {
  const stages = content.catalog.stages;
  return stages.find((stage) => stage.tutorial === true) ?? stages[0] ?? null;
}

export interface TutorialCardInfo {
  step: Exclude<TutorialStep, 'done'>;
  /** Nhân vật mới cần giới thiệu / đưa vào đội (bước reward, recruit). */
  heroIds: HeroId[];
  /** Màn liên quan (màn hướng dẫn hoặc màn kế). */
  stageId: string | null;
  /** Route đích của điều khiển chính; null khi điều khiển là lệnh (bước reward). */
  route: Route | null;
}

/** Bước hướng dẫn dẫn tới màn bố trí đội / xuất kích (sẽ bị `battleInProgress` khi còn trận dở). */
function leadsToDeploy(step: TutorialStep): boolean {
  return step === 'battle' || step === 'recruit' || step === 'nextBattle';
}

/**
 * Mô tả thẻ hướng dẫn theo bước; `done` → null (không hiện thẻ).
 * Đang có trận dở (`activeBattleId`) thì bước dẫn tới bố trí đội bị ẩn — bảng "Tiếp tục trận dở" đã đủ.
 */
export function tutorialCard(view: ProfileView, content: ContentIndex): TutorialCardInfo | null {
  const step = view.profile.tutorial;
  if (step === 'done') return null;
  if (view.activeBattleId != null && leadsToDeploy(step)) return null;
  const first = tutorialStage(content);
  const next = view.derived.nextStageId;
  const heroIds = [...(first?.firstClearReward.unlockHeroes ?? [])];
  const formationStageId = next ?? first?.id ?? null;
  const toFormation: Route = formationStageId
    ? { name: 'formation', mode: 'stage', contentId: formationStageId }
    : { name: 'campaign' };
  switch (step) {
    case 'battle':
      return { step, heroIds: [], stageId: formationStageId, route: toFormation };
    case 'reward':
      return { step, heroIds, stageId: first?.id ?? null, route: null };
    case 'recruit':
      return { step, heroIds, stageId: formationStageId, route: toFormation };
    case 'levelUp':
      return { step, heroIds: [], stageId: null, route: { name: 'roster' } };
    case 'nextBattle':
      return {
        step,
        heroIds: [],
        stageId: next,
        route: next ? { name: 'campaign', stageId: next } : { name: 'campaign' },
      };
  }
}

export type ZoneStatus = 'locked' | 'open' | 'cleared';

export interface ZoneSummary {
  zoneId: string;
  nameKey: string;
  index: number;
  cleared: number;
  total: number;
  status: ZoneStatus;
  /** Màn nên dẫn tới khi bấm khu; null khi khu khoá / không có màn. */
  targetStageId: string | null;
}

/** Tóm tắt từng khu theo `index`: số màn đã qua / tổng và trạng thái. */
export function zoneSummaries(content: ContentIndex, view: ProfileView): ZoneSummary[] {
  const zones: ZoneDef[] = [...content.catalog.zones].sort((a, b) => a.index - b.index);
  return zones.map((zone) => {
    const total = zone.stageIds.length;
    const cleared = zone.stageIds.filter((id) => (view.profile.stages[id]?.clears ?? 0) > 0).length;
    const unlocked = view.derived.unlockedZoneIds.includes(zone.id);
    const status: ZoneStatus = !unlocked ? 'locked' : total > 0 && cleared >= total ? 'cleared' : 'open';
    const targetStageId = status === 'locked' ? null : zoneTargetStage(zone, content, view);
    return { zoneId: zone.id, nameKey: zone.nameKey, index: zone.index, cleared, total, status, targetStageId };
  });
}

/**
 * Màn đích của một khu: màn chưa qua đầu tiên có trong `unlockedStageIds`; khu đã giành hết (hoặc
 * không có màn nào mở mà chưa qua) → màn boss của khu (không có cờ boss thì màn cuối).
 */
export function zoneTargetStage(zone: ZoneDef, content: ContentIndex, view: ProfileView): string | null {
  const unlocked = view.derived.unlockedStageIds ?? [];
  const open = zone.stageIds.find(
    (id) => unlocked.includes(id) && (view.profile.stages[id]?.clears ?? 0) === 0,
  );
  if (open) return open;
  const bossId = zone.stageIds.find((id) => content.catalog.stages.find((s) => s.id === id)?.isBoss === true);
  return bossId ?? zone.stageIds[zone.stageIds.length - 1] ?? null;
}

/** Thử thách đang mở mà chưa qua lần nào (id). */
export function openChallengeIds(view: ProfileView): string[] {
  return (view.derived.unlockedChallengeIds ?? []).filter((id) => (view.profile.challenges?.[id]?.clears ?? 0) === 0);
}

/** Số nhân vật đủ điều kiện nâng cấp (theo server). */
export function levelUpReadyCount(view: ProfileView): number {
  return Object.values(view.derived.levelUp ?? {}).filter((info) => info?.ok === true).length;
}

export type AfterCampaign =
  | { kind: 'challenges'; count: number }
  | { kind: 'arena' }
  | { kind: 'none' };

/** Gợi ý việc kế tiếp khi chiến dịch đã xong: thử thách chưa qua → Đấu băng → không gì. */
export function afterCampaignSuggestion(view: ProfileView): AfterCampaign {
  const count = openChallengeIds(view).length;
  if (count > 0) return { kind: 'challenges', count };
  if (view.derived.arenaUnlocked) return { kind: 'arena' };
  return { kind: 'none' };
}

/** Đội hình (theo slot) → đơn vị cho `MiniGrid`; bỏ ô trống. */
export function formationUnits(slots: FormationSlots | readonly (HeroId | null)[], roster: Profile['roster']): MiniGridUnit[] {
  const units: MiniGridUnit[] = [];
  slots.forEach((heroId, index) => {
    if (!heroId || index < 0 || index > 5) return;
    units.push({ slot: index as Slot, defId: heroId, level: roster[heroId]?.level });
  });
  return units;
}

export type HubMainAction =
  | { kind: 'stage'; stageId: string }
  | { kind: 'ending'; seen: boolean }
  | { kind: 'none' };

/** Hành động chính của khối tiến độ: màn kế / tổng kết / không có. */
export function hubMainAction(view: ProfileView): HubMainAction {
  if (view.derived.nextStageId) return { kind: 'stage', stageId: view.derived.nextStageId };
  if (view.derived.campaignComplete) return { kind: 'ending', seen: view.profile.endingSeen };
  return { kind: 'none' };
}

/** Hồ sơ mới chưa xong mở đầu, chưa qua màn nào, không có trận dở → Tàu phải đẩy về intro. */
export function needsIntro(view: ProfileView): boolean {
  return (
    view.profile.onboarding !== 'done' &&
    view.derived.campaignProgress.cleared === 0 &&
    view.activeBattleId == null
  );
}

export type FactionPromptKind = 'choose' | 'greet';

/**
 * Thẻ nhắc chọn phe cho hồ sơ CŨ có tiến độ (không chặn chơi): chưa có phe → `choose`;
 * đã chọn phe nhưng chưa nghe lời chào → `greet`; còn lại → null.
 */
export function factionPrompt(view: ProfileView): FactionPromptKind | null {
  if (view.derived.campaignProgress.cleared === 0) return null;
  if (view.profile.onboarding === 'faction') return 'choose';
  if (view.profile.onboarding === 'mentor') return 'greet';
  return null;
}

// ── Cụm "Nhiệm vụ kế tiếp" (đặc tả 4.3) ─────────────────────────────────────────────
export type HubObjective =
  | { kind: 'battle' }
  | { kind: 'faction'; prompt: FactionPromptKind }
  | { kind: 'tutorial'; card: TutorialCardInfo }
  | { kind: 'stage'; stageId: string }
  | { kind: 'ending' }
  | { kind: 'suggestion'; suggestion: Exclude<AfterCampaign, { kind: 'none' }> };

/**
 * Các mục đang đúng điều kiện, theo thứ tự ưu tiên: trận dở → nhắc chọn phe → thẻ hướng dẫn →
 * màn kế → hồi kết (chưa xem) → gợi ý sau chiến dịch. Phần tử đầu là nhiệm vụ chính (nút primary),
 * các phần tử sau xuống "Việc khác". Rỗng khi không có gì để làm.
 */
export function hubObjectives(view: ProfileView, content: ContentIndex): HubObjective[] {
  const out: HubObjective[] = [];
  if (view.activeBattleId != null) out.push({ kind: 'battle' });
  const prompt = factionPrompt(view);
  if (prompt) out.push({ kind: 'faction', prompt });
  const card = tutorialCard(view, content);
  if (card) out.push({ kind: 'tutorial', card });
  const main = hubMainAction(view);
  if (main.kind === 'stage') out.push({ kind: 'stage', stageId: main.stageId });
  if (main.kind === 'ending') {
    if (!main.seen) out.push({ kind: 'ending' });
    else {
      const suggestion = afterCampaignSuggestion(view);
      if (suggestion.kind !== 'none') out.push({ kind: 'suggestion', suggestion });
    }
  }
  return out;
}

/** Đích nút "Bố trí đội": màn kế (nếu có) → màn bố trí; không có → danh sách thuỷ thủ. */
export function formationEditRoute(view: ProfileView): Route {
  const next = view.derived.nextStageId;
  return next ? { name: 'formation', mode: 'stage', contentId: next } : { name: 'roster' };
}

/** Số thuỷ thủ đã có / tổng số thuỷ thủ trong nội dung. */
export function rosterCounts(content: ContentIndex, view: ProfileView): { owned: number; total: number } {
  return { owned: Object.keys(view.profile.roster).length, total: Object.keys(content.heroes).length };
}
