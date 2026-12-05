import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubConnection, IRetryPolicy } from '@microsoft/signalr';
import { createHub } from './hub';
import type { HubOptions } from './hub';

class FakeConn {
  start = vi.fn<() => Promise<void>>(async () => undefined);
  stop = vi.fn<() => Promise<void>>(async () => undefined);
  on = vi.fn();
  closeCbs: Array<(e?: Error) => void> = [];
  reconnectingCbs: Array<(e?: Error) => void> = [];
  reconnectedCbs: Array<(id?: string) => void> = [];
  onclose(cb: (e?: Error) => void) {
    this.closeCbs.push(cb);
  }
  onreconnecting(cb: (e?: Error) => void) {
    this.reconnectingCbs.push(cb);
  }
  onreconnected(cb: (id?: string) => void) {
    this.reconnectedCbs.push(cb);
  }
  fireClose(e?: Error) {
    for (const cb of this.closeCbs) cb(e);
  }
  fireReconnecting(e?: Error) {
    for (const cb of this.reconnectingCbs) cb(e);
  }
}

const unauthorized = () => Object.assign(new Error('Unauthorized: Status code 401'), { statusCode: 401 });
const ctx = (previousRetryCount = 0) => ({
  previousRetryCount,
  elapsedMilliseconds: 0,
  retryReason: new Error('x'),
});

function setup(opts: { expiry?: number | null } = {}) {
  const conn = new FakeConn();
  let policy!: IRetryPolicy;
  let clock = 1000;
  const onUnauthorized = vi.fn();
  const onConnected = vi.fn();
  const options: HubOptions = {
    getToken: () => 'tok',
    onConnected,
    onUnauthorized,
    getTokenExpiry: () => opts.expiry ?? null,
    now: () => clock,
    buildConnection: (hooks) => {
      policy = hooks.retryPolicy;
      return conn as unknown as HubConnection;
    },
  };
  const hub = createHub(options);
  return { conn, hub, onUnauthorized, onConnected, policy: () => policy, setClock: (n: number) => (clock = n) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('hub with an expired / rejected token', () => {
  it('automatic-reconnect policy stops (null) once the token is expired and reports unauthorized once', async () => {
    const s = setup({ expiry: 5000 });
    await s.hub.start();
    expect(s.hub.getState()).toBe('connected');
    expect(s.policy().nextRetryDelayInMilliseconds(ctx(0))).toBe(0);
    expect(s.onUnauthorized).not.toHaveBeenCalled();
    s.setClock(6000);
    expect(s.policy().nextRetryDelayInMilliseconds(ctx(1))).toBeNull();
    expect(s.hub.getState()).toBe('disconnected');
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
    // SignalR then closes the connection: must not retry nor report again
    s.conn.fireClose(new Error('closed'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.conn.start).toHaveBeenCalledTimes(1);
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('401 on start → disconnected, onUnauthorized once, no retry', async () => {
    const s = setup();
    s.conn.start.mockRejectedValueOnce(unauthorized());
    await s.hub.start();
    expect(s.hub.getState()).toBe('disconnected');
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.conn.start).toHaveBeenCalledTimes(1);
  });

  it('onclose carrying 401 after a failed automatic reconnect → unauthorized once, no manual retry', async () => {
    const s = setup();
    await s.hub.start();
    s.conn.fireReconnecting(new Error('lost'));
    expect(s.hub.getState()).toBe('reconnecting');
    s.conn.fireClose(unauthorized());
    expect(s.hub.getState()).toBe('disconnected');
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.conn.start).toHaveBeenCalledTimes(1);
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('onreconnecting carrying 401 → stop, unauthorized once', async () => {
    const s = setup();
    await s.hub.start();
    s.conn.fireReconnecting(unauthorized());
    expect(s.hub.getState()).toBe('disconnected');
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
    s.conn.fireClose(unauthorized());
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('a non-401 close still retries with backoff', async () => {
    const s = setup();
    await s.hub.start();
    s.conn.fireClose(new Error('boom'));
    expect(s.hub.getState()).toBe('disconnected');
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.conn.start).toHaveBeenCalledTimes(2);
    expect(s.onUnauthorized).not.toHaveBeenCalled();
  });

  it('expiry reached while waiting for a manual retry → gives up instead of reconnecting', async () => {
    const s = setup({ expiry: 5000 });
    await s.hub.start();
    s.conn.fireClose(new Error('boom'));
    s.setClock(6000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.conn.start).toHaveBeenCalledTimes(1);
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
    expect(s.hub.getState()).toBe('disconnected');
  });
});

describe('hub events', () => {
  it('guildUpdated được đăng ký trên kết nối và chuyển tới handler', async () => {
    const s = setup();
    await s.hub.start();
    const names = s.conn.on.mock.calls.map((call) => call[0] as string);
    expect(names).toContain('guildUpdated');
    const received: unknown[] = [];
    const off = s.hub.on('guildUpdated', (view) => received.push(view));
    const register = s.conn.on.mock.calls.find((call) => call[0] === 'guildUpdated');
    const view = { serverNow: 'x' };
    (register![1] as (...a: unknown[]) => void)(view);
    expect(received).toEqual([view]);
    off();
    (register![1] as (...a: unknown[]) => void)(view);
    expect(received).toHaveLength(1);
  });
});
