/**
 * Hàm THUẦN của tab NHẬT KÝ (docs/DAC-TA-BANG-HOI.md 6.4): gom dòng theo NGÀY GAME và định dạng giờ.
 * Ngày game bắt đầu lúc 05:00 giờ Việt Nam; ranh giới suy từ `nextDailyResetAt` của server (không tự đoán múi giờ),
 * giờ hiển thị cố định theo giờ Việt Nam (UTC+7) cho mọi người chơi.
 */
import type { GuildLogEntry } from '../../../../../contracts/guild';

const DAY = 86_400_000;
const VN_OFFSET = 7 * 3_600_000;

const pad = (n: number): string => String(n).padStart(2, '0');

/** "HH:mm" theo giờ Việt Nam. */
export function formatClock(iso: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '--:--';
  const d = new Date(at + VN_OFFSET);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "HH:mm dd/MM" theo giờ Việt Nam (dạng đầy đủ của một dòng). */
export function formatStamp(iso: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '--:--';
  const d = new Date(at + VN_OFFSET);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

/** "dd/MM" của ngày game `gameDay` (yyyy-MM-dd) lùi `back` ngày. */
export function gameDayLabel(gameDay: string, back: number): string {
  const base = Date.parse(`${gameDay}T00:00:00.000Z`);
  if (!Number.isFinite(base)) return gameDay;
  const d = new Date(base - back * DAY);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

/** Số ngày game lùi so với hôm nay (0 = hôm nay) của một thời điểm; thời điểm tương lai tính là hôm nay. */
export function daysBack(atIso: string, nextDailyResetAt: string): number {
  const at = Date.parse(atIso);
  const reset = Date.parse(nextDailyResetAt);
  if (!Number.isFinite(at) || !Number.isFinite(reset)) return 0;
  return Math.max(0, Math.ceil((reset - at) / DAY) - 1);
}

export interface LogDayGroup {
  /** Ngày game lùi bao nhiêu ngày (0 = hôm nay, 1 = hôm qua). */
  back: number;
  /** "dd/MM" của ngày đó. */
  date: string;
  entries: GuildLogEntry[];
}

/** Gom theo ngày game, mới nhất trước (giờ giảm dần, rồi id giảm dần — id server tăng theo thời gian); khử trùng id. */
export function groupLogByDay(entries: readonly GuildLogEntry[], gameDay: string, nextDailyResetAt: string): LogDayGroup[] {
  const seen = new Set<number>();
  const sorted = [...entries].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id - a.id);
  const groups: LogDayGroup[] = [];
  for (const entry of sorted) {
    const back = daysBack(entry.at, nextDailyResetAt);
    let group = groups[groups.length - 1];
    if (!group || group.back !== back) {
      group = { back, date: gameDayLabel(gameDay, back), entries: [] };
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}
