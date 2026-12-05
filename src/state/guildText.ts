/**
 * Chuẩn hoá và kiểm tên bang / khẩu hiệu / bảng tin — bản TS của luật server (docs/DAC-TA-BANG-HOI.md 2.2).
 * THUẦN (không React, không store): dùng chung cho mock (`api/mock/guild.ts`) và kiểm tại chỗ của form lập bang
 * (`ui/screens/meta/guild/logic.ts`). Server luôn kiểm lại; đây chỉ để báo lỗi sớm.
 */

export const GUILD_NAME_MIN = 3;
export const GUILD_NAME_MAX = 16;
export const GUILD_MOTTO_MAX = 60;
export const GUILD_NOTICE_MAX = 300;
export const GUILD_NOTICE_LINES = 6;

const VI_LOWER = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
const VI_UPPER = 'ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ';
const ALLOWED_NAME_CHARS = new Set(`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ${VI_LOWER}${VI_UPPER}`);

/** Từ dành riêng: chặn khi MỘT TỪ nguyên vẹn bằng một mục, hoặc cả khoá bằng một mục (không chặn khi chỉ nằm trong từ dài hơn, vd. "Badminton"). */
const RESERVED = new Set([
  'admin', 'moderator', 'quantri', 'hethong', 'tramconghuong', 'gamemaster', 'dieuhanh', 'chinhthuc', 'official',
  'gm', 'mod', 'system', 'server', 'maychu',
]);

/** Khoảng trắng kiểu `char.IsWhiteSpace` của .NET (JS `\s` thiếu NEL U+0085). */
const WHITESPACE = /[\s\u0085]+/gu;

/** Ký tự điều khiển / định dạng / thay thế / dùng riêng / chưa gán (Cc, Cf, Cs, Co, Cn). */
const STRIPPED = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/gu;

/** Chữ thường, bỏ dấu (NFD, bỏ Mn), `đ` → `d`. Còn khoảng trắng. */
export function foldAccents(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/đ/g, 'd');
}

/** Khoá duy nhất của tên: bỏ dấu, chữ thường, bỏ khoảng trắng. */
export function guildNameKey(name: string): string {
  return foldAccents(name).replace(/\s+/gu, '');
}

/** Khoá tìm kiếm của thư mục (4.8): như `guildNameKey` nhưng chỉ giữ `a–z0–9`. */
export function guildSearchKey(q: string): string {
  return guildNameKey(q.normalize('NFC')).replace(/[^a-z0-9]/g, '');
}

export type NameDetail = 'length' | 'chars' | 'reserved' | 'blocked';
export type GuildNameCheck =
  | { ok: true; name: string; key: string }
  | { ok: false; code: 'validation'; detail: 'name' }
  | { ok: false; code: 'guildNameInvalid'; detail: NameDetail };

/** `GuildText.NormalizeName` (2.2, bước 1–8; trùng khoá = việc của server). `blocked`: danh sách chặn tuỳ chọn (đã bỏ dấu). */
export function normalizeGuildName(raw: string | null | undefined, blocklist: readonly string[] = []): GuildNameCheck {
  if (raw === null || raw === undefined) return { ok: false, code: 'validation', detail: 'name' };
  // Mọi khoảng trắng (cả tab, xuống dòng, NEL U+0085) → một dấu cách TRƯỚC khi xoá ký tự điều khiển (như server).
  const name = raw.normalize('NFC').replace(WHITESPACE, ' ').replace(STRIPPED, '').replace(WHITESPACE, ' ').trim();
  if (name.length < GUILD_NAME_MIN || name.length > GUILD_NAME_MAX) return { ok: false, code: 'guildNameInvalid', detail: 'length' };
  for (const ch of name) if (!ALLOWED_NAME_CHARS.has(ch)) return { ok: false, code: 'guildNameInvalid', detail: 'chars' };
  const key = guildNameKey(name);
  if (key.length < GUILD_NAME_MIN) return { ok: false, code: 'guildNameInvalid', detail: 'length' };
  const folded = foldAccents(name);
  if (RESERVED.has(key) || folded.split(' ').some((word) => RESERVED.has(word))) {
    return { ok: false, code: 'guildNameInvalid', detail: 'reserved' };
  }
  if (blocklist.some((word) => key.includes(word))) return { ok: false, code: 'guildNameInvalid', detail: 'blocked' };
  return { ok: true, name, key };
}

export type TextCheck = { ok: true; text: string } | { ok: false; detail: string };

/** Khẩu hiệu: một dòng (xuống dòng → khoảng trắng), 0–60 ký tự. Lỗi `detail`: `motto:length` | `motto:blocked`. */
export function normalizeMotto(raw: string, blocklist: readonly string[] = []): TextCheck {
  // Xuống dòng/tab thành khoảng trắng TRƯỚC khi xoá ký tự điều khiển (để "a\nb" → "a b").
  const clean = (x: string): string => x.replace(WHITESPACE, ' ').replace(STRIPPED, '').replace(WHITESPACE, ' ').trim();
  const text = clean(raw.normalize('NFC'));
  // Server chỉ ghép chuỗi tổ hợp tiếng Việt; đếm bản DÀI HƠN (thô hoặc NFC) để client không nhận thứ server từ chối.
  if (Math.max(text.length, clean(raw).length) > GUILD_MOTTO_MAX) return { ok: false, detail: 'motto:length' };
  const folded = foldAccents(text);
  if (blocklist.some((word) => folded.includes(word))) return { ok: false, detail: 'motto:blocked' };
  return { ok: true, text };
}

/** Bảng tin: giữ `\n`, ≤ 300 ký tự và ≤ 6 dòng, được để trống. Lỗi `detail`: `notice:length` | `notice:lines` | `notice:blocked`. */
export function normalizeNotice(raw: string, blocklist: readonly string[] = []): TextCheck {
  const clean = (x: string): string[] => {
    const cleaned = [...x.replace(/\r\n?/g, '\n')].filter((ch) => ch === '\n' || !isStripped(ch)).join('');
    const out = cleaned.split('\n').map((line) => line.replace(/\s+$/u, ''));
    while (out.length > 0 && out[out.length - 1] === '') out.pop();
    return out;
  };
  const lines = clean(raw.normalize('NFC'));
  const text = lines.join('\n');
  // Đếm bản DÀI HƠN (thô hoặc NFC): server chỉ ghép chuỗi tổ hợp tiếng Việt.
  if (Math.max(text.length, clean(raw).join('\n').length) > GUILD_NOTICE_MAX) return { ok: false, detail: 'notice:length' };
  if (lines.length > GUILD_NOTICE_LINES) return { ok: false, detail: 'notice:lines' };
  const folded = foldAccents(text);
  if (blocklist.some((word) => folded.includes(word))) return { ok: false, detail: 'notice:blocked' };
  return { ok: true, text };
}

const STRIPPED_ONE = /^[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]$/u;
function isStripped(ch: string): boolean {
  return STRIPPED_ONE.test(ch);
}
