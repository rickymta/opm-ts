import type { AuthResponse, UserInfo } from '../contracts/api';
import { isApiFailure } from '../api/transport';
import type { GameTransport } from '../api/transport';
import { createStore } from './createStore';
import type { AuthState, AuthStore } from './types';

export const AUTH_STORAGE_KEY = 'tch.auth';

type AuthStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface AuthStoreDeps {
  transport: GameTransport;
  storage?: AuthStorage;
  now?: () => number;
  /** Hẹn giờ cho lúc token hết hạn (test có thể thay). */
  timers?: ExpiryTimers;
  onSignedIn?: () => void;
  onSignedOut?: () => void;
}

export interface ExpiryTimers {
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

const defaultTimers: ExpiryTimers = {
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
/** `setTimeout` tràn quá 2^31-1 ms (~24,8 ngày). */
const MAX_TIMER_MS = 2_147_483_647;

interface Saved {
  token: string;
  expiresAt: string;
  user: UserInfo;
}

function defaultStorage(): AuthStorage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function isSaved(value: unknown): value is Saved {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const user = v.user as Record<string, unknown> | null | undefined;
  return (
    typeof v.token === 'string' &&
    v.token.length > 0 &&
    typeof v.expiresAt === 'string' &&
    !!user &&
    typeof user.id === 'string' &&
    typeof user.username === 'string'
  );
}

const ANONYMOUS: AuthState = { status: 'anonymous', user: null, error: null, notice: null };

export function createAuthStore(deps: AuthStoreDeps): AuthStore {
  const { transport } = deps;
  const storage = deps.storage ?? defaultStorage();
  const now = deps.now ?? Date.now;
  const timers = deps.timers ?? defaultTimers;
  let expiryTimer: unknown = null;
  const store = createStore<AuthState>(ANONYMOUS);
  let busy = false;

  function readSaved(): string | null {
    try {
      return storage?.getItem(AUTH_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }
  function write(saved: Saved): void {
    try {
      storage?.setItem(AUTH_STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // chế độ riêng tư: bỏ qua
    }
  }
  function clearSaved(): void {
    try {
      storage?.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // bỏ qua
    }
  }

  function clearExpiryTimer(): void {
    if (expiryTimer !== null) {
      timers.clearTimer(expiryTimer);
      expiryTimer = null;
    }
  }

  /** Hẹn đăng xuất `sessionExpired` đúng lúc token hết hạn (không đợi tới request/hub kế tiếp). */
  function armExpiry(expiresMs: number): void {
    clearExpiryTimer();
    if (Number.isNaN(expiresMs)) return;
    const delay = Math.max(0, expiresMs - now());
    const chunk = Math.min(delay, MAX_TIMER_MS);
    expiryTimer = timers.setTimer(() => {
      expiryTimer = null;
      if (delay > MAX_TIMER_MS) {
        armExpiry(expiresMs);
        return;
      }
      if (store.get().status === 'authenticated') signOut('sessionExpired');
    }, chunk);
  }

  function signIn(res: AuthResponse): void {
    write({ token: res.token, expiresAt: res.expiresAt, user: res.user });
    const expiresMs = Date.parse(res.expiresAt);
    transport.setToken(res.token, Number.isNaN(expiresMs) ? null : expiresMs);
    armExpiry(expiresMs);
    store.set({ status: 'authenticated', user: res.user, error: null, notice: null });
    deps.onSignedIn?.();
  }

  function signOut(notice: AuthState['notice']): void {
    clearExpiryTimer();
    clearSaved();
    transport.setToken(null);
    store.set({ ...ANONYMOUS, notice });
    deps.onSignedOut?.();
  }

  async function submit(kind: 'login' | 'register', username: string, password: string): Promise<boolean> {
    if (busy) return false;
    busy = true;
    store.set((s) => ({ ...s, status: 'authenticating', error: null, notice: null }));
    try {
      const res = await transport[kind]({ username: username.trim(), password });
      signIn(res);
      return true;
    } catch (error) {
      const code = isApiFailure(error) ? error.code : 'internal';
      store.set({ ...ANONYMOUS, error: code });
      return false;
    } finally {
      busy = false;
    }
  }

  transport.onUnauthorized(() => {
    if (store.get().status === 'authenticated') signOut('sessionExpired');
  });

  return {
    get: store.get,
    subscribe: store.subscribe,
    restore() {
      const raw = readSaved();
      if (raw === null) return;
      let saved: Saved | null = null;
      try {
        const parsed: unknown = JSON.parse(raw);
        saved = isSaved(parsed) ? parsed : null;
      } catch {
        saved = null;
      }
      if (!saved) {
        clearSaved();
        return;
      }
      const expires = Date.parse(saved.expiresAt);
      if (Number.isNaN(expires)) {
        clearSaved();
        return;
      }
      if (expires <= now()) {
        clearSaved();
        store.set({ ...ANONYMOUS, notice: 'sessionExpired' });
        return;
      }
      transport.setToken(saved.token, expires);
      armExpiry(expires);
      store.set({ status: 'authenticated', user: saved.user, error: null, notice: null });
      deps.onSignedIn?.();
    },
    login: (u, p) => submit('login', u, p),
    register: (u, p) => submit('register', u, p),
    logout() {
      signOut(null);
    },
    clearError() {
      store.set((s) => (s.error === null ? s : { ...s, error: null }));
    },
  };
}
