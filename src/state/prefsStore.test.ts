import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiFailure } from '../api/transport';
import { t } from '../i18n';
import { FakeTransport, deferred } from '../api/testing/fakeTransport';
import { DEFAULT_SETTINGS, PREFS_STORAGE_KEY, createPrefsStore } from './prefsStore';
import { createToastStore } from './toastStore';

function setup(opts: { matches?: boolean } = {}) {
  const transport = new FakeTransport();
  const toasts = createToastStore({ timers: { setTimer: () => 0, clearTimer: () => undefined } });
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
  let listener: (() => void) | null = null;
  const mq = {
    matches: opts.matches ?? false,
    addEventListener: (_t: 'change', l: () => void) => {
      listener = l;
    },
    removeEventListener: () => {
      listener = null;
    },
  };
  const prefs = createPrefsStore({ transport, toasts, storage, matchMedia: () => mq });
  return { transport, toasts, storage, data, prefs, mq, fire: () => listener?.() };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('prefsStore', () => {
  it('applies locally at once, patches, and caches device prefs only', async () => {
    const { prefs, transport, data } = setup();
    prefs.set({ muted: true, autoBattle: true });
    expect(prefs.get().settings).toMatchObject({ muted: true, autoBattle: true });
    expect(transport.callsOf('patchSettings')[0]!.args[0]).toEqual({ muted: true, autoBattle: true });
    expect(JSON.parse(data.get(PREFS_STORAGE_KEY)!)).toEqual({ muted: true, volume: 0.7, reducedMotion: 'system' });
  });

  it('coalesces rapid volume changes', async () => {
    const { prefs, transport } = setup();
    prefs.set({ volume: 0.1 });
    prefs.set({ volume: 0.2 });
    prefs.set({ volume: 0.3 });
    expect(transport.callsOf('patchSettings')).toHaveLength(0);
    vi.advanceTimersByTime(260);
    const calls = transport.callsOf('patchSettings');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.args[0]).toEqual({ volume: 0.3 });
  });

  it('in-flight PATCH blocks adoptServer; adopted after settle', async () => {
    const { prefs, transport } = setup();
    const d = deferred();
    transport.responders.patchSettings = () => d.promise;
    prefs.set({ muted: true });
    prefs.adoptServer({ ...DEFAULT_SETTINGS, muted: false, battleSpeed: 'fast' });
    expect(prefs.get().settings.muted).toBe(true);
    expect(prefs.get().settings.battleSpeed).toBe('normal');
    d.resolve();
    await vi.advanceTimersByTimeAsync(0);
    prefs.adoptServer({ ...DEFAULT_SETTINGS, muted: true, battleSpeed: 'fast' });
    expect(prefs.get().settings.battleSpeed).toBe('fast');
  });

  it('pending (debounced) patch also blocks adoptServer', () => {
    const { prefs } = setup();
    prefs.set({ volume: 0.2 });
    prefs.adoptServer({ ...DEFAULT_SETTINGS, volume: 0.9 });
    expect(prefs.get().settings.volume).toBe(0.2);
  });

  it('failed PATCH → retry toast re-sends same patch', async () => {
    const { prefs, transport, toasts } = setup();
    let fail = true;
    transport.responders.patchSettings = () => (fail ? Promise.reject(new ApiFailure(0, 'network')) : undefined);
    prefs.set({ battleSpeed: 'fast' });
    await vi.advanceTimersByTimeAsync(0);
    const toast = toasts.get().toasts[0]!;
    expect(toast.message).toBe(t('error.network'));
    fail = false;
    toast.action!.run();
    await vi.advanceTimersByTimeAsync(0);
    const calls = transport.callsOf('patchSettings');
    expect(calls).toHaveLength(2);
    expect(calls[1]!.args[0]).toEqual({ battleSpeed: 'fast' });
  });

  it('hub profileUpdated arriving BEFORE the 202 is remembered and adopted when the PATCH settles', async () => {
    const { prefs, transport } = setup();
    const d = deferred();
    transport.responders.patchSettings = () => d.promise;
    prefs.set({ muted: true });
    prefs.adoptServer({ ...DEFAULT_SETTINGS, muted: true, battleSpeed: 'fast' });
    expect(prefs.get().settings.battleSpeed).toBe('normal'); // không nháy
    d.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(prefs.get().settings).toMatchObject({ muted: true, battleSpeed: 'fast' });
  });

  it('failed PATCH rolls back to the pre-change snapshot, syncs quietly, and the cache follows', async () => {
    const { prefs, transport, toasts, data } = setup();
    transport.responders.patchSettings = () => Promise.reject(new ApiFailure(0, 'network'));
    prefs.set({ muted: true, battleSpeed: 'fast' });
    expect(prefs.get().settings.muted).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(prefs.get().settings).toMatchObject({ muted: false, battleSpeed: 'normal' });
    expect(JSON.parse(data.get(PREFS_STORAGE_KEY)!).muted).toBe(false);
    expect(transport.callsOf('sync')).toHaveLength(1);
    expect(toasts.get().toasts[0]!.message).toBe(t('error.network'));
  });

  it('failed PATCH rolls back to the server settings remembered during the window', async () => {
    const { prefs, transport } = setup();
    const d = deferred();
    transport.responders.patchSettings = () => d.promise;
    prefs.set({ muted: true });
    prefs.adoptServer({ ...DEFAULT_SETTINGS, battleSpeed: 'fast', volume: 0.4 });
    d.reject(new ApiFailure(504, 'internal'));
    await vi.advanceTimersByTimeAsync(0);
    expect(prefs.get().settings).toMatchObject({ muted: false, battleSpeed: 'fast', volume: 0.4 });
  });

  it('retry re-applies only the fields of the failed patch the user has not changed since (fresh PATCH)', async () => {
    const { prefs, transport, toasts } = setup();
    const first = deferred();
    let n = 0;
    transport.responders.patchSettings = () => (n++ === 0 ? first.promise : undefined);
    prefs.set({ muted: true, autoBattle: true });
    prefs.set({ muted: false }); // người dùng đổi tiếp muted
    first.reject(new ApiFailure(0, 'network'));
    await vi.advanceTimersByTimeAsync(0);
    expect(prefs.get().settings).toMatchObject({ muted: false, autoBattle: false });
    toasts.get().toasts[0]!.action!.run();
    await vi.advanceTimersByTimeAsync(0);
    const calls = transport.callsOf('patchSettings');
    expect(calls.map((c) => c.args[0])).toEqual([
      { muted: true, autoBattle: true },
      { muted: false },
      { autoBattle: true },
    ]);
    expect(prefs.get().settings).toMatchObject({ muted: false, autoBattle: true });
  });

  it('does not send when unauthenticated', () => {
    const transport = new FakeTransport();
    const toasts = createToastStore();
    const prefs = createPrefsStore({
      transport,
      toasts,
      storage: { getItem: () => null, setItem: () => undefined },
      matchMedia: () => ({ matches: false }),
      isAuthenticated: () => false,
    });
    prefs.set({ muted: true });
    expect(prefs.get().settings.muted).toBe(true);
    expect(transport.callsOf('patchSettings')).toHaveLength(0);
  });

  it('loads device cache and resolves motionReduced from media query', () => {
    const s = setup({ matches: true });
    expect(s.prefs.get().motionReduced).toBe(true);
    s.prefs.set({ reducedMotion: 'off' });
    expect(s.prefs.get().motionReduced).toBe(false);
    s.prefs.set({ reducedMotion: 'system' });
    s.mq.matches = false;
    s.fire();
    expect(s.prefs.get().motionReduced).toBe(false);
    s.prefs.set({ reducedMotion: 'on' });
    expect(s.prefs.get().motionReduced).toBe(true);

    const data = new Map([[PREFS_STORAGE_KEY, JSON.stringify({ muted: true, volume: 0.2, reducedMotion: 'on' })]]);
    const p = createPrefsStore({
      transport: new FakeTransport(),
      toasts: createToastStore(),
      storage: { getItem: (k) => data.get(k) ?? null, setItem: () => undefined },
      matchMedia: () => ({ matches: false }),
    });
    expect(p.get().settings).toMatchObject({ muted: true, volume: 0.2, reducedMotion: 'on' });
    expect(p.get().motionReduced).toBe(true);
  });
});
