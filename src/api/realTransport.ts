/** Transport thật: HTTP (lệnh) + SignalR (trạng thái). */
import { createCommands } from './commands';
import { createHttp } from './http';
import { createHub } from './hub';
import type { GameTransport } from './transport';

export function createRealTransport(): GameTransport {
  let token: string | null = null;
  let tokenExpiry: number | null = null;
  const unauthorizedHandlers = new Set<() => void>();
  const fireUnauthorized = () => {
    for (const handler of [...unauthorizedHandlers]) handler();
  };

  const http = createHttp({ getToken: () => token, onUnauthorized: fireUnauthorized });
  const commands = createCommands(http);
  const hub = createHub({
    getToken: () => token,
    getTokenExpiry: () => tokenExpiry,
    onUnauthorized: fireUnauthorized,
    onConnected: () => {
      // Đồng bộ lại hồ sơ/trận dở; lỗi không làm hỏng — UI hiện trạng thái kết nối.
      commands.sync().catch(() => undefined);
    },
  });

  return {
    setToken(next, expiresAt) {
      token = next;
      tokenExpiry = next !== null && typeof expiresAt === 'number' && !Number.isNaN(expiresAt) ? expiresAt : null;
    },
    onUnauthorized(handler) {
      unauthorizedHandlers.add(handler);
      return () => {
        unauthorizedHandlers.delete(handler);
      };
    },
    ...commands,
    connect: () => hub.start(),
    disconnect: () => hub.stop(),
    on: (event, handler) => hub.on(event, handler),
    getConnectionState: () => hub.getState(),
    onConnectionState: (handler) => hub.onState(handler),
  };
}
