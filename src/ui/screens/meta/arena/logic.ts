/** Logic thuần của màn Đấu trường: chỉ đọc hồ sơ/bảng xếp hạng do server gửi. */
import type { LadderEntry } from '../../../../contracts/api';
import type { Slot } from '../../../../contracts/battle';
import type { ArenaBotDef } from '../../../../contracts/content';
import type { ArenaRecord, FormationSlots } from '../../../../contracts/profile';

export interface BotRecord {
  wins: number;
  losses: number;
  draws: number;
}

/** Chiến tích với một bot (chưa đấu → 0/0/0). */
export function botRecord(arena: Pick<ArenaRecord, 'bots'>, botId: string): BotRecord {
  const r = arena.bots?.[botId];
  return { wins: r?.wins ?? 0, losses: r?.losses ?? 0, draws: r?.draws ?? 0 };
}

export function isBeaten(arena: Pick<ArenaRecord, 'bots'>, botId: string): boolean {
  return botRecord(arena, botId).wins > 0;
}

export function playerEntry(ladder: readonly LadderEntry[]): LadderEntry | null {
  return ladder.find((e) => e.isPlayer) ?? null;
}

export interface LadderRow {
  id: string;
  rank: number;
  /** Khoá i18n tên bot; null với người chơi. */
  nameKey: string | null;
  name: string | null;
  rating: number;
  wins: number;
  losses: number;
  isPlayer: boolean;
}

/** Hàng bảng xếp hạng, sắp theo hạng; tên người chơi = username. */
export function ladderRows(ladder: readonly LadderEntry[], username: string): LadderRow[] {
  return [...ladder]
    .sort((a, b) => a.rank - b.rank)
    .map((e) => ({
      id: e.id,
      rank: e.rank,
      nameKey: e.nameKey ?? null,
      name: e.nameKey ? null : username,
      rating: e.rating,
      wins: e.wins,
      losses: e.losses,
      isPlayer: e.isPlayer,
    }));
}

export interface BotTeamUnit {
  slot: Slot;
  defId: string;
  level: number;
}

/** Đội của bot theo thứ tự ô (hàng trước trước). */
export function botTeamUnits(bot: Pick<ArenaBotDef, 'team'>): BotTeamUnit[] {
  return [...bot.team]
    .sort((a, b) => a.slot - b.slot)
    .map((m) => ({ slot: m.slot, defId: m.heroId, level: m.level }));
}

/** Thưởng thắng lần đầu đã nhận chưa (theo nhật ký `claimedTx` của hồ sơ). */
export function firstWinClaimed(claimedTx: readonly string[], botId: string): boolean {
  return claimedTx.includes(`arena:${botId}:first`);
}

export interface ArenaTeamUnit {
  slot: Slot;
  defId: string;
  level: number;
}

/** Đội đấu băng của người chơi: ô có nhân vật + cấp từ roster (thiếu roster → cấp 1). */
export function arenaTeamUnits(
  formation: FormationSlots | readonly (string | null)[] | null | undefined,
  roster: Readonly<Record<string, { level: number } | undefined>>,
): ArenaTeamUnit[] {
  const units: ArenaTeamUnit[] = [];
  (formation ?? []).forEach((heroId, index) => {
    if (!heroId || index < 0 || index > 5) return;
    units.push({ slot: index as Slot, defId: heroId, level: roster[heroId]?.level ?? 1 });
  });
  return units;
}

/** Băng đầu tiên CHƯA thắng; không có thì băng đầu tiên; không có băng nào → null. */
export function firstUnbeatenBot<T extends Pick<ArenaBotDef, 'id'>>(
  bots: readonly T[],
  arena: Pick<ArenaRecord, 'bots'>,
): T | null {
  return bots.find((bot) => !isBeaten(arena, bot.id)) ?? bots[0] ?? null;
}

export type StandingRelation = 'above' | 'below' | 'unknown';

export interface BotStanding {
  rank: number;
  /** Băng đứng trên hay dưới người chơi (hạng nhỏ hơn = đứng trên). */
  relation: StandingRelation;
}

/** Hạng của một băng trong bảng xếp hạng; không có mục → null. */
export function botStanding(ladder: readonly LadderEntry[], botId: string): BotStanding | null {
  const entry = ladder.find((e) => e.id === botId && !e.isPlayer);
  if (!entry) return null;
  const me = playerEntry(ladder);
  const relation: StandingRelation = !me ? 'unknown' : entry.rank < me.rank ? 'above' : 'below';
  return { rank: entry.rank, relation };
}

/** Số màn đã qua / tổng số màn của chiến dịch. */
export function campaignProgress(
  stageIds: readonly string[],
  stages: Readonly<Record<string, { clears?: number } | undefined>>,
): { cleared: number; total: number } {
  return { cleared: stageIds.filter((id) => (stages[id]?.clears ?? 0) > 0).length, total: stageIds.length };
}

/**
 * Băng chọn sẵn: băng CHƯA thắng có điểm gần điểm của người chơi nhất (hoà → băng đứng trước trong
 * danh sách); không còn băng chưa thắng thì băng đầu; không có băng → null.
 */
export function initialBotId<T extends Pick<ArenaBotDef, 'id' | 'rating'>>(
  bots: readonly T[],
  arena: Pick<ArenaRecord, 'bots'>,
  myRating: number,
): string | null {
  let best: T | null = null;
  for (const bot of bots) {
    if (isBeaten(arena, bot.id)) continue;
    if (best === null || Math.abs(bot.rating - myRating) < Math.abs(best.rating - myRating)) best = bot;
  }
  return (best ?? bots[0])?.id ?? null;
}

export type RatingGap = { kind: 'above' | 'below'; points: number } | { kind: 'even'; points: 0 };

/** Chênh điểm băng so với người chơi: băng hơn ('above'), kém ('below') hoặc ngang. */
export function ratingGap(botRating: number, myRating: number): RatingGap {
  const diff = Math.round(botRating - myRating);
  if (diff > 0) return { kind: 'above', points: diff };
  if (diff < 0) return { kind: 'below', points: -diff };
  return { kind: 'even', points: 0 };
}

/** Mục kế/trước trong danh sách (kẹp hai đầu); `from` không có → mục đầu. */
export function stepIndex(count: number, from: number, delta: 1 | -1): number {
  if (count <= 0) return -1;
  if (from < 0) return 0;
  return Math.max(0, Math.min(count - 1, from + delta));
}
