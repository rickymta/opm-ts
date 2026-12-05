/**
 * Kiểm tra tương thích client ↔ máy chủ (MỘT hàm thuần). Máy chủ cũ/mới hơn client có thể gửi hồ sơ/nội dung thiếu khối
 * mà client giả định luôn có (Trạm Tiếp Tế, Bang Hội, đồng hồ máy chủ…) → thay vì dựng game với dữ liệu thiếu, App hiện thông báo.
 *
 * Quy tắc (đầu vào là dữ liệu THÔ từ dây, nên kiểu là `unknown`):
 *  1. `profile.version` có và khác `PROFILE_VERSION`: nhỏ hơn → `serverOlder`, lớn hơn → `serverNewer`.
 *  2. Ngược lại, thiếu bất kỳ khối bắt buộc nào → `incomplete` (kèm danh sách).
 *  3. Còn lại → `ok`.
 * `missing` luôn liệt kê các khối thiếu (kể cả khi lệch phiên bản) để người dùng/nhà phát triển thấy rõ.
 */
import { PROFILE_VERSION } from '../contracts/profile';

/** Khối bắt buộc trong `ContentCatalog` (đường dẫn chấm). */
export const REQUIRED_CATALOG_BLOCKS: readonly string[] = ['guild', 'balance.supply'];
/** Khối bắt buộc trong `ProfileView` (đường dẫn chấm). */
export const REQUIRED_VIEW_BLOCKS: readonly string[] = ['derived.supply', 'serverNow', 'profile.supply'];

export type CompatStatus = 'ok' | 'serverOlder' | 'serverNewer' | 'incomplete';

export type Compat =
  | { status: 'ok' }
  | { status: Exclude<CompatStatus, 'ok'>; missing: string[]; serverVersion: number | null; clientVersion: number };

export interface CompatInput {
  /** Nội dung tĩnh đã nhận (thô). Bỏ trống = chưa có → bỏ qua phần nội dung. */
  catalog?: unknown;
  /** Hồ sơ đã nhận (thô). Bỏ trống = chưa có → bỏ qua phần hồ sơ. */
  view?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Có giá trị (không `undefined`/`null`) tại đường dẫn chấm. */
export function hasPath(root: unknown, path: string): boolean {
  let cur: unknown = root;
  for (const key of path.split('.')) {
    if (!isRecord(cur)) return false;
    cur = cur[key];
  }
  return cur !== undefined && cur !== null;
}

function versionOf(view: unknown): number | null {
  if (!isRecord(view) || !isRecord(view.profile)) return null;
  const v = view.profile.version;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function checkCompat(input: CompatInput): Compat {
  const missing: string[] = [];
  if (input.catalog !== undefined && input.catalog !== null) {
    for (const path of REQUIRED_CATALOG_BLOCKS) if (!hasPath(input.catalog, path)) missing.push(`catalog.${path}`);
  }
  if (input.view !== undefined && input.view !== null) {
    for (const path of REQUIRED_VIEW_BLOCKS) if (!hasPath(input.view, path)) missing.push(`view.${path}`);
  }
  const serverVersion = versionOf(input.view);
  const base = { missing, serverVersion, clientVersion: PROFILE_VERSION };
  if (serverVersion !== null && serverVersion < PROFILE_VERSION) return { status: 'serverOlder', ...base };
  if (serverVersion !== null && serverVersion > PROFILE_VERSION) return { status: 'serverNewer', ...base };
  if (missing.length > 0) return { status: 'incomplete', ...base };
  return { status: 'ok' };
}
