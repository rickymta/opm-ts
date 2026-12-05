/**
 * Định dạng số / thưởng / số liệu — hàm thuần, không phụ thuộc React hay i18n.
 */
import type { BattleStats, Side, SideBattleStats } from '../../../../contracts/battle';
import { HERO_IDS } from '../../../../contracts/content';
import type { HeroId, Reward } from '../../../../contracts/content';
import type { GrantedReward, ProfileStats } from '../../../../contracts/profile';

/** Số nguyên có dấu chấm ngăn hàng nghìn kiểu Việt: 12345 → "12.345". */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `−${digits}` : digits;
}

/** Có dấu rõ ràng: +12 / −5 / ±0. */
export function formatSigned(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '±0';
  return rounded > 0 ? `+${formatNumber(rounded)}` : formatNumber(rounded);
}

/** Phần trăm nguyên 0..100 của part/total (total ≤ 0 → 0). */
export function percentOf(part: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((part / total) * 100)));
}

export type RewardPart =
  | { kind: 'materials'; amount: number }
  | { kind: 'tokens'; amount: number }
  | { kind: 'hero'; heroId: HeroId };

/** Tách một `Reward` thành từng dòng hiển thị; bỏ dòng có lượng 0. */
export function rewardParts(reward: Reward | null | undefined): RewardPart[] {
  if (!reward) return [];
  const parts: RewardPart[] = [];
  if (reward.materials > 0) parts.push({ kind: 'materials', amount: reward.materials });
  if (reward.tokens > 0) parts.push({ kind: 'tokens', amount: reward.tokens });
  for (const heroId of reward.unlockHeroes ?? []) parts.push({ kind: 'hero', heroId });
  return parts;
}

export function isEmptyReward(reward: Reward | null | undefined): boolean {
  return rewardParts(reward).length === 0;
}

/** Cộng dồn mọi dòng thưởng đã cấp của một trận (nhân vật không trùng, giữ thứ tự xuất hiện). */
export function sumGranted(granted: readonly GrantedReward[]): Reward {
  const total: Reward = { materials: 0, tokens: 0, unlockHeroes: [] };
  for (const line of granted) {
    total.materials += line.reward.materials;
    total.tokens += line.reward.tokens;
    for (const heroId of line.reward.unlockHeroes ?? []) {
      if (!total.unlockHeroes.includes(heroId)) total.unlockHeroes.push(heroId);
    }
  }
  return total;
}

export type SideStatKey = 'damageDealt' | 'healingDone' | 'shieldGiven' | 'energyWasted' | 'unitsLost';

export const SIDE_STAT_KEYS: readonly SideStatKey[] = [
  'damageDealt',
  'healingDone',
  'shieldGiven',
  'energyWasted',
  'unitsLost',
];

export interface SideStatRow {
  key: SideStatKey;
  ally: number;
  enemy: number;
}

function sideValue(stats: SideBattleStats | undefined, key: SideStatKey): number {
  const value = stats?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Các số liệu chính của hai phe cho bảng kết quả (thiếu dữ liệu → 0). */
export function sideStatRows(stats: BattleStats | null | undefined): SideStatRow[] {
  const sides: Partial<Record<Side, SideBattleStats>> = stats?.sides ?? {};
  return SIDE_STAT_KEYS.map((key) => ({
    key,
    ally: sideValue(sides.ally, key),
    enemy: sideValue(sides.enemy, key),
  }));
}

/** Nhân vật ra trận nhiều nhất; hoà → theo thứ tự `HERO_IDS`. null khi chưa có trận nào. */
export function mostUsedHero(
  usage: ProfileStats['heroUsage'] | null | undefined,
): { heroId: HeroId; count: number } | null {
  let best: { heroId: HeroId; count: number } | null = null;
  for (const heroId of HERO_IDS) {
    const count = usage?.[heroId] ?? 0;
    if (count > 0 && (best === null || count > best.count)) best = { heroId, count };
  }
  return best;
}

/** Tỷ lệ thắng nguyên 0..100 trên tổng số trận đã phân định (thắng + thua + hoà). */
export function winRate(wins: number, losses: number, draws: number): number {
  return percentOf(wins, wins + losses + draws);
}
