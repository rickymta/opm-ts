/** Controller dựng trạng thái tĩnh (render phía server, không có DOM); phần theo hiệu ứng nằm ở helper thuần trong logic.test.ts. */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProfileView } from '../../../../contracts/api';
import { CATALOG } from '../../../../api/mock/content';
import { derive, scenarioProfile } from '../../../../api/mock/profile';
import { FakeTransport } from '../../../../api/testing/fakeTransport';
import { createGame } from '../../../../state/game';
import { GameProvider } from '../../../../state/hooks';
import { useSupplyController } from './useSupplyController';
import type { SupplyController } from './useSupplyController';

async function run(mutate: (p: ReturnType<typeof scenarioProfile>) => void, scenario: 'fresh' | 'mid' = 'mid'): Promise<SupplyController> {
  const transport = new FakeTransport();
  transport.responders.getContent = () => CATALOG;
  const mem = new Map<string, string>();
  const game = createGame(transport, { storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) } });
  await game.content.load();
  const profile = scenarioProfile(scenario);
  mutate(profile);
  const now = Date.now();
  const view: ProfileView = {
    user: { id: 'u', username: 'u' }, profile, derived: derive(profile, now), activeBattleId: null, serverNow: new Date(now).toISOString(),
  };
  transport.emit('profileUpdated', view);
  let out: SupplyController | null = null;
  function Probe() { out = useSupplyController(); return null; }
  renderToString(createElement(GameProvider, { game, children: createElement(Probe) }));
  return out as unknown as SupplyController;
}

describe('useSupplyController (trạng thái tĩnh)', () => {
  it('khoá: lý do + đích + nhãn; không nhận được', async () => {
    const c = await run(() => undefined, 'fresh');
    expect(c.unlocked).toBe(false);
    expect(c.lockText).toContain('1-3');
    expect(c.lockTarget).toEqual({ name: 'campaign', stageId: 'z1s1' });
    expect(c.lockGoLabel).toBe('Tới màn 1-1');
    expect(c.canCollect).toBe(false);
  });

  it('mở, anchor null: kho đầy sẵn, firstFill, 5 bậc, nhận được, rương sẵn sàng', async () => {
    const c = await run(() => undefined);
    expect(c.unlocked).toBe(true);
    expect(c.firstFill).toBe(true);
    expect(c.isFull).toBe(true);
    expect(c.stored).toBe(c.cap);
    expect(c.fillLevel).toBe(5);
    expect(c.fullInText).toBeNull();
    expect(c.canCollect).toBe(true);
    expect(c.daily.available).toBe(true);
    expect(c.daily.nextInText).toBeNull();
  });

  it('kho trống: nút tắt, còn đếm ngược tới lúc đầy; rương đã nhận có đếm ngược', async () => {
    const c = await run((p) => {
      p.supply.accrualStartAt = new Date(Date.now() - 1000).toISOString(); // vừa nhận → 0 (1 giây chưa đủ 1 đơn vị)
      p.supply.lastDailyDay = '9999-12-31';
    });
    expect(c.stored).toBe(0);
    expect(c.canCollect).toBe(false);
    expect(c.firstFill).toBe(false);
    expect(c.fillLevel).toBe(0);
    expect(c.fullInText).toBe('08:00'); // 8 giờ trừ 1 giây, làm tròn lên phút
    expect(c.daily.available).toBe(false);
    expect(c.daily.nextInText).not.toBeNull();
  });
});
