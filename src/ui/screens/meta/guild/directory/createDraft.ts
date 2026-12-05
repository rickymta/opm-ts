/**
 * Bản nháp form "Lập bang mới" + luật kiểm tại chỗ (docs/DAC-TA-BANG-HOI.md 5.7, 6.3, 2.2–2.3). THUẦN (không React):
 *  - `createDraft`: kho cấp module (chỉ trong bộ nhớ, không localStorage/URL) — hộp thoại dựng lại khi cửa sổ đổi cỡ vẫn giữ chữ đã gõ;
 *    xoá khi lập xong hoặc đăng xuất (controller gọi `reset`) — giống `loginDraft`.
 *  - `checkName` / `checkMotto`: bọc `state/guildText.ts` (cùng luật server bước 2–7; trùng khoá là việc của server).
 *  - `serverNameIssue`: đổi mã lỗi server của lệnh lập bang thành lỗi hiển thị cạnh ô tên.
 *  - `submitBlock`: lý do khoá nút "Lập bang".
 */
import type { GuildEmblemId } from '../../../../../contracts/guild';
import { normalizeGuildName, normalizeMotto } from '../../../../../state/guildText';

export interface CreateDraft {
  name: string;
  emblemId: GuildEmblemId;
  motto: string;
}

export const EMPTY_CREATE_DRAFT: CreateDraft = { name: '', emblemId: 'neo', motto: '' };

export interface CreateDraftStore {
  get(): CreateDraft;
  subscribe(listener: () => void): () => void;
  set(patch: Partial<CreateDraft>): void;
  reset(): void;
}

export function createCreateDraftStore(): CreateDraftStore {
  let draft: CreateDraft = EMPTY_CREATE_DRAFT;
  const listeners = new Set<() => void>();
  const set = (patch: Partial<CreateDraft>): void => {
    draft = { ...draft, ...patch };
    listeners.forEach((l) => l());
  };
  return {
    get: () => draft,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set,
    reset() {
      if (draft !== EMPTY_CREATE_DRAFT) set(EMPTY_CREATE_DRAFT);
    },
  };
}

/** Kho dùng chung của app (một bản). */
export const createDraft = createCreateDraftStore();

// ── Kiểm tên / khẩu hiệu ────────────────────────────────────────────────────────────
export type NameIssue = 'length' | 'chars' | 'reserved' | 'blocked';
export type NameCheck = { ok: true; name: string } | { ok: false; issue: NameIssue };

/** Kiểm tên như server (2.2 bước 2–7). Trả tên đã chuẩn hoá khi hợp lệ (để hiện "Tên hiển thị"). */
export function checkName(raw: string): NameCheck {
  const result = normalizeGuildName(raw);
  if (result.ok) return { ok: true, name: result.name };
  return { ok: false, issue: result.code === 'validation' ? 'length' : result.detail };
}

export type MottoIssue = 'length' | 'blocked';
export type MottoCheck = { ok: true; text: string } | { ok: false; issue: MottoIssue };

export function checkMotto(raw: string): MottoCheck {
  const result = normalizeMotto(raw);
  if (result.ok) return { ok: true, text: result.text };
  return { ok: false, issue: result.detail === 'motto:blocked' ? 'blocked' : 'length' };
}

/** Lỗi server cạnh ô tên: `guildNameTaken` → `taken`; `guildNameInvalid` + `detail` → như kiểm tại chỗ; còn lại null. */
export function serverNameIssue(code: string | null | undefined, detail: string | null | undefined): NameIssue | 'taken' | null {
  if (code === 'guildNameTaken') return 'taken';
  if (code !== 'guildNameInvalid') return null;
  return detail === 'chars' || detail === 'reserved' || detail === 'blocked' ? detail : 'length';
}

/** Lỗi server cạnh ô khẩu hiệu (`guildTextInvalid`, `detail` = `motto:*`). */
export function isMottoServerError(code: string | null | undefined, detail: string | null | undefined): boolean {
  return code === 'guildTextInvalid' && typeof detail === 'string' && detail.startsWith('motto');
}

/** Số Đồng Vàng còn thiếu (0 khi đủ). */
export function missingMaterials(have: number, cost: number): number {
  return Math.max(0, cost - have);
}

export type SubmitBlock = 'busy' | 'name' | 'motto' | 'cooldown' | 'short';

/** Lý do khoá nút "Lập bang" (null = bấm được). Thứ tự: đang gửi → tên → khẩu hiệu → hạn chờ → thiếu ĐV. */
export function submitBlock(args: { nameOk: boolean; mottoOk: boolean; cooldownMs: number; materials: number; cost: number; busy: boolean }): SubmitBlock | null {
  if (args.busy) return 'busy';
  if (!args.nameOk) return 'name';
  if (!args.mottoOk) return 'motto';
  if (args.cooldownMs > 0) return 'cooldown';
  if (args.materials < args.cost) return 'short';
  return null;
}
