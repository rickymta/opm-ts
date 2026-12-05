import type { SettingsPatch } from '../contracts/api';
import type { Settings } from '../contracts/profile';
import { isApiFailure, RETRYABLE_CODES } from '../api/transport';
import type { GameTransport } from '../api/transport';
import { t } from '../i18n';
import { createStore } from './createStore';
import type { PrefsState, PrefsStore, ToastStore } from './types';

export const PREFS_STORAGE_KEY = 'tch.prefs';
export const DEFAULT_SETTINGS: Settings = {
  muted: false,
  volume: 0.7,
  reducedMotion: 'system',
  battleSpeed: 'normal',
  autoBattle: false,
  logCollapsed: true,
};
const DEBOUNCE_MS = 250;
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

type PrefsStorage = Pick<Storage, 'getItem' | 'setItem'>;
interface MediaQueryLike {
  matches: boolean;
  addEventListener?(type: 'change', listener: () => void): void;
  removeEventListener?(type: 'change', listener: () => void): void;
}

export interface PrefsStoreDeps {
  transport: GameTransport;
  toasts: ToastStore;
  storage?: PrefsStorage;
  matchMedia?: (query: string) => MediaQueryLike;
  /** Chưa đăng nhập thì chỉ đổi cục bộ + cache, không gửi PATCH. Mặc định: luôn gửi. */
  isAuthenticated?: () => boolean;
}

export interface PrefsStoreController extends PrefsStore {
  /** Nhận `settings` từ `profileUpdated`; khi còn PATCH đang bay/chờ thì chỉ ghi nhớ, áp sau khi PATCH cuối xong. */
  adoptServer(settings: Settings): void;
  dispose(): void;
}

function defaultStorage(): PrefsStorage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function loadCache(storage: PrefsStorage | undefined): Partial<Settings> {
  try {
    const raw = storage?.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const v = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Settings> = {};
    if (typeof v.muted === 'boolean') out.muted = v.muted;
    if (typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1) out.volume = v.volume;
    if (v.reducedMotion === 'system' || v.reducedMotion === 'on' || v.reducedMotion === 'off') {
      out.reducedMotion = v.reducedMotion;
    }
    return out;
  } catch {
    return {};
  }
}

export function createPrefsStore(deps: PrefsStoreDeps): PrefsStoreController {
  const storage = deps.storage ?? defaultStorage();
  const isAuthenticated = deps.isAuthenticated ?? (() => true);
  const mql: MediaQueryLike | null = (() => {
    try {
      const mm = deps.matchMedia ?? (typeof matchMedia === 'function' ? matchMedia.bind(globalThis) : undefined);
      return mm ? mm(REDUCED_QUERY) : null;
    } catch {
      return null;
    }
  })();

  const resolveMotion = (s: Settings): boolean =>
    s.reducedMotion === 'on' || (s.reducedMotion === 'system' && (mql?.matches ?? false));

  const initialSettings: Settings = { ...DEFAULT_SETTINGS, ...loadCache(storage) };
  const store = createStore<PrefsState>({
    settings: initialSettings,
    motionReduced: resolveMotion(initialSettings),
  });

  function apply(settings: Settings): void {
    store.set({ settings, motionReduced: resolveMotion(settings) });
    try {
      const { muted, volume, reducedMotion } = settings;
      storage?.setItem(PREFS_STORAGE_KEY, JSON.stringify({ muted, volume, reducedMotion }));
    } catch {
      // bỏ qua (chế độ riêng tư)
    }
  }

  const onMediaChange = () => store.set((s) => ({ ...s, motionReduced: resolveMotion(s.settings) }));
  mql?.addEventListener?.('change', onMediaChange);

  // ── Gửi PATCH ──
  let pendingPatch: SettingsPatch | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inflight = 0;
  // Cửa sổ "bận" (từ lúc có thay đổi đầu tiên tới khi PATCH cuối cùng xong):
  /** Ảnh chụp settings trước thay đổi lạc quan đầu tiên của cửa sổ. */
  let baseline: Settings = store.get().settings;
  /** Bản settings MỚI NHẤT từ server nhận được trong cửa sổ (hub đẩy TRƯỚC khi trả 202). */
  let remembered: Settings | null = null;
  /** Các PATCH đã được server xác nhận trong cửa sổ (để rollback không làm mất chúng). */
  let confirmed: SettingsPatch = {};
  let failures: Array<{ patch: SettingsPatch; revs: Record<string, number>; code: string }> = [];
  /** Đếm số lần người dùng đổi từng trường — để "Thử lại" chỉ áp lại trường chưa bị đổi tiếp. */
  const rev: Record<string, number> = {};

  const busy = (): boolean => inflight > 0 || pendingPatch !== null;

  function settle(): void {
    const failed = failures;
    const server = remembered;
    const ok = confirmed;
    failures = [];
    remembered = null;
    confirmed = {};
    if (failed.length === 0) {
      if (server) apply({ ...server, ...pendingPatch });
      return;
    }
    // Thất bại: về bản server đã biết (bản nhận được, nếu không thì ảnh chụp + phần đã xác nhận).
    apply(server ?? { ...baseline, ...ok });
    const reportable = failed.filter((f) => f.code !== 'unauthorized');
    if (reportable.length === 0) return;
    deps.transport.sync().catch(() => undefined);
    for (const f of reportable) {
      deps.toasts.push({
        kind: 'error',
        message: t(`error.${f.code}` as Parameters<typeof t>[0]),
        action: RETRYABLE_CODES.includes(f.code as never)
          ? {
              label: t('common.retry'),
              run: () => {
                const fields = Object.fromEntries(
                  Object.entries(f.patch).filter(([k]) => (rev[k] ?? 0) === f.revs[k]),
                ) as SettingsPatch;
                controller.set(fields);
              },
            }
          : undefined,
      });
    }
  }

  async function send(patch: SettingsPatch): Promise<void> {
    const revs = Object.fromEntries(Object.keys(patch).map((k) => [k, rev[k] ?? 0]));
    inflight += 1;
    try {
      await deps.transport.patchSettings(patch);
      confirmed = { ...confirmed, ...patch };
    } catch (error) {
      failures.push({ patch, revs, code: isApiFailure(error) ? error.code : 'internal' });
    } finally {
      inflight -= 1;
      if (!busy()) settle();
    }
  }

  function flush(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const patch = pendingPatch;
    pendingPatch = null;
    if (patch) void send(patch);
  }

  const controller: PrefsStoreController = {
    get: store.get,
    subscribe: store.subscribe,
    set(patch) {
      const defined = Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ) as SettingsPatch;
      if (Object.keys(defined).length === 0) return;
      for (const k of Object.keys(defined)) rev[k] = (rev[k] ?? 0) + 1;
      if (isAuthenticated() && !busy()) {
        baseline = store.get().settings;
        remembered = null;
        confirmed = {};
        failures = [];
      }
      apply({ ...store.get().settings, ...defined });
      if (!isAuthenticated()) return;
      pendingPatch = { ...pendingPatch, ...defined };
      if ('volume' in defined) {
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(flush, DEBOUNCE_MS);
      } else {
        flush();
      }
    },
    adoptServer(settings) {
      const next: Settings = { ...DEFAULT_SETTINGS, ...settings };
      if (busy()) {
        remembered = next; // không nháy giữa chừng; áp khi PATCH cuối cùng xong
        return;
      }
      apply(next);
    },
    dispose() {
      mql?.removeEventListener?.('change', onMediaChange);
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pendingPatch = null;
    },
  };
  return controller;
}
