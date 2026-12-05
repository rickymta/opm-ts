/**
 * Logic thuần của Trạm Tiếp Tế (không React). Chỉ dùng `derived.supply` + giờ server ước lượng
 * (`useServerNow`): công thức tích luỹ ở đây chỉ để đồng hồ CHẠY giữa hai lần server đẩy hồ sơ —
 * server luôn quyết định (docs/DAC-TA-TRAM-TIEP-TE.md mục 2.3 và 5.4).
 */
import type { SupplyDerived } from '../../../../contracts/api';
import { RETRYABLE_CODES } from '../../../../api/transport';
import type { ClientErrorCode } from '../../../../api/transport';
import { t } from '../../../../i18n';

export const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/**
 * Khối `derived.supply` của hồ sơ; null khi máy chủ không gửi (máy chủ cũ hơn tính năng). Cổng tương thích (`state/compat.ts`) đã chặn
 * trường hợp đó trước khi vẽ game; các hàm dưới đây vẫn "toàn phần" (thiếu khối → tính năng chưa sẵn sàng, không ném lỗi) như lớp phòng thủ thứ hai.
 */
export type MaybeSupply = SupplyDerived | null | undefined;

export function supplyOf(derived: { supply?: MaybeSupply }): SupplyDerived | null {
  return derived.supply ?? null;
}

/** Lượng trong kho tại nowMs (cùng công thức 2.3); khối thiếu → 0. */
export function storedAt(d: MaybeSupply, nowMs: number): number {
  if (!d || !d.unlocked) return 0;
  if (d.accrualStartAt === null) return d.capAmount;
  const start = Date.parse(d.accrualStartAt);
  if (!Number.isFinite(start)) return d.storedAmount;
  return Math.min(d.capAmount, Math.floor((d.ratePerHour * Math.max(0, nowMs - start)) / HOUR_MS));
}

/** 0..5 bậc thùng hàng: stored ≤ 0 → 0; stored ≥ cap → 5; ngược lại min(5, ceil(5·stored/cap)); cap ≤ 0 → 0. */
export function fillLevel(stored: number, cap: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (cap <= 0 || stored <= 0) return 0;
  if (stored >= cap) return 5;
  return Math.min(5, Math.ceil((5 * stored) / cap)) as 1 | 2 | 3 | 4 | 5;
}

/** ms tới lúc đầy; null nếu đã đầy / chưa mở / anchor null. */
export function msUntilFull(d: MaybeSupply, nowMs: number): number | null {
  if (!d || !d.unlocked || d.isFull || d.fullAt === null) return null;
  const at = Date.parse(d.fullAt);
  if (!Number.isFinite(at)) return null;
  return Math.max(0, at - nowMs);
}

/** Rương sẵn sàng: đã mở và (server nói còn rương, hoặc đồng hồ đã qua mốc rương mới). */
export function dailyAvailableAt(d: MaybeSupply, nowMs: number): boolean {
  if (!d || !d.unlocked) return false;
  if (d.dailyAvailable) return true;
  if (d.nextDailyAt === null) return false;
  const next = Date.parse(d.nextDailyAt);
  return Number.isFinite(next) && nowMs >= next;
}

/** ms tới rương mới; null nếu đang sẵn sàng / chưa mở. */
export function msUntilDaily(d: MaybeSupply, nowMs: number): number | null {
  if (!d || !d.unlocked || d.nextDailyAt === null || dailyAvailableAt(d, nowMs)) return null;
  const next = Date.parse(d.nextDailyAt);
  if (!Number.isFinite(next)) return null;
  return Math.max(0, next - nowMs);
}

/** Số phút làm tròn LÊN. */
function wholeMinutes(ms: number): number {
  return ms <= 0 ? 0 : Math.ceil(ms / MINUTE_MS);
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** "hh:mm", làm tròn LÊN theo phút: ≤0 → "00:00"; 59 000 → "00:01"; 17 970 000 → "05:00"; 360 000 000 → "100:00". */
export function formatHhMm(ms: number): string {
  const minutes = wholeMinutes(ms);
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/** Câu đọc cho trình đọc màn hình (cùng cách làm tròn). */
export function formatDurationSpoken(ms: number): string {
  const minutes = wholeMinutes(ms);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? t('supply.time.spokenMinutes', { m }) : t('supply.time.spoken', { h, m });
}

/** Huy hiệu ở sảnh: 'daily' ưu tiên hơn 'full'; chưa mở → null. */
export function supplyHubBadge(d: MaybeSupply, nowMs: number): 'daily' | 'full' | null {
  if (!d || !d.unlocked) return null;
  if (dailyAvailableAt(d, nowMs)) return 'daily';
  const stored = storedAt(d, nowMs);
  return d.capAmount > 0 && stored >= d.capAmount ? 'full' : null;
}

/** Ảnh chụp trước khi gửi lệnh nhận kho. */
export interface CollectSnapshot { count: number; materials: number }
/** Lượng đã nhận chính xác = chênh lệch Đồng Vàng khi `collectCount` tăng; null nếu hồ sơ mới chưa phản ánh lệnh. */
export function collectGain(snap: CollectSnapshot, count: number, materials: number): number | null {
  return count > snap.count ? Math.max(0, materials - snap.materials) : null;
}

/** Ảnh chụp trước khi gửi lệnh mở rương. */
export interface DailySnapshot { day: string | null; materials: number; tokens: number }
/** Phần thưởng rương = chênh lệch khi `lastDailyDay` đổi; null nếu hồ sơ mới chưa phản ánh lệnh. */
export function dailyGain(snap: DailySnapshot, day: string | null, materials: number, tokens: number): { materials: number; tokens: number } | null {
  if (day === snap.day) return null;
  return { materials: Math.max(0, materials - snap.materials), tokens: Math.max(0, tokens - snap.tokens) };
}

/**
 * Lệnh thất bại thì làm gì: lỗi "đã nhận rồi" (`benign`) → đồng bộ lại, KHÔNG báo lỗi; lỗi thử lại được → im lặng
 * (toast "Thử lại" của `gameCommands` lo); còn lại (`locked`…) → hiện lỗi tại chỗ.
 */
export function failureAction(code: ClientErrorCode, benign: 'supplyEmpty' | 'supplyDailyClaimed'): 'sync' | 'silent' | 'show' {
  if (code === benign) return 'sync';
  return RETRYABLE_CODES.includes(code) ? 'silent' : 'show';
}
