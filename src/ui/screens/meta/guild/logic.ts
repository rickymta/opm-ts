/**
 * Hàm THUẦN của Bang Hội (docs/DAC-TA-BANG-HOI.md mục 5–6): tiến độ mở khoá, thời lượng, "hoạt động", chấm đỏ tab.
 * Không React, không store. Người làm các tab thêm hàm thuần của riêng mình VÀO ĐÂY (kèm test trong `logic.test.ts`)
 * hoặc vào tệp `logic` riêng trong thư mục tab của mình — không sửa chữ ký các hàm đã có.
 */
import type { GuildDirectoryEntry, GuildLogEntry, GuildTab, GuildView } from '../../../../contracts/guild';
import { t } from '../../../../i18n';
import { claimableQuestCount, raidsLeft } from '../../../../state/guildStore';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/** Tiến độ mở khoá "{x}/{y} màn": y = vị trí màn mở khoá trong chiến dịch (1-based), x = số màn đã qua trong y màn đầu. */
export function unlockProgress(
  stageIds: readonly string[],
  clearsOf: (stageId: string) => number,
  unlockStageId: string,
): { x: number; y: number } {
  const index = stageIds.indexOf(unlockStageId);
  const y = index < 0 ? stageIds.length : index + 1;
  let x = 0;
  for (let i = 0; i < y; i += 1) if (clearsOf(stageIds[i]!) > 0) x += 1;
  return { x, y };
}

/** Số ms từ `now` tới mốc ISO; 0 khi mốc đã qua hoặc không đọc được. */
export function msUntil(isoTime: string | null | undefined, now: number): number {
  if (!isoTime) return 0;
  const at = Date.parse(isoTime);
  return Number.isFinite(at) ? Math.max(0, at - now) : 0;
}

/**
 * Thời lượng còn lại để HIỂN THỊ: ≥ 1 ngày → "{d} ngày {h} giờ"; ≥ 1 giờ → "{h} giờ {m} phút"; còn lại "{m} phút" (tối thiểu 1).
 * Làm tròn LÊN theo phút để không hiện "0 phút" khi còn vài giây.
 */
export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.ceil(Math.max(0, ms) / MINUTE));
  const days = Math.floor((minutes * MINUTE) / DAY);
  if (days >= 1) return t('guild.time.d', { d: days, h: Math.floor(((minutes * MINUTE) % DAY) / HOUR) });
  const hours = Math.floor(minutes / 60);
  if (hours >= 1) return t('guild.time.hm', { h: hours, m: minutes % 60 });
  return t('guild.time.m', { m: minutes });
}

/** "Hoạt động": Vừa xong (< 2 phút) / {n} phút trước / {n} giờ trước / {n} ngày trước. */
export function activityText(lastActiveIso: string, now: number): string {
  const at = Date.parse(lastActiveIso);
  const ago = Number.isFinite(at) ? Math.max(0, now - at) : 0;
  if (ago < 2 * MINUTE) return t('guild.members.active.now');
  if (ago < HOUR) return t('guild.members.active.minutes', { n: Math.floor(ago / MINUTE) });
  if (ago < DAY) return t('guild.members.active.hours', { n: Math.floor(ago / HOUR) });
  return t('guild.members.active.days', { n: Math.floor(ago / DAY) });
}

/** Chấm đỏ trên tab: Nhiệm vụ khi có nhiệm vụ chờ nhận; Boss bang khi còn lượt hoặc có thưởng chờ nhận. */
export function tabNeedsAttention(tab: GuildTab, view: GuildView | null): boolean {
  if (!view || !view.hall) return false;
  if (tab === 'quests') return claimableQuestCount(view) > 0;
  if (tab === 'boss') return raidsLeft(view) > 0 || view.personal.claimables.length > 0;
  return false;
}

/** Tab hợp lệ của route `#/guild/<tab>`; không có → `hall`. */
export function tabOfRoute(tab: GuildTab | undefined): GuildTab {
  return tab ?? 'hall';
}

/** UUID v4 cho `RaidRequest.requestId` (dùng `crypto.randomUUID` nếu có, ngược lại tự dựng). */
export function newRequestId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const hex = (n: number): string => Math.floor(Math.random() * 16 ** n).toString(16).padStart(n, '0');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${hex(3)}-${hex(12)}`;
}

/** Lý do KHOÁ nút "Gia nhập" (theo thứ tự server kiểm: hạn chờ → đóng cửa → đủ người); null = gia nhập được. */
export type JoinBlock = 'cooldown' | 'closed' | 'full';
export function joinBlock(
  entry: Pick<GuildDirectoryEntry, 'open' | 'memberCount' | 'capacity'>,
  joinCooldownUntil: string | null,
  now: number,
): JoinBlock | null {
  if (msUntil(joinCooldownUntil, now) > 0) return 'cooldown';
  if (!entry.open) return 'closed';
  if (entry.memberCount >= entry.capacity) return 'full';
  return null;
}

/**
 * Câu của một dòng nhật ký (`guild.log.kind.<kind>`); tên người chơi chèn bằng tham số i18n (chuỗi thuần, không HTML).
 * `bossName(bossId)` do bên gọi cung cấp (tra `catalog.guild.bosses[].nameKey`).
 */
export function logLine(entry: GuildLogEntry, bossName: (bossId: string) => string): string {
  const p = entry.params;
  const base: Record<string, string | number> = { actor: entry.actorName ?? '', target: entry.targetName ?? '' };
  if (entry.kind === 'donated') base.tier = typeof p.tier === 'string' ? t(`guild.donate.tier.${p.tier}`) : '';
  if (entry.kind === 'levelUp') base.level = typeof p.level === 'number' ? p.level : 0;
  if (entry.kind === 'bossDefeated' || entry.kind === 'bossSpawned') {
    base.boss = typeof p.bossId === 'string' ? bossName(p.bossId) : '';
    base.tier = typeof p.tier === 'number' ? p.tier : 0;
  }
  return t(`guild.log.kind.${entry.kind}`, base);
}
