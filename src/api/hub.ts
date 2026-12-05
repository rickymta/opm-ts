/** Bọc SignalR: trạng thái kết nối, tự kết nối lại không bỏ cuộc, báo 401. */
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import type { HubConnection, IRetryPolicy } from '@microsoft/signalr';
import { HUB_PATH } from '../contracts/api';
import type { HubServerToClient } from '../contracts/api';
import type { ConnectionState } from './transport';

export interface HubOptions {
  getToken: () => string | null;
  /** Gọi sau lần kết nối đầu VÀ sau mỗi lần kết nối lại. */
  onConnected: () => void;
  onUnauthorized: () => void;
  /** Thời điểm token hết hạn (epoch ms); null/không có = không biết. Hết hạn → ngừng thử lại + `onUnauthorized`. */
  getTokenExpiry?: () => number | null;
  /** Chỉ dành cho test: đồng hồ. */
  now?: () => number;
  /** Chỉ dành cho test: thay cách dựng connection (nhận cả chính sách tự kết nối lại để test gọi trực tiếp). */
  buildConnection?: (hooks: { accessTokenFactory: () => string; retryPolicy: IRetryPolicy }) => HubConnection;
}

export interface Hub {
  start(): Promise<void>;
  stop(): Promise<void>;
  on<K extends keyof HubServerToClient>(event: K, handler: HubServerToClient[K]): () => void;
  getState(): ConnectionState;
  onState(handler: (state: ConnectionState) => void): () => void;
}

const RECONNECT_DELAYS = [0, 1000, 2000, 5000];
const RECONNECT_CAP = 10000;
const RETRY_DELAYS = [1000, 2000, 5000, 10000];

const EVENT_NAMES: (keyof HubServerToClient)[] = ['profileUpdated', 'battleUpdated', 'battleEnded', 'guildUpdated'];

function isUnauthorized(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { statusCode?: unknown }).statusCode;
  if (status === 401) return true;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message.includes('401');
}

export function createHub(options: HubOptions): Hub {
  const handlers: { [K in keyof HubServerToClient]: Set<HubServerToClient[K]> } = {
    profileUpdated: new Set(),
    battleUpdated: new Set(),
    battleEnded: new Set(),
    guildUpdated: new Set(),
  };
  const stateHandlers = new Set<(state: ConnectionState) => void>();
  let state: ConnectionState = 'idle';
  let connection: HubConnection | null = null;
  let running = false;
  let generation = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  const now = options.now ?? Date.now;

  function isExpired(): boolean {
    const expiry = options.getTokenExpiry?.() ?? null;
    return expiry !== null && expiry <= now();
  }

  /** Dừng hẳn (token hết hạn / 401): không thử lại nữa, báo `onUnauthorized` ĐÚNG MỘT LẦN. */
  function giveUp(): void {
    if (!running) return;
    running = false;
    generation += 1;
    clearRetry();
    setState('disconnected');
    const conn = connection;
    if (conn) void Promise.resolve().then(() => conn.stop()).catch(() => undefined);
    options.onUnauthorized();
  }

  const retryPolicy: IRetryPolicy = {
    nextRetryDelayInMilliseconds(ctx) {
      if (running && isExpired()) {
        giveUp();
        return null;
      }
      return RECONNECT_DELAYS[ctx.previousRetryCount] ?? RECONNECT_CAP;
    },
  };

  function setState(next: ConnectionState): void {
    if (state === next) return;
    state = next;
    for (const handler of [...stateHandlers]) handler(next);
  }

  function clearRetry(): void {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function getConnection(): HubConnection {
    if (connection) return connection;
    const accessTokenFactory = () => options.getToken() ?? '';
    const conn =
      options.buildConnection?.({ accessTokenFactory, retryPolicy }) ??
      new HubConnectionBuilder()
        .withUrl(HUB_PATH, { accessTokenFactory })
        .withAutomaticReconnect(retryPolicy)
        .configureLogging(LogLevel.Warning)
        .build();
    for (const name of EVENT_NAMES) {
      conn.on(name, (...args: unknown[]) => {
        for (const handler of [...handlers[name]]) (handler as (...a: unknown[]) => void)(...args);
      });
    }
    conn.onreconnecting((error) => {
      if (!running) return;
      if (isUnauthorized(error)) {
        giveUp();
        return;
      }
      setState('reconnecting');
    });
    conn.onreconnected(() => {
      if (!running) return;
      setState('connected');
      options.onConnected();
    });
    conn.onclose((error) => {
      if (!running) return;
      if (isUnauthorized(error) || isExpired()) {
        giveUp();
        return;
      }
      setState('disconnected');
      scheduleRetry();
    });
    connection = conn;
    return conn;
  }

  function scheduleRetry(): void {
    if (!running || retryTimer !== null) return;
    if (isExpired()) {
      giveUp();
      return;
    }
    const delay = RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)] ?? RECONNECT_CAP;
    attempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void connect();
    }, delay);
  }

  async function connect(): Promise<void> {
    if (!running) return;
    if (isExpired()) {
      giveUp();
      return;
    }
    const gen = generation;
    const conn = getConnection();
    setState('connecting');
    try {
      await conn.start();
    } catch (error) {
      if (!running || gen !== generation) return;
      if (isUnauthorized(error)) {
        giveUp();
        return;
      }
      setState('disconnected');
      scheduleRetry();
      return;
    }
    if (!running || gen !== generation) return;
    attempt = 0;
    setState('connected');
    options.onConnected();
  }

  return {
    async start() {
      if (running) return;
      running = true;
      generation += 1;
      attempt = 0;
      await connect();
    },
    async stop() {
      running = false;
      generation += 1;
      clearRetry();
      const conn = connection;
      setState('idle');
      if (conn) {
        try {
          await conn.stop();
        } catch {
          // bỏ qua lỗi khi đóng
        }
      }
    },
    on(event, handler) {
      const set = handlers[event] as Set<typeof handler>;
      set.add(handler);
      return () => {
        set.delete(handler);
      };
    },
    getState: () => state,
    onState(handler) {
      stateHandlers.add(handler);
      return () => {
        stateHandlers.delete(handler);
      };
    },
  };
}
