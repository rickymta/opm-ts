/**
 * Hàm THUẦN của tab BOSS BANG (docs/DAC-TA-BANG-HOI.md 2.9, 6.4): phần máu, lý do khoá nút đánh, đội ra trận, hộ vệ hai bên, khoảnh khắc boss gục.
 */
import type { Slot } from '../../../../../contracts/battle';

/** Phần máu còn lại (0–1), kẹp; 0 khi `max` không hợp lệ. */
export function hpFraction(left: number, max: number): number {
  if (!(max > 0)) return 0;
  return Math.max(0, Math.min(1, left / max));
}

/** Dưới 25 % máu → thanh chuyển san hô (đặc tả 6.1). */
export function isHpLow(left: number, max: number): boolean {
  return max > 0 && hpFraction(left, max) < 0.25;
}

export type RaidBlock = 'noRaids' | 'needTeam';

/** Lý do khoá nút "Ra khơi đánh boss" theo thứ tự đặc tả: hết lượt → chưa có đội; null = đánh được. */
export function raidBlock(raidsLeft: number, teamSize: number): RaidBlock | null {
  if (raidsLeft <= 0) return 'noRaids';
  if (teamSize <= 0) return 'needTeam';
  return null;
}

export interface TeamUnit {
  slot: Slot;
  defId: string;
  level: number;
}

/** Đội chiến dịch (mảng 6 ô theo slot) → các đơn vị để vẽ lưới thu nhỏ; ô trống hoặc thuỷ thủ không còn trong hồ sơ bị bỏ. */
export function teamUnits(
  slots: readonly (string | null)[],
  roster: Readonly<Record<string, { level: number } | undefined>>,
): TeamUnit[] {
  const out: TeamUnit[] = [];
  slots.forEach((heroId, index) => {
    if (!heroId) return;
    const entry = roster[heroId];
    if (!entry) return;
    out.push({ slot: index as Slot, defId: heroId, level: entry.level });
  });
  return out;
}

export interface EscortLike {
  enemyId: string;
  slot: number;
}

/**
 * Chia hộ vệ ra hai bên boss: xếp theo slot, nửa đầu bên trái, nửa sau bên phải; mỗi bên tối đa `perSide` (mặc định 2).
 * Boss ở giữa nên số lẻ dồn về bên trái.
 */
export function splitEscorts<T extends EscortLike>(escorts: readonly T[], perSide = 2): { left: T[]; right: T[] } {
  const sorted = [...escorts].sort((a, b) => a.slot - b.slot);
  const half = Math.ceil(sorted.length / 2);
  return { left: sorted.slice(0, half).slice(0, perSide), right: sorted.slice(half).slice(0, perSide) };
}

/** Boss đổi (id khác lần trước, lần trước có thật) = có boss vừa gục và boss mới xuất hiện. */
export function bossReplaced(prevId: string | null, nextId: string): boolean {
  return prevId !== null && prevId !== nextId;
}
