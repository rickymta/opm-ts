import { describe, expect, it } from 'vitest';
import { ApiFailure } from '../api/transport';
import { FakeTransport, deferred } from '../api/testing/fakeTransport';
import { createGame } from './game';
import { syncGuildIfStale } from './hooks';
import { memberView } from './testing/guildFixtures';

function setup() {
  const transport = new FakeTransport();
  const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
  const game = createGame(transport, { storage });
  transport.emit('guildUpdated', memberView());
  game.guild.markStale();
  return { transport, game };
}

describe('syncGuildIfStale (single-flight, không lặp khi lỗi)', () => {
  it('không gọi khi chưa có view hoặc view không cũ', () => {
    const transport = new FakeTransport();
    const game = createGame(transport, { storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
    syncGuildIfStale(game);
    transport.emit('guildUpdated', memberView());
    syncGuildIfStale(game);
    expect(transport.callsOf('guildSync')).toHaveLength(0);
  });

  it('nhiều nơi gọi cùng lúc chỉ gửi một guildSync', () => {
    const { transport, game } = setup();
    const d = deferred();
    transport.responders.guildSync = () => d.promise;
    syncGuildIfStale(game);
    syncGuildIfStale(game);
    syncGuildIfStale(game);
    expect(transport.callsOf('guildSync')).toHaveLength(1);
  });

  it('lỗi 429 ⇒ không thử lại trong 30 s, sau đó mới thử lại', async () => {
    const { transport, game } = setup();
    transport.responders.guildSync = () => Promise.reject(new ApiFailure(429, 'rateLimited'));
    let now = 1_000_000;
    syncGuildIfStale(game, () => now);
    await new Promise((r) => setTimeout(r, 0));
    now += 10_000;
    syncGuildIfStale(game, () => now);
    expect(transport.callsOf('guildSync')).toHaveLength(1);
    now += 25_000;
    syncGuildIfStale(game, () => now);
    expect(transport.callsOf('guildSync')).toHaveLength(2);
    expect(game.toasts.get().toasts).toHaveLength(0); // 429 là lỗi nghiệp vụ: không toast "Thử lại"
  });
});
