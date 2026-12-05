import { describe, expect, it } from 'vitest';
import { ApiFailure } from '../api/transport';
import { t } from '../i18n';
import { FakeTransport, deferred } from '../api/testing/fakeTransport';
import { COMMAND_RESEND_SAFETY, createGameCommands } from './gameCommands';
import { createToastStore } from './toastStore';
import { memberView } from './testing/guildFixtures';

function setup() {
  const transport = new FakeTransport();
  const toasts = createToastStore({ timers: { setTimer: () => 0, clearTimer: () => undefined } });
  const commands = createGameCommands({ transport, toasts });
  return { transport, toasts, commands };
}

describe('gameCommands', () => {
  it('returns ok and no toast on success', async () => {
    const { commands, toasts } = setup();
    expect(await commands.levelUp('de_chan')).toEqual({ ok: true });
    expect(toasts.get().toasts).toHaveLength(0);
  });

  it('retryable error on a safe command → toast whose action re-sends the same command with same args', async () => {
    const { transport, toasts, commands } = setup();
    let fail = true;
    transport.responders.signContract = () => (fail ? Promise.reject(new ApiFailure(0, 'network')) : undefined);
    const result = await commands.signContract('c1');
    expect(result).toMatchObject({ ok: false, code: 'network' });
    const [toast] = toasts.get().toasts;
    expect(toast).toMatchObject({ kind: 'error', message: t('error.network'), sticky: true });
    expect(toast!.action!.label).toBe(t('common.retry'));
    fail = false;
    toast!.action!.run();
    await Promise.resolve();
    await Promise.resolve();
    const calls = transport.callsOf('signContract');
    expect(calls).toHaveLength(2);
    expect(calls[1]!.args).toEqual(['c1']);
  });

  const unsafeCalls: Array<[string, (c: ReturnType<typeof setup>['commands']) => Promise<unknown>]> = [
    ['levelUp', (c) => c.levelUp('de_chan')],
    ['resetProfile', (c) => c.resetProfile()],
    ['setFormation', (c) => c.setFormation('campaign', [null, null, null, null, null] as never)],
    ['setPolicy', (c) => c.setPolicy('campaign', 'balanced' as never)],
  ];
  for (const code of ['network', 'saveFailed', 'internal'] as const) {
    it.each(unsafeCalls)('non-idempotent %s + %s → sync, sticky toast without a retry action', async (name, call) => {
      const { transport, toasts, commands } = setup();
      (transport.responders as Record<string, () => unknown>)[name] = () =>
        Promise.reject(new ApiFailure(code === 'network' ? 0 : 500, code));
      const result = (await call(commands)) as { ok: boolean; code: string };
      expect(result).toMatchObject({ ok: false, code });
      expect(transport.callsOf('sync')).toHaveLength(1);
      const list = toasts.get().toasts;
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ message: t('common.unconfirmedSynced'), sticky: true });
      expect(list[0]!.action).toBeUndefined();
      expect(transport.callsOf(name as 'levelUp')).toHaveLength(1);
    });
  }

  it('a failing sync after an unconfirmed command is swallowed', async () => {
    const { transport, toasts, commands } = setup();
    transport.responders.levelUp = () => Promise.reject(new ApiFailure(0, 'network'));
    transport.responders.sync = () => Promise.reject(new ApiFailure(0, 'network'));
    expect(await commands.levelUp('de_chan')).toMatchObject({ ok: false, code: 'network' });
    expect(toasts.get().toasts.map((x) => x.message)).toEqual([t('common.unconfirmedSynced')]);
  });

  it('non-retryable business error on a non-idempotent command still returns without toast or sync', async () => {
    const { transport, toasts, commands } = setup();
    transport.responders.levelUp = () => Promise.reject(new ApiFailure(400, 'notEnoughMaterials', { code: 'notEnoughMaterials' }));
    await commands.levelUp('de_chan');
    expect(toasts.get().toasts).toHaveLength(0);
    expect(transport.callsOf('sync')).toHaveLength(0);
  });

  it('business error is returned without toast', async () => {
    const { transport, toasts, commands } = setup();
    const error = { code: 'notEnoughMaterials' as const };
    transport.responders.levelUp = () => Promise.reject(new ApiFailure(400, 'notEnoughMaterials', error));
    expect(await commands.levelUp('de_chan')).toEqual({ ok: false, code: 'notEnoughMaterials', error });
    expect(toasts.get().toasts).toHaveLength(0);
  });

  it('onboarding commands call the transport with the right args', async () => {
    const { transport, commands } = setup();
    expect(await commands.onboardingCommonSeen()).toEqual({ ok: true });
    expect(await commands.chooseFaction('marine')).toEqual({ ok: true });
    expect(await commands.onboardingMentorSeen()).toEqual({ ok: true });
    expect(transport.callsOf('onboardingCommonSeen')[0]!.args).toEqual([]);
    expect(transport.callsOf('chooseFaction')[0]!.args).toEqual(['marine']);
    expect(transport.callsOf('onboardingMentorSeen')[0]!.args).toEqual([]);
  });

  it('chooseFaction failures are inline: no toast, no sync, result returned', async () => {
    const { transport, toasts, commands } = setup();
    transport.responders.chooseFaction = () => Promise.reject(new ApiFailure(0, 'network'));
    expect(await commands.chooseFaction('pirate')).toMatchObject({ ok: false, code: 'network' });
    const error = { code: 'factionAlreadyChosen' as const };
    transport.responders.chooseFaction = () => Promise.reject(new ApiFailure(409, 'factionAlreadyChosen', error));
    expect(await commands.chooseFaction('pirate')).toEqual({ ok: false, code: 'factionAlreadyChosen', error });
    transport.responders.chooseFaction = () => Promise.reject(new ApiFailure(400, 'validation'));
    expect(await commands.chooseFaction('pirate')).toMatchObject({ ok: false, code: 'validation' });
    expect(toasts.get().toasts).toHaveLength(0);
    expect(transport.callsOf('sync')).toHaveLength(0);
    expect(commands.pending.get()).toEqual({});
    // thử lại của màn hình = gọi lại lệnh
    transport.responders.chooseFaction = () => undefined;
    expect(await commands.chooseFaction('pirate')).toEqual({ ok: true });
    expect(transport.callsOf('chooseFaction')).toHaveLength(4);
  });

  it.each(['onboardingCommonSeen', 'onboardingMentorSeen'] as const)('%s retryable error → retry toast re-sends', async (name) => {
    const { transport, toasts, commands } = setup();
    let fail = true;
    transport.responders[name] = () => (fail ? Promise.reject(new ApiFailure(0, 'network')) : undefined);
    expect(await commands[name]()).toMatchObject({ ok: false, code: 'network' });
    const [toast] = toasts.get().toasts;
    expect(toast).toMatchObject({ kind: 'error', message: t('error.network') });
    fail = false;
    toast!.action!.run();
    await Promise.resolve();
    await Promise.resolve();
    expect(transport.callsOf(name)).toHaveLength(2);
    expect(transport.callsOf('sync')).toHaveLength(0);
  });

  it('pending counts onboarding commands by name', async () => {
    const { transport, commands } = setup();
    const d = deferred();
    transport.responders.chooseFaction = () => d.promise;
    const p = commands.chooseFaction('marine');
    expect(commands.pending.get()).toEqual({ chooseFaction: 1 });
    d.resolve();
    await p;
    expect(commands.pending.get()).toEqual({});
  });

  it('pending counts in-flight commands by name', async () => {
    const { transport, commands } = setup();
    const d1 = deferred();
    const d2 = deferred();
    const queue = [d1, d2];
    transport.responders.signContract = () => queue.shift()!.promise;
    const p1 = commands.signContract('a');
    const p2 = commands.signContract('b');
    expect(commands.pending.get()).toEqual({ signContract: 2 });
    d1.resolve();
    await p1;
    expect(commands.pending.get()).toEqual({ signContract: 1 });
    d2.reject(new ApiFailure(409, 'alreadySigned'));
    await p2;
    expect(commands.pending.get()).toEqual({});
  });

  it('Trạm Tiếp Tế: gọi đúng transport, gửi lại an toàn, lỗi mạng → toast Thử lại', async () => {
    expect(COMMAND_RESEND_SAFETY.collectSupply).toBe('safe');
    expect(COMMAND_RESEND_SAFETY.claimSupplyDaily).toBe('safe');
    const { transport, toasts, commands } = setup();
    expect(await commands.collectSupply()).toEqual({ ok: true });
    expect(await commands.claimSupplyDaily()).toEqual({ ok: true });
    expect(transport.callsOf('collectSupply')).toHaveLength(1);
    expect(transport.callsOf('claimSupplyDaily')).toHaveLength(1);
    transport.responders.collectSupply = () => Promise.reject(new ApiFailure(0, 'network'));
    expect(await commands.collectSupply()).toMatchObject({ ok: false, code: 'network' });
    expect(toasts.get().toasts[0]).toMatchObject({ kind: 'error', message: t('error.network') });
    expect(toasts.get().toasts[0]!.action!.label).toBe(t('common.retry'));
    transport.responders.claimSupplyDaily = () => Promise.reject(new ApiFailure(409, 'supplyDailyClaimed'));
    expect(await commands.claimSupplyDaily()).toMatchObject({ ok: false, code: 'supplyDailyClaimed' });
    expect(transport.callsOf('sync')).toHaveLength(0);
  });
});

