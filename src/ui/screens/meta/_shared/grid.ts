/**
 * Hình học lưới 2 hàng × 3 cột (chỉ để VẼ): slot = row * 3 + col; hàng 0 = tuyến trước.
 * Không chứa luật trận.
 */
import type { Side, Slot } from '../../../../contracts/battle';

export const ALL_SLOTS: readonly Slot[] = [0, 1, 2, 3, 4, 5];
export const FRONT_SLOTS: readonly Slot[] = [0, 1, 2];
export const BACK_SLOTS: readonly Slot[] = [3, 4, 5];

export type GridRow = 'front' | 'back';

export function rowOf(slot: Slot): GridRow {
  return slot < 3 ? 'front' : 'back';
}

/** Cột 0..2. */
export function colOf(slot: Slot): 0 | 1 | 2 {
  return (slot % 3) as 0 | 1 | 2;
}

export function slotAt(row: GridRow, col: number): Slot {
  return ((row === 'front' ? 0 : 3) + col) as Slot;
}

export function isSlot(value: number): value is Slot {
  return Number.isInteger(value) && value >= 0 && value <= 5;
}

/**
 * Thứ tự vẽ các hàng từ trên xuống cho lưới chỉ-xem. Hai lưới xếp dọc quay mặt vào nhau: phe
 * địch ở trên vẽ tuyến SAU trước (tuyến trước sát đường giữa), phe ta vẽ tuyến TRƯỚC trước.
 */
export function displayRows(side: Side): readonly [readonly Slot[], readonly Slot[]] {
  return side === 'enemy' ? [BACK_SLOTS, FRONT_SLOTS] : [FRONT_SLOTS, BACK_SLOTS];
}
