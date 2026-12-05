/**
 * Hàm THUẦN của tab SẢNH BANG (docs/DAC-TA-BANG-HOI.md 2.2, 2.4, 2.7, 6.4): kiểm bảng tin / khẩu hiệu tại chỗ
 * (cùng luật `state/guildText.ts`), tiến độ XP, trạng thái góp quỹ. Không React, không store.
 */
import type { GuildDonationDef } from '../../../../../contracts/content';
import type { GuildHallView } from '../../../../../contracts/guild';
import { normalizeMotto, normalizeNotice } from '../../../../../state/guildText';

const STRIPPED_ONE = /^[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]$/u;

export interface NoticeCheck {
  /** Bản đã chuẩn hoá (gửi lên server). */
  text: string;
  /** Số ký tự / số dòng SAU chuẩn hoá (dòng trống cuối bị bỏ — giống server). */
  chars: number;
  lines: number;
  problem: 'length' | 'lines' | 'blocked' | null;
  /** Khác bảng tin hiện tại (sau chuẩn hoá). */
  changed: boolean;
  canSave: boolean;
}

/** Chuẩn hoá để ĐẾM (không từ chối): NFC, `\r\n` → `\n`, bỏ ký tự điều khiển trừ `\n`, cắt cuối dòng, bỏ dòng trống cuối. */
function cleanNotice(raw: string): { text: string; lines: number } {
  const unified = raw.normalize('NFC').replace(/\r\n?/g, '\n');
  const kept = [...unified].filter((ch) => ch === '\n' || !STRIPPED_ONE.test(ch)).join('');
  const lines = kept.split('\n').map((line) => line.replace(/\s+$/u, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return { text: lines.join('\n'), lines: lines.length };
}

/** Kiểm bảng tin đang soạn so với bảng tin hiện tại và giới hạn của `GuildConfig`. */
export function checkNotice(raw: string, current: string, maxChars: number, maxLines: number): NoticeCheck {
  const { text, lines } = cleanNotice(raw);
  let problem: NoticeCheck['problem'] = null;
  if (text.length > maxChars) problem = 'length';
  else if (lines > maxLines) problem = 'lines';
  else {
    const verdict = normalizeNotice(raw);
    if (!verdict.ok) problem = verdict.detail === 'notice:lines' ? 'lines' : verdict.detail === 'notice:length' ? 'length' : 'blocked';
  }
  const changed = text !== cleanNotice(current).text;
  return { text, chars: text.length, lines, problem, changed, canSave: problem === null && changed };
}

export interface MottoCheck {
  text: string;
  chars: number;
  problem: 'length' | 'blocked' | null;
  changed: boolean;
}

/** Kiểm khẩu hiệu đang soạn (một dòng, 0–`max` ký tự). */
export function checkMotto(raw: string, current: string, max: number): MottoCheck {
  const verdict = normalizeMotto(raw);
  const text = verdict.ok ? verdict.text : raw.replace(/\s+/gu, ' ').trim();
  const problem: MottoCheck['problem'] = text.length > max ? 'length' : verdict.ok ? null : verdict.detail === 'motto:blocked' ? 'blocked' : 'length';
  return { text, chars: text.length, problem, changed: text !== current.trim() };
}

/** Tỉ lệ 0–1 của thanh XP trong cấp hiện tại (cấp tối đa = 1). */
export function levelFraction(hall: Pick<GuildHallView, 'xp' | 'levelXp' | 'nextLevelXp'>): number {
  if (hall.nextLevelXp === null) return 1;
  const span = hall.nextLevelXp - hall.levelXp;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (hall.xp - hall.levelXp) / span));
}

export type DonateBlock = 'done' | 'short' | null;

/** Lý do khoá nút "Quyên góp": đã góp hôm nay → `done`; thiếu ĐV cho mức đang chọn → `short`. */
export function donateBlock(donatedToday: boolean, materials: number, def: Pick<GuildDonationDef, 'materials'>): DonateBlock {
  if (donatedToday) return 'done';
  return materials < def.materials ? 'short' : null;
}

/** Số ĐV còn thiếu cho một mức (0 khi đủ). */
export function shortOf(materials: number, def: Pick<GuildDonationDef, 'materials'>): number {
  return Math.max(0, def.materials - materials);
}

/** Nút chính của tab chuyển sang "Tới Boss bang" khi đã góp quỹ hôm nay và còn lượt đánh boss (6.4). */
export function bossIsPrimary(donatedToday: boolean, raidsLeft: number): boolean {
  return donatedToday && raidsLeft > 0;
}