describe('gameCommands: Bang Hội (docs/DAC-TA-BANG-HOI.md 5.2)', () => {
  const SAFE = [
    'guildSync', 'createGuild', 'joinGuild', 'leaveGuild', 'disbandGuild', 'promoteMember', 'demoteMember', 'kickMember',
    'transferLeadership', 'donateGuild', 'claimGuildQuest', 'claimGuildReward', 'raidGuildBoss',
  ] as const;
  const UNSAFE = ['updateGuildSettings', 'buyGuildOffer'] as const;

  it('mọi lệnh bang nằm trong COMMAND_RESEND_SAFETY đúng lớp', () => {
    for (const name of SAFE) expect(COMMAND_RESEND_SAFETY[name], name).toBe('safe');
    for (const name of UNSAFE) expect(COMMAND_RESEND_SAFETY[name], name).toBe('unsafe');
  });

  it('mỗi hàm của GameCommands gọi đúng hàm của transport với đối số', async () => {
    const { transport, commands } = setup();
    await commands.guildSync();
    await commands.createGuild({ name: 'Hải Âu', emblemId: 'neo', motto: '' });
    await commands.joinGuild('g1');
    await commands.leaveGuild();
    await commands.disbandGuild();
    await commands.updateGuildSettings({ open: false });
    await commands.promoteMember('u1');
    await commands.demoteMember('u2');
    await commands.kickMember('u3');
    await commands.transferLeadership('u4');
    await commands.donateGuild('large');
    await commands.claimGuildQuest('q_raid');
    await commands.raidGuildBoss('req-1');
    await commands.buyGuildOffer('shop_dv_s');
    await commands.claimGuildReward('c1');
    expect(transport.calls.map((c) => [c.name, ...c.args])).toEqual([
      ['guildSync'], ['createGuild', { name: 'Hải Âu', emblemId: 'neo', motto: '' }], ['joinGuild', 'g1'], ['leaveGuild'], ['disbandGuild'],
      ['updateGuildSettings', { open: false }], ['promoteMember', 'u1'], ['demoteMember', 'u2'], ['kickMember', 'u3'],
      ['transferLeadership', 'u4'], ['donate', 'large'], ['claimGuildQuest', 'q_raid'], ['raidGuildBoss', 'req-1'],
      ['buyGuildOffer', 'shop_dv_s'], ['claimGuildReward', 'c1'],
    ]);
  });

  it('raidGuildBoss: toast "Thử lại" gửi lại ĐÚNG requestId cũ', async () => {
    const { transport, toasts, commands } = setup();
    let fail = true;
    transport.responders.raidGuildBoss = () => (fail ? Promise.reject(new ApiFailure(0, 'network')) : undefined);
    expect(await commands.raidGuildBoss('req-keep')).toMatchObject({ ok: false, code: 'network' });
    fail = false;
    toasts.get().toasts[0]!.action!.run();
    await Promise.resolve();
    await Promise.resolve();
    expect(transport.callsOf('raidGuildBoss').map((c) => c.args)).toEqual([['req-keep'], ['req-keep']]);
    expect(transport.callsOf('sync')).toHaveLength(0);
  });

  it.each(UNSAFE)('%s: lỗi thử lại được → đồng bộ lại + toast không có nút gửi lại', async (name) => {
    const { transport, toasts, commands } = setup();
    (transport.responders as Record<string, () => unknown>)[name === 'buyGuildOffer' ? 'buyGuildOffer' : 'updateGuildSettings'] = () =>
      Promise.reject(new ApiFailure(500, 'saveFailed'));
    const result = name === 'buyGuildOffer' ? await commands.buyGuildOffer('shop_dv_s') : await commands.updateGuildSettings({ notice: 'x' });
    expect(result).toMatchObject({ ok: false, code: 'saveFailed' });
    expect(transport.callsOf('sync')).toHaveLength(1);
    expect(toasts.get().toasts[0]!.action).toBeUndefined();
  });

  it('retry của createGuild nhận guildAlreadyMember mà view đã là Thuyền trưởng ⇒ coi là xong, không toast lỗi', async () => {
    const transport = new FakeTransport();
    const toasts = createToastStore({ timers: { setTimer: () => 0, clearTimer: () => undefined } });
    const commands = createGameCommands({ transport, toasts, guildView: () => memberView() });
    let n = 0;
    transport.responders.createGuild = () => (++n === 1 ? Promise.reject(new ApiFailure(0, 'network')) : Promise.reject(new ApiFailure(409, 'guildAlreadyMember')));
    await commands.createGuild({ name: 'Hải Âu', emblemId: 'neo', motto: '' });
    toasts.get().toasts[0]!.action!.run();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(transport.callsOf('createGuild')).toHaveLength(2);
    expect(toasts.get().toasts.filter((x) => x.message === t('error.guildAlreadyMember'))).toHaveLength(0);
  });

  it('retry: view chưa phản ánh ⇒ chờ guildUpdated kế tiếp rồi mới quyết định (donate đã commit)', async () => {
    const transport = new FakeTransport();
    const toasts = createToastStore({ timers: { setTimer: () => 0, clearTimer: () => undefined } });
    const { createGame } = await import('./game');
    const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    const game = createGame(transport, { storage });
    transport.emit('guildUpdated', memberView()); // chưa góp
    let n = 0;
    transport.responders.donate = () => (++n === 1 ? Promise.reject(new ApiFailure(0, 'network')) : Promise.reject(new ApiFailure(409, 'guildDonationLimit')));
    // guildSync (do settleGuildView gọi) mang về view ĐÃ góp
    transport.responders.guildSync = () => {
      transport.emit('guildUpdated', memberView({ serverNow: '2026-12-01T10:00:05.000Z', personal: { ...memberView().personal, revision: 2, today: { ...memberView().personal.today, donationTier: 'small' } } }));
    };
    const first = await game.commands.donateGuild('small');
    expect(first).toMatchObject({ ok: false, code: 'network' });
    game.toasts.get().toasts[0]!.action!.run();
    await new Promise((r) => setTimeout(r, 20));
    expect(transport.callsOf('guildSync')).toHaveLength(1);
    expect(game.toasts.get().toasts.filter((x) => x.message === t('error.guildDonationLimit'))).toHaveLength(0);
    void toasts;
  });

  it('retry: sau thời hạn chờ mà view vẫn chưa đổi ⇒ vẫn là lỗi nghiệp vụ (không chặn mãi)', async () => {
    const { resendCandidate } = await import('./guildStore');
    expect(resendCandidate('donateGuild', 'guildDonationLimit')).toBe(true);
    expect(resendCandidate('claimGuildQuest', 'guildQuestClaimed')).toBe(false);
  });
});
