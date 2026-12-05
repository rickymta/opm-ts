import { describe, expect, it, vi } from 'vitest';
import { ApiFailure } from '../api/transport';
import { FakeTransport, deferred } from '../api/testing/fakeTransport';
import type { AuthResponse } from '../contracts/api';
import { AUTH_STORAGE_KEY, createAuthStore } from './authStore';

class MemStorage {
  data = new Map<string, string>();
  writes: string[] = [];
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => {
    this.writes.push(v);
    this.data.set(k, v);
  };
  removeItem = (k: string) => {
    this.data.delete(k);
  };
}

const NOW = Date.parse('2026-01-01T00:00:00Z');
const res = (expiresAt = '2026-01-02T00:00:00Z'): AuthResponse => ({
  token: 'jwt-1',
  expiresAt,
  user: { id: 'u1', username: 'quan' },
});

function setup() {
  const transport = new FakeTransport();
  const storage = new MemStorage();
  const onSignedIn = vi.fn();
  const onSignedOut = vi.fn();
  const scheduled: Array<{ fn: () => void; ms: number; cleared: boolean }> = [];
  const timers = {
    setTimer: (fn: () => void, ms: number) => {
      const entry = { fn, ms, cleared: false };
      scheduled.push(entry);
      return entry;
    },
    clearTimer: (h: unknown) => {
      (h as { cleared: boolean }).cleared = true;
    },
  };
  const auth = createAuthStore({ transport, storage, now: () => NOW, timers, onSignedIn, onSignedOut });
  return { transport, storage, auth, onSignedIn, onSignedOut, scheduled };
}

describe('authStore', () => {
  it('login success persists, sets token, trims username, never stores password', async () => {
    const { transport, storage, auth, onSignedIn } = setup();
    transport.responders.login = () => res();
    expect(await auth.login('  quan ', 'secret-pass')).toBe(true);
    expect(auth.get()).toMatchObject({ status: 'authenticated', user: { username: 'quan' }, error: null });
    expect(transport.token).toBe('jwt-1');
    expect(transport.callsOf('login')[0]!.args[0]).toEqual({ username: 'quan', password: 'secret-pass' });
    expect(onSignedIn).toHaveBeenCalledTimes(1);
    const saved = storage.getItem(AUTH_STORAGE_KEY)!;
    expect(JSON.parse(saved)).toEqual({ token: 'jwt-1', expiresAt: res().expiresAt, user: res().user });
    expect(storage.writes.join('')).not.toContain('secret-pass');
  });

  it('register uses transport.register', async () => {
    const { transport, auth } = setup();
    transport.responders.register = () => res();
    expect(await auth.register('quan', 'password1')).toBe(true);
    expect(transport.callsOf('register')).toHaveLength(1);
  });

  it('login failure returns false with error code and stays anonymous', async () => {
    const { transport, storage, auth } = setup();
    transport.responders.login = () => Promise.reject(new ApiFailure(401, 'invalidCredentials'));
    expect(await auth.login('quan', 'bad')).toBe(false);
    expect(auth.get()).toMatchObject({ status: 'anonymous', error: 'invalidCredentials' });
    expect(storage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    auth.clearError();
    expect(auth.get().error).toBeNull();
  });

  it('ignores a second call while one is in flight', async () => {
    const { transport, auth } = setup();
    const d = deferred<AuthResponse>();
    transport.responders.login = () => d.promise;
    const first = auth.login('a', 'b');
    expect(auth.get().status).toBe('authenticating');
    expect(await auth.login('a', 'b')).toBe(false);
    d.resolve(res());
    expect(await first).toBe(true);
    expect(transport.callsOf('login')).toHaveLength(1);
  });

  it('restore: valid session', () => {
    const { transport, storage, auth, onSignedIn } = setup();
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: 't', expiresAt: res().expiresAt, user: res().user }));
    auth.restore();
    expect(auth.get().status).toBe('authenticated');
    expect(transport.token).toBe('t');
    expect(onSignedIn).toHaveBeenCalled();
  });

  it('restore: expired → removed + sessionExpired notice', () => {
    const { storage, auth, onSignedIn } = setup();
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: 't', expiresAt: '2025-12-31T00:00:00Z', user: res().user }));
    auth.restore();
    expect(auth.get()).toMatchObject({ status: 'anonymous', notice: 'sessionExpired' });
    expect(storage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('restore: corrupt → removed, anonymous, no notice', () => {
    const { storage, auth } = setup();
    storage.setItem(AUTH_STORAGE_KEY, '{not json');
    auth.restore();
    expect(auth.get()).toMatchObject({ status: 'anonymous', notice: null });
    expect(storage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('401 while authenticated → anonymous + sessionExpired + cleared', async () => {
    const { transport, storage, auth, onSignedOut } = setup();
    transport.responders.login = () => res();
    await auth.login('quan', 'password1');
    transport.fireUnauthorized();
    expect(auth.get()).toMatchObject({ status: 'anonymous', notice: 'sessionExpired', user: null });
    expect(transport.token).toBeNull();
    expect(storage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    transport.fireUnauthorized();
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it('passes the token expiry (epoch ms) to the transport', async () => {
    const { transport, auth } = setup();
    transport.responders.login = () => res();
    await auth.login('quan', 'password1');
    expect(transport.tokenExpiresAt).toBe(Date.parse(res().expiresAt));
  });

  it('schedules a timer for expiresAt that signs out with sessionExpired when it fires', async () => {
    const { transport, storage, auth, scheduled, onSignedOut } = setup();
    transport.responders.login = () => res();
    await auth.login('quan', 'password1');
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]!.ms).toBe(Date.parse(res().expiresAt) - NOW);
    scheduled[0]!.fn();
    expect(auth.get()).toMatchObject({ status: 'anonymous', notice: 'sessionExpired', user: null });
    expect(transport.token).toBeNull();
    expect(storage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it('restore schedules the timer too; logout cancels it', () => {
    const { storage, auth, scheduled } = setup();
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: 't', expiresAt: res().expiresAt, user: res().user }));
    auth.restore();
    expect(scheduled).toHaveLength(1);
    auth.logout();
    expect(scheduled[0]!.cleared).toBe(true);
  });

  it('logout clears everything without notice', async () => {
    const { transport, storage, auth, onSignedOut } = setup();
    transport.responders.login = () => res();
    await auth.login('quan', 'password1');
    auth.logout();
    expect(auth.get()).toMatchObject({ status: 'anonymous', notice: null });
    expect(transport.token).toBeNull();
    expect(storage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it('survives throwing storage', async () => {
    const transport = new FakeTransport();
    const bad = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    const auth = createAuthStore({ transport, storage: bad, now: () => NOW });
    auth.restore();
    transport.responders.login = () => res();
    expect(await auth.login('quan', 'password1')).toBe(true);
    auth.logout();
  });
});
