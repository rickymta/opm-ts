import type { AuthMode } from './logic';

/**
 * Bản nháp biểu mẫu đăng nhập, giữ ở phạm vi module (chỉ trong bộ nhớ; không bao giờ ghi vào localStorage/sessionStorage/URL).
 * Vì sao ở module: màn đăng nhập có hai dạng (màn cũ / cảnh tiêu đề) và đổi dạng khi cửa sổ đổi cỡ làm dựng lại component;
 * chữ đã gõ và đồng hồ khoá gửi phải sống qua lần dựng lại đó.
 * Khi nào xoá: đăng nhập/đăng ký thành công, trạng thái auth thành `authenticated` bằng bất kỳ đường nào,
 * và khi đang `authenticated` mà đăng xuất / phiên hết hạn (`onAuthStatus`).
 */
export interface Draft {
  mode: AuthMode;
  username: string;
  password: string;
  showPassword: boolean;
  /** Mốc thời gian (ms epoch) hết khoá gửi; 0 = không khoá. Đồng hồ còn lại suy ra từ mốc này, nên dựng lại không kéo dài khoá. */
  cooldownUntil: number;
}

export const EMPTY_DRAFT: Draft = { mode: 'login', username: '', password: '', showPassword: false, cooldownUntil: 0 };

export interface LoginDraftStore {
  get(): Draft;
  subscribe(listener: () => void): () => void;
  set(patch: Partial<Draft>): void;
  reset(): void;
  /** Bắt đầu khoá `seconds` giây kể từ `now`. */
  startCooldown(seconds: number, now?: number): void;
  /** Số giây còn lại (làm tròn lên), 0 nếu hết/không khoá. */
  cooldownRemaining(now?: number): number;
  /** Báo trạng thái auth mới nhất: xoá sạch khi `authenticated`, hoặc khi rời `authenticated` (đăng xuất / hết phiên). */
  onAuthStatus(status: 'anonymous' | 'authenticating' | 'authenticated'): void;
}

export function createLoginDraftStore(): LoginDraftStore {
  let draft: Draft = EMPTY_DRAFT;
  let prevStatus: string | null = null;
  const listeners = new Set<() => void>();
  const emit = (): void => listeners.forEach((l) => l());
  const set = (patch: Partial<Draft>): void => {
    draft = { ...draft, ...patch };
    emit();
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
      if (draft !== EMPTY_DRAFT) set(EMPTY_DRAFT);
    },
    startCooldown(seconds, now = Date.now()) {
      set({ cooldownUntil: now + seconds * 1000 });
    },
    cooldownRemaining(now = Date.now()) {
      return Math.max(0, Math.ceil((draft.cooldownUntil - now) / 1000));
    },
    onAuthStatus(status) {
      const left = prevStatus === 'authenticated' && status !== 'authenticated';
      prevStatus = status;
      if (status === 'authenticated' || left) wipe();
    },
  };
  function wipe(): void {
    if (draft !== EMPTY_DRAFT) set(EMPTY_DRAFT);
  }
}

/** Kho dùng chung của app (một bản). */
export const loginDraft = createLoginDraftStore();
