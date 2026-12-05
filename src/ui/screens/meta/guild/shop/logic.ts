/**
 * Hàm THUẦN của tab CỬA HÀNG (docs/DAC-TA-BANG-HOI.md 2.11, 6.4): lý do khoá món, nội dung món, món chọn sẵn.
 */
export type OfferState = 'available' | 'short' | 'soldOut' | 'locked';

/** Trạng thái món theo thứ tự server kiểm: khoá cấp → hết hạn mức → thiếu điểm → mua được. */
export function offerState(
  offer: { requiredLevel: number; weeklyLimit: number; costContribution: number },
  bought: number,
  guildLevel: number,
  points: number,
): OfferState {
  if (guildLevel < offer.requiredLevel) return 'locked';
  if (bought >= offer.weeklyLimit) return 'soldOut';
  if (points < offer.costContribution) return 'short';
  return 'available';
}

/** Số lượt đổi còn lại trong tuần (không âm). */
export function offerLeft(weeklyLimit: number, bought: number): number {
  return Math.max(0, weeklyLimit - bought);
}

/** Món chọn sẵn: món mua được đầu tiên; không có → món đầu; danh sách rỗng → null. */
export function defaultOfferId(rows: readonly { id: string; state: OfferState }[]): string | null {
  return (rows.find((r) => r.state === 'available') ?? rows[0])?.id ?? null;
}

/** Biểu tượng lớn của món theo phần thưởng: Hải Lệnh nếu có, ngược lại Đồng Vàng. */
export function offerIcon(reward: { materials: number; tokens: number }): 'materials' | 'tokens' {
  return reward.tokens > 0 && reward.materials <= 0 ? 'tokens' : 'materials';
}
