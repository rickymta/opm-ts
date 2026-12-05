import { describe, expect, it } from 'vitest';
import { FakeTransport, deferred } from '../api/testing/fakeTransport';
import { ApiFailure } from '../api/transport';
import type { BattleUpdate, ProfileView } from '../contracts/api';
import type { BattleEvent, BattleResult } from '../contracts/battle';
import type { BattleReport } from '../contracts/profile';
import { createBattleStore } from './battleStore';
import {
  ManualScheduler,
  allyUnit,
  damageEv,
  enemyUnit,
  flush,
  makeFakePrefs,
  makeFakeToasts,
  makeUpdate,
  makeView,
  openingUpdate,
} from './testing/battleFixtures';
import type { Settings } from '../contracts/profile';

const skillUsed: BattleEvent = {
  type: 'skillUsed',
  uid: 'a1',
  skillId: 'basic_a',
  kind: 'basic',
  targetSide: 'enemy',
  targetSlot: 0,
  shape: 'single',
  slots: [0],
  vfx: 'strike',
};

function setup(opts: { settings?: Partial<Settings>; attached?: boolean; autoAllowed?: boolean } = {}) {
  const transport = new FakeTransport();
  const sched = new ManualScheduler();
  const prefs = makeFakePrefs(opts.settings);
  const toasts = makeFakeToasts();
  const store = createBattleStore({ transport, prefs, toasts, scheduler: sched });
  if (opts.attached !== false) store.setAttached(true, { autoAllowed: opts.autoAllowed ?? true });
  return { transport, sched, prefs, toasts, store };
}
type Ctx = ReturnType<typeof setup>;

/** Cập nhật sau hành động: e1 mất máu (seq 2, baseSeq 1). */
function followUp(overrides: Partial<BattleUpdate> = {}): BattleUpdate {
  return makeUpdate({
    baseSeq: 1,
    seq: 2,
    events: [skillUsed, damageEv('e1', 30)],
    view: makeView({ units: [allyUnit(), enemyUnit({ hp: 30 })] }),
    ...overrides,
  });
}

async function openBattle(ctx: Ctx): Promise<void> {
  ctx.transport.emit('battleUpdated', openingUpdate());
  await ctx.sched.drain({ skipWatchdog: true });
}

const sentBodies = (ctx: Ctx) => ctx.transport.callsOf('battleAction').map((c) => c.args[1]);

function makeReport(overrides: Partial<BattleReport> = {}): BattleReport {
  const side = {
    damageDealt: 0,
    damageTaken: 0,
    healingDone: 0,
    shieldGiven: 0,
    shieldAbsorbed: 0,
    energyGained: 0,
    energySpent: 0,
    energyWasted: 0,
    skillsUsed: 0,
    basicsUsed: 0,
    unitsLost: 0,
    fizzles: 0,
    statusesApplied: {},
  };
  const result: BattleResult = { outcome: 'victory', reason: 'enemiesDefeated', rounds: 2, allyScore: 1, enemyScore: 0 };
  return {
    battleId: 'b1',
    mode: 'stage',
    contentId: 'z1s1',
    runId: 'r1',
    result,
    stats: { sides: { ally: side, enemy: side }, units: {} },
    granted: [],
    unlockedHeroes: [],
    ratingDelta: 0,
    forfeited: false,
    explanation: [],
    hints: [],
    campaignJustCompleted: false,
    ...overrides,
  };
}

function endedUpdate(): BattleUpdate {
  const result: BattleResult = { outcome: 'victory', reason: 'enemiesDefeated', rounds: 2, allyScore: 1, enemyScore: 0 };
  return makeUpdate({
    baseSeq: 1,
    seq: 2,
    events: [skillUsed, damageEv('e1', 0), { type: 'ko', uid: 'e1', byUid: 'a1' }, { type: 'battleEnd', result }],
    view: makeView({
      units: [allyUnit(), enemyUnit({ hp: 0, alive: false })],
      activeUid: null,
      phase: 'ended',
      result,
    }),
  });
}

describe('playback', () => {
  it('plays one group at a time in order; scene follows; commit sets view and clears step', async () => {
    const ctx = setup();
    const { store, sched, transport } = ctx;
    transport.emit('battleUpdated', openingUpdate());
    let s = store.get();
    expect(s.playing).toBe(true);
    expect(s.locked).toBe(true);
    expect(s.view).toBeNull();
    expect(s.step?.kind).toBe('battleStart');
    expect(s.step?.duration).toBe(700);
    expect(s.scene?.units.map((u) => u.uid)).toEqual(['a1']);

    expect(await sched.next()).toBe(700);
    s = store.get();
    expect(s.step?.kind).toBe('waveStart');
    expect(s.scene?.units.map((u) => u.uid)).toEqual(['a1', 'e1']);
    await sched.next();
    expect(store.get().step?.kind).toBe('roundStart');
    expect(store.get().scene?.round).toBe(1);
    await sched.next();
    expect(store.get().step?.kind).toBe('turnStart');
    expect(store.get().scene?.activeUid).toBe('a1');
    await sched.next();

    s = store.get();
    expect(s.step).toBeNull();
    expect(s.playing).toBe(false);
    expect(s.locked).toBe(false);
    expect(s.view).not.toBeNull();
    expect(s.seq).toBe(1);
    expect(s.battleId).toBe('b1');
    expect(s.mode).toBe('stage');
    expect(s.log.map((l) => l.event.type)).toEqual(['battleStart', 'waveStart', 'roundStart', 'turnStart']);
    expect(Object.keys(s.directory).sort()).toEqual(['a1', 'e1']);
  });

  it('applies hp, shield, status and ko to the scene step by step', async () => {
    const ctx = setup();
    const { store, sched, transport } = ctx;
    await openBattle(ctx);
    const result: BattleResult = { outcome: 'victory', reason: 'enemiesDefeated', rounds: 1, allyScore: 1, enemyScore: 0 };
    const events: BattleEvent[] = [
      skillUsed,
      damageEv('e1', 20, { shieldAfter: 0 }),
      { type: 'statusApplied', sourceUid: 'a1', targetUid: 'e1', status: 'mark', remaining: 2, value: 10 },
      { type: 'shield', sourceUid: 'a1', targetUid: 'a1', amount: 5, shieldAfter: 5, cause: 'skill' },
      damageEv('e1', 0),
      { type: 'ko', uid: 'e1', byUid: 'a1' },
      { type: 'battleEnd', result },
    ];
    transport.emit(
      'battleUpdated',
      makeUpdate({ baseSeq: 1, seq: 2, events, view: makeView({ units: [allyUnit(), enemyUnit({ hp: 0, alive: false })], phase: 'ended', activeUid: null, result }) }),
    );
    const e1 = () => store.get().scene?.units.find((u) => u.uid === 'e1');
    const a1 = () => store.get().scene?.units.find((u) => u.uid === 'a1');
    expect(store.get().step?.kind).toBe('skillUsed');
    await sched.next();
    expect(e1()?.hp).toBe(20);
    await sched.next();
    expect(e1()?.statuses.map((x) => x.id)).toEqual(['mark']);
    await sched.next();
    expect(a1()?.shield).toBe(5);
    await sched.next();
    expect(e1()?.hp).toBe(0);
    await sched.next();
    expect(e1()?.alive).toBe(false);
    expect(e1()?.statuses).toEqual([]);
    await sched.next();
    expect(store.get().scene?.result?.outcome).toBe('victory');
    await sched.next();
    expect(store.get().view?.phase).toBe('ended');
    expect(store.get().scene?.activeUid).toBeNull();
  });

  it('plays grouped area damage as a single step', async () => {
    const ctx = setup();
    const { store, sched, transport } = ctx;
    const base = makeView({ units: [allyUnit(), enemyUnit(), enemyUnit({ uid: 'e2', slot: 3 })] });
    transport.emit('battleUpdated', openingUpdate({ view: base }));
    await sched.drain({ skipWatchdog: true });
    transport.emit(
      'battleUpdated',
      makeUpdate({
        baseSeq: 1,
        seq: 2,
        events: [skillUsed, damageEv('e1', 30), damageEv('e2', 25)],
        view: makeView({ units: [allyUnit(), enemyUnit({ hp: 30 }), enemyUnit({ uid: 'e2', slot: 3, hp: 25 })] }),
      }),
    );
    expect(store.get().step?.kind).toBe('skillUsed');
    await sched.next();
    const step = store.get().step;
    expect(step?.kind).toBe('damage');
    expect(step?.events).toHaveLength(2);
    const hp = (uid: string) => store.get().scene?.units.find((u) => u.uid === uid)?.hp;
    expect(hp('e1')).toBe(30);
    expect(hp('e2')).toBe(25);
    await sched.next();
    expect(store.get().playing).toBe(false);
    expect(store.get().log.filter((l) => l.event.type === 'damage')).toHaveLength(2);
  });

  it('ignores an update with seq <= current (duplicate delivery)', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const before = ctx.store.get();
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(ctx.store.get()).toBe(before);
    expect(ctx.sched.pending).toHaveLength(0);
    ctx.transport.emit('battleUpdated', makeUpdate({ baseSeq: 0, seq: 0, events: [] }));
    expect(ctx.store.get()).toBe(before);
  });

  it('queues back-to-back updates and plays them sequentially', async () => {
    const ctx = setup();
    const { store, sched, transport } = ctx;
    await openBattle(ctx);
    const u2 = followUp();
    const u3 = makeUpdate({
      baseSeq: 2,
      seq: 3,
      events: [{ type: 'roundStart', round: 2, order: ['a1', 'e1'] }, { type: 'turnStart', uid: 'a1', round: 2 }],
      view: makeView({ round: 2, units: [allyUnit(), enemyUnit({ hp: 30 })] }),
    });
    transport.emit('battleUpdated', u2);
    transport.emit('battleUpdated', u3);
    expect(store.get().seq).toBe(3);
    expect(store.get().playing).toBe(true);
    expect(store.get().view?.round).toBe(1);
    await sched.drain({ skipWatchdog: true });
    const s = store.get();
    expect(s.playing).toBe(false);
    expect(s.view).toBe(u3.view);
    const types = s.log.map((l) => l.event.type);
    expect(types.slice(-4)).toEqual(['skillUsed', 'damage', 'roundStart', 'turnStart']);
    expect(s.log.at(-1)?.round).toBe(2);
  });

  it('step ids increase', async () => {
    const ctx = setup();
    const ids: number[] = [];
    ctx.store.subscribe(() => {
      const id = ctx.store.get().step?.id;
      if (id !== undefined && ids.at(-1) !== id) ids.push(id);
    });
    await openBattle(ctx);
    expect(ids).toEqual([1, 2, 3, 4]);
  });

  it('fast speed uses 0.4x durations', async () => {
    const ctx = setup({ settings: { battleSpeed: 'fast' } });
    await openBattle(ctx);
    expect(ctx.sched.requested.slice(0, 4)).toEqual([280, 360, 260, 88]);
  });

  it('skips zero-duration steps without waiting', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.emit(
      'battleUpdated',
      followUp({ events: [{ type: 'statusExpired', targetUid: 'e1', status: 'slow' }] }),
    );
    expect(ctx.store.get().playing).toBe(false);
    expect(ctx.store.get().view?.units[1].hp).toBe(30);
  });

  it('skipPlayback commits the last queued view and logs every remaining event once', async () => {
    const ctx = setup();
    const { store, sched, transport } = ctx;
    await openBattle(ctx);
    const u2 = followUp();
    const u3 = makeUpdate({ baseSeq: 2, seq: 3, events: [{ type: 'roundEnd', round: 1 }, { type: 'roundStart', round: 2, order: ['a1', 'e1'] }], view: makeView({ round: 2 }) });
    transport.emit('battleUpdated', u2);
    transport.emit('battleUpdated', u3);
    await sched.next(); // skillUsed đã hiện
    store.skipPlayback();
    const s = store.get();
    expect(s.playing).toBe(false);
    expect(s.step).toBeNull();
    expect(s.view).toBe(u3.view);
    expect(s.scene?.round).toBe(2);
    expect(s.log).toHaveLength(4 + u2.events.length + u3.events.length);
    expect(s.locked).toBe(false);
    // wait cũ còn treo không được làm gì sau khi resolve
    await sched.drain({ skipWatchdog: true });
    expect(store.get().view).toBe(u3.view);
    expect(store.get().log).toHaveLength(4 + 2 + 2);
  });

  it('skipPlayback is a no-op when idle', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const before = ctx.store.get();
    ctx.store.skipPlayback();
    expect(ctx.store.get()).toBe(before);
  });

  it('caps the log at 400 entries', async () => {
    const ctx = setup({ attached: false });
    const events: BattleEvent[] = Array.from({ length: 450 }, () => ({ type: 'roundEnd', round: 1 }));
    ctx.transport.emit('battleUpdated', openingUpdate({ events }));
    expect(ctx.store.get().log).toHaveLength(400);
  });
});

describe('input lock and actions', () => {
  it('locks while a request is in flight: second act returns false, battleAction called once', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const gate = deferred<void>();
    ctx.transport.responders.battleAction = () => gate.promise;
    const first = ctx.store.act('basic_a', 0);
    expect(ctx.store.get().inFlight).toBe(true);
    expect(ctx.store.get().locked).toBe(true);
    expect(await ctx.store.act('basic_a', 0)).toBe(false);
    expect(await ctx.store.actAuto()).toBe(false);
    gate.resolve();
    expect(await first).toBe(true);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
    expect(sentBodies(ctx)[0]).toEqual({ expectedSeq: 1, skillId: 'basic_a', targetSlot: 0 });
    expect(ctx.transport.callsOf('battleAction')[0].args[0]).toBe('b1');
  });

  it('locks while playback runs and sends nothing', async () => {
    const ctx = setup();
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(await ctx.store.act('basic_a', 0)).toBe(false);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
  });

  it('does not send without a battle', async () => {
    const ctx = setup();
    expect(await ctx.store.act('basic_a', 0)).toBe(false);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
  });

  it('inFlight stays after the request resolves and clears only on a newer update', async () => {
    const ctx = setup();
    await openBattle(ctx);
    expect(await ctx.store.act('basic_a', 0)).toBe(true);
    expect(ctx.store.get().inFlight).toBe(true);
    // bản cũ (seq 1) không xoá inFlight
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(ctx.store.get().inFlight).toBe(true);
    ctx.transport.emit('battleUpdated', followUp());
    expect(ctx.store.get().inFlight).toBe(false);
    expect(ctx.store.get().playing).toBe(true);
  });

  it('update arriving before the HTTP response keeps things consistent', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const gate = deferred<void>();
    ctx.transport.responders.battleAction = () => gate.promise;
    const p = ctx.store.act('basic_a', 0);
    ctx.transport.emit('battleUpdated', followUp());
    expect(ctx.store.get().inFlight).toBe(false);
    gate.resolve();
    expect(await p).toBe(true);
    expect(ctx.store.get().inFlight).toBe(false);
    expect(ctx.sched.pending.filter((w) => w.ms === 4000)).toHaveLength(0);
  });

  it('watchdog: no update in 4000ms -> sync(); still nothing after 1500ms -> inFlight false', async () => {
    const ctx = setup();
    await openBattle(ctx);
    await ctx.store.act('basic_a', 0);
    expect(ctx.sched.pending.map((p) => p.ms)).toEqual([4000]);
    await ctx.sched.resolveMs(4000);
    expect(ctx.transport.callsOf('sync')).toHaveLength(1);
    expect(ctx.store.get().inFlight).toBe(true);
    await ctx.sched.resolveMs(1500);
    expect(ctx.store.get().inFlight).toBe(false);
    expect(ctx.store.get().locked).toBe(false);
  });

  it('watchdog: sync errors are swallowed', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.sync = () => Promise.reject(new ApiFailure(0, 'network'));
    await ctx.store.act('basic_a', 0);
    await ctx.sched.resolveMs(4000);
    await ctx.sched.resolveMs(1500);
    expect(ctx.store.get().inFlight).toBe(false);
    expect(ctx.toasts.pushed).toHaveLength(0);
  });

  it('watchdog: a newer update cancels it (no sync)', async () => {
    const ctx = setup();
    await openBattle(ctx);
    await ctx.store.act('basic_a', 0);
    ctx.transport.emit('battleUpdated', followUp());
    await ctx.sched.resolveMs(4000);
    expect(ctx.transport.callsOf('sync')).toHaveLength(0);
  });

  it('staleSeq is silent (no rejection, no toast) and triggers sync', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(409, 'staleSeq'));
    expect(await ctx.store.act('basic_a', 0)).toBe(false);
    await flush();
    expect(ctx.store.get().rejection).toBeNull();
    expect(ctx.toasts.pushed).toHaveLength(0);
    expect(ctx.store.get().inFlight).toBe(false);
    expect(ctx.transport.callsOf('sync')).toHaveLength(1);
  });

  it('battleOver / notFound trigger a quiet sync', async () => {
    for (const code of ['battleOver', 'notFound'] as const) {
      const ctx = setup();
      await openBattle(ctx);
      ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(409, code));
      expect(await ctx.store.act('basic_a', 0)).toBe(false);
      await flush();
      expect(ctx.transport.callsOf('sync')).toHaveLength(1);
      expect(ctx.store.get().rejection).toBeNull();
      expect(ctx.toasts.pushed).toHaveLength(0);
    }
  });

  it('actionRejected sets rejection with lockReason; clearRejection clears it', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.battleAction = () =>
      Promise.reject(new ApiFailure(409, 'actionRejected', { code: 'actionRejected', lockReason: 'notEnoughEnergy' }));
    expect(await ctx.store.act('skill_x', 3)).toBe(false);
    expect(ctx.store.get().rejection).toEqual({ code: 'actionRejected', lockReason: 'notEnoughEnergy' });
    expect(ctx.store.get().inFlight).toBe(false);
    ctx.store.clearRejection();
    expect(ctx.store.get().rejection).toBeNull();
  });

  it('other codes set rejection with null lockReason; unauthorized does nothing', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(429, 'rateLimited'));
    await ctx.store.act('basic_a', 0);
    expect(ctx.store.get().rejection).toEqual({ code: 'rateLimited', lockReason: null });
    ctx.store.clearRejection();
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(401, 'unauthorized'));
    await ctx.store.act('basic_a', 0);
    expect(ctx.store.get().rejection).toBeNull();
    expect(ctx.toasts.pushed).toHaveLength(0);
  });

  it('network failure pushes a sticky toast whose action re-sends the same action', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(0, 'network'));
    expect(await ctx.store.act('skill_x', 4)).toBe(false);
    expect(ctx.toasts.pushed).toHaveLength(1);
    const toast = ctx.toasts.pushed[0];
    expect(toast.kind).toBe('error');
    expect(toast.sticky).toBe(true);
    expect(toast.action).toBeDefined();
    expect(ctx.store.get().rejection).toBeNull();
    ctx.transport.responders.battleAction = () => Promise.resolve();
    toast.action?.run();
    await flush();
    const bodies = sentBodies(ctx);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(ctx.store.get().inFlight).toBe(true);
  });

  it('retry action does nothing when the seq moved on', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(0, 'saveFailed'));
    await ctx.store.act('skill_x', 4);
    ctx.transport.emit('battleUpdated', followUp());
    await ctx.sched.drain({ skipWatchdog: true });
    ctx.toasts.pushed[0].action?.run();
    await flush();
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
  });

  it('ignores the outcome of a request when the battle was reset meanwhile', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const gate = deferred<void>();
    ctx.transport.responders.battleAction = () => gate.promise;
    const p = ctx.store.act('basic_a', 0);
    ctx.store.reset();
    gate.reject(new ApiFailure(0, 'network'));
    expect(await p).toBe(false);
    expect(ctx.toasts.pushed).toHaveLength(0);
    expect(ctx.store.get().battleId).toBeNull();
  });
});

describe('auto', () => {
  it('after playback finishes sends exactly one {auto:true} with the right expectedSeq', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
    await ctx.sched.drain({ skipWatchdog: true });
    expect(sentBodies(ctx)).toEqual([{ expectedSeq: 1, auto: true }]);
    ctx.transport.emit('battleUpdated', followUp());
    await ctx.sched.drain({ skipWatchdog: true });
    expect(sentBodies(ctx)).toEqual([
      { expectedSeq: 1, auto: true },
      { expectedSeq: 2, auto: true },
    ]);
  });

  it('turning auto off sends nothing after the next update', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    await openBattle(ctx);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
    ctx.prefs.set({ autoBattle: false });
    ctx.transport.emit('battleUpdated', followUp());
    await ctx.sched.drain({ skipWatchdog: true });
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
    expect(ctx.store.get().locked).toBe(false);
  });

  it('turning auto on while idle sends one', async () => {
    const ctx = setup();
    await openBattle(ctx);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
    ctx.prefs.set({ autoBattle: true });
    expect(sentBodies(ctx)).toEqual([{ expectedSeq: 1, auto: true }]);
    ctx.prefs.set({ volume: 0.5 });
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
  });

  it('never auto while detached or autoAllowed=false', async () => {
    const detached = setup({ settings: { autoBattle: true }, attached: false });
    detached.transport.emit('battleUpdated', openingUpdate());
    await detached.sched.drain({ skipWatchdog: true });
    detached.prefs.set({ autoBattle: false });
    detached.prefs.set({ autoBattle: true });
    expect(detached.transport.callsOf('battleAction')).toHaveLength(0);

    const blocked = setup({ settings: { autoBattle: true }, autoAllowed: false });
    await openBattle(blocked);
    blocked.prefs.set({ autoBattle: false });
    blocked.prefs.set({ autoBattle: true });
    expect(blocked.transport.callsOf('battleAction')).toHaveLength(0);
  });

  it('attaching triggers auto when it is on and the game is waiting', async () => {
    const ctx = setup({ settings: { autoBattle: true }, attached: false });
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
    ctx.store.setAttached(true);
    // mở màn được phát lại trước; auto chỉ gửi sau khi phát xong
    expect(ctx.store.get().playing).toBe(true);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
    await ctx.sched.drain({ skipWatchdog: true });
    expect(sentBodies(ctx)).toEqual([{ expectedSeq: 1, auto: true }]);
  });

  it('no auto loop after a failure; the retry toast re-runs auto', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(0, 'network'));
    await openBattle(ctx);
    await flush();
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
    expect(ctx.toasts.pushed).toHaveLength(1);
    // các kích hoạt khác ở cùng seq không gửi lại
    ctx.store.setAttached(true);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
    // người chơi tắt rồi bật lại Auto = thử lại có chủ đích (autoSentSeq được đặt lại)
    ctx.transport.responders.battleAction = () => Promise.resolve();
    ctx.prefs.set({ autoBattle: false });
    ctx.prefs.set({ autoBattle: true });
    await flush();
    expect(sentBodies(ctx)).toEqual([
      { expectedSeq: 1, auto: true },
      { expectedSeq: 1, auto: true },
    ]);
  });

  it('watchdog release resets autoSentSeq so auto can re-send', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    await openBattle(ctx);
    await flush();
    expect(sentBodies(ctx)).toEqual([{ expectedSeq: 1, auto: true }]);
    await ctx.sched.resolveMs(4000);
    await ctx.sched.resolveMs(1500);
    await flush();
    expect(sentBodies(ctx)).toEqual([
      { expectedSeq: 1, auto: true },
      { expectedSeq: 1, auto: true },
    ]);
  });

  it('failed auto with a retryable code sets a rejection; the next update clears it', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(0, 'network'));
    await openBattle(ctx);
    await flush();
    expect(ctx.store.get().rejection).toEqual({ code: 'network', lockReason: null });
    expect(ctx.toasts.pushed).toHaveLength(1);
    ctx.transport.emit('battleUpdated', followUp());
    expect(ctx.store.get().rejection).toBeNull();
  });

  it('no auto loop after actionRejected', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    ctx.transport.responders.battleAction = () =>
      Promise.reject(new ApiFailure(409, 'actionRejected', { code: 'actionRejected', lockReason: 'noValidTarget' }));
    await openBattle(ctx);
    await flush();
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(1);
    expect(ctx.store.get().rejection?.lockReason).toBe('noValidTarget');
  });

  it('manual actAuto sends { auto: true }', async () => {
    const ctx = setup();
    await openBattle(ctx);
    expect(await ctx.store.actAuto()).toBe(true);
    expect(sentBodies(ctx)).toEqual([{ expectedSeq: 1, auto: true }]);
  });

  it('detaching while playing finishes instantly without sending auto', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    ctx.transport.emit('battleUpdated', openingUpdate());
    ctx.store.setAttached(false);
    expect(ctx.store.get().playing).toBe(true); // lazy: chưa tháo thật
    expect(await ctx.sched.resolveMs(0)).toBe(true);
    expect(ctx.store.get().playing).toBe(false);
    expect(ctx.store.get().view).not.toBeNull();
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
  });

  it('attach -> detach -> attach in the same tick keeps the opening replay running', async () => {
    const ctx = setup({ attached: false });
    const { store, sched, transport } = ctx;
    transport.emit('battleUpdated', openingUpdate());
    store.setAttached(true);
    expect(store.get().playing).toBe(true);
    store.setAttached(false);
    store.setAttached(true);
    await sched.resolveMs(0); // tick đã lên lịch cho lần tháo bị huỷ
    expect(store.get().playing).toBe(true);
    expect(store.get().step?.kind).toBe('battleStart');
    await sched.drain({ skipWatchdog: true });
    expect(store.get().log.map((l) => l.event.type)).toEqual(['battleStart', 'waveStart', 'roundStart', 'turnStart']);
  });

  it('a real detach (no re-attach) snaps after the scheduled tick; updates while pending still animate', async () => {
    const ctx = setup({ attached: false });
    const { store, sched, transport } = ctx;
    transport.emit('battleUpdated', openingUpdate());
    store.setAttached(true);
    store.setAttached(false);
    expect(store.get().playing).toBe(true);
    await sched.resolveMs(0);
    expect(store.get().playing).toBe(false);
    expect(store.get().view).not.toBeNull();
    expect(store.get().step).toBeNull();
  });

  it('an update arriving while detach is pending is still played (treated as attached)', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.store.setAttached(false);
    ctx.transport.emit('battleUpdated', followUp());
    expect(ctx.store.get().playing).toBe(true);
    ctx.store.setAttached(true);
    await ctx.sched.resolveMs(0);
    expect(ctx.store.get().playing).toBe(true);
  });

  it('after forfeit (battleEnded without a final update) the store is locked and auto never fires', async () => {
    const ctx = setup({ settings: { autoBattle: false } });
    await openBattle(ctx);
    expect(ctx.store.get().locked).toBe(false);
    ctx.transport.emit('battleEnded', { battleId: 'b1', report: makeReport({ forfeited: true }) });
    expect(ctx.store.get().view?.phase).toBe('awaitAction');
    expect(ctx.store.get().locked).toBe(true);
    ctx.prefs.set({ autoBattle: true });
    expect(await ctx.store.actAuto()).toBe(false);
    expect(await ctx.store.act('basic_a', 0)).toBe(false);
    expect(ctx.transport.callsOf('battleAction')).toHaveLength(0);
  });
});

describe('re-sync, gaps, new battle', () => {
  it('re-sync with empty events snaps even mid-playback and logs resync', async () => {
    const ctx = setup();
    const { store, sched, transport } = ctx;
    transport.emit('battleUpdated', openingUpdate());
    await sched.next();
    expect(store.get().playing).toBe(true);
    const syncView = makeView({ round: 3, units: [allyUnit({ hp: 40 }), enemyUnit({ hp: 10 })] });
    transport.emit('battleUpdated', makeUpdate({ baseSeq: 1, seq: 2, events: [], view: syncView }));
    const s = store.get();
    expect(s.playing).toBe(false);
    expect(s.step).toBeNull();
    expect(s.view).toBe(syncView);
    expect(s.scene?.round).toBe(3);
    expect(s.seq).toBe(2);
    expect(s.log.at(-1)?.event.type).toBe('resync');
    expect(s.locked).toBe(false);
    const logLen = s.log.length;
    await sched.drain({ skipWatchdog: true });
    expect(store.get().view).toBe(syncView);
    expect(store.get().log).toHaveLength(logLen);
    expect(store.get().playing).toBe(false);
  });

  it('re-sync with the same seq is a no-op', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const before = ctx.store.get();
    ctx.transport.emit('battleUpdated', makeUpdate({ baseSeq: 1, seq: 1, events: [] }));
    expect(ctx.store.get()).toBe(before);
  });

  it('a gap (baseSeq !== seq) snaps and logs resync', async () => {
    const ctx = setup();
    await openBattle(ctx);
    const u = followUp({ baseSeq: 3, seq: 5 });
    ctx.transport.emit('battleUpdated', u);
    const s = ctx.store.get();
    expect(s.playing).toBe(false);
    expect(s.view).toBe(u.view);
    expect(s.seq).toBe(5);
    expect(s.log.at(-1)?.event.type).toBe('resync');
    expect(ctx.sched.pending).toHaveLength(0);
  });

  it('a re-sync clears inFlight when newer', async () => {
    const ctx = setup();
    await openBattle(ctx);
    await ctx.store.act('basic_a', 0);
    ctx.transport.emit('battleUpdated', makeUpdate({ baseSeq: 1, seq: 2, events: [], view: makeView({ round: 2 }) }));
    expect(ctx.store.get().inFlight).toBe(false);
  });

  it('a new battleId resets log, report, rejection and inFlight', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.emit('battleEnded', { battleId: 'b1', report: makeReport() });
    ctx.transport.responders.battleAction = () => Promise.reject(new ApiFailure(409, 'actionRejected', { code: 'actionRejected', lockReason: 'onCooldown' }));
    await ctx.store.act('basic_a', 0);
    expect(ctx.store.get().report).not.toBeNull();
    ctx.transport.emit(
      'battleUpdated',
      openingUpdate({ battleId: 'b2', contentId: 'z1s2', runId: 'r2', seq: 1, baseSeq: 0, mode: 'arena' }),
    );
    const s = ctx.store.get();
    expect(s.battleId).toBe('b2');
    expect(s.mode).toBe('arena');
    expect(s.contentId).toBe('z1s2');
    expect(s.runId).toBe('r2');
    expect(s.report).toBeNull();
    expect(s.rejection).toBeNull();
    expect(s.inFlight).toBe(false);
    expect(s.log.map((l) => l.event.type)).toEqual(['battleStart']);
    expect(s.finished).toBe(false);
    await ctx.sched.drain({ skipWatchdog: true });
    expect(ctx.store.get().log).toHaveLength(4);
    expect(ctx.store.get().seq).toBe(1);
  });

  it('a new battleId cancels playback of the old one', async () => {
    const ctx = setup();
    ctx.transport.emit('battleUpdated', openingUpdate());
    ctx.transport.emit('battleUpdated', openingUpdate({ battleId: 'b2' }));
    await ctx.sched.drain({ skipWatchdog: true });
    expect(ctx.store.get().battleId).toBe('b2');
    expect(ctx.store.get().log).toHaveLength(4);
  });

  it('detached updates snap and log their events immediately', async () => {
    const ctx = setup({ attached: false });
    ctx.transport.emit('battleUpdated', openingUpdate());
    const s = ctx.store.get();
    expect(s.playing).toBe(false);
    expect(s.step).toBeNull();
    expect(s.view).not.toBeNull();
    expect(s.log.map((l) => l.event.type)).toEqual(['battleStart', 'waveStart', 'roundStart', 'turnStart']);
    expect(ctx.sched.requested).toHaveLength(0);
    expect(Object.keys(s.directory).sort()).toEqual(['a1', 'e1']);
    ctx.transport.emit('battleUpdated', followUp());
    expect(ctx.store.get().view?.units[1].hp).toBe(30);
    expect(ctx.store.get().log).toHaveLength(6);
  });
});

describe('opening replay after attach', () => {
  it('attach after a detached opening replays it step by step, then commits', async () => {
    const ctx = setup({ attached: false });
    const { store, sched, transport } = ctx;
    transport.emit('battleUpdated', openingUpdate());
    expect(store.get().playing).toBe(false);
    expect(store.get().log).toHaveLength(4);
    store.setAttached(true);
    let s = store.get();
    expect(s.playing).toBe(true);
    expect(s.locked).toBe(true);
    expect(s.step?.kind).toBe('battleStart');
    expect(s.log.map((l) => l.event.type)).toEqual(['battleStart']);
    expect(s.scene?.units.map((u) => u.uid)).toEqual(['a1']);
    await sched.drain({ skipWatchdog: true });
    s = store.get();
    expect(s.playing).toBe(false);
    expect(s.step).toBeNull();
    expect(s.view).not.toBeNull();
    expect(s.locked).toBe(false);
    expect(s.seq).toBe(1);
    expect(s.log.map((l) => l.event.type)).toEqual(['battleStart', 'waveStart', 'roundStart', 'turnStart']);
    expect(Object.keys(s.directory).sort()).toEqual(['a1', 'e1']);
  });

  it('a newer update before attach cancels the replay', async () => {
    const ctx = setup({ attached: false });
    ctx.transport.emit('battleUpdated', openingUpdate());
    ctx.transport.emit('battleUpdated', followUp());
    ctx.store.setAttached(true);
    expect(ctx.store.get().playing).toBe(false);
    expect(ctx.store.get().seq).toBe(2);
    expect(ctx.sched.requested).toHaveLength(0);
  });

  it('a reload-style re-sync (empty events) is not replayed', async () => {
    const ctx = setup({ attached: false });
    ctx.transport.emit('battleUpdated', makeUpdate({ baseSeq: 0, seq: 1, events: [], view: makeView() }));
    ctx.store.setAttached(true);
    expect(ctx.store.get().playing).toBe(false);
    expect(ctx.store.get().view).not.toBeNull();
    expect(ctx.sched.requested).toHaveLength(0);
  });

  it('reset discards the pending opening', async () => {
    const ctx = setup({ attached: false });
    ctx.transport.emit('battleUpdated', openingUpdate());
    ctx.store.reset();
    ctx.store.setAttached(true);
    expect(ctx.store.get().playing).toBe(false);
    expect(ctx.store.get().battleId).toBeNull();
  });
});

describe('battle end, profile, lifecycle', () => {
  it('battleEnded -> finished only after playback', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.emit('battleUpdated', endedUpdate());
    ctx.transport.emit('battleEnded', { battleId: 'b1', report: makeReport() });
    let s = ctx.store.get();
    expect(s.report).not.toBeNull();
    expect(s.playing).toBe(true);
    expect(s.finished).toBe(false);
    await ctx.sched.drain({ skipWatchdog: true });
    s = ctx.store.get();
    expect(s.finished).toBe(true);
    expect(s.view?.phase).toBe('ended');
    expect(s.locked).toBe(true);
  });

  it('battleEnded clears inFlight; ignores another battle; adopts when empty', async () => {
    const ctx = setup();
    await openBattle(ctx);
    await ctx.store.act('basic_a', 0);
    ctx.transport.emit('battleEnded', { battleId: 'other', report: makeReport({ battleId: 'other' }) });
    expect(ctx.store.get().report).toBeNull();
    ctx.transport.emit('battleEnded', { battleId: 'b1', report: makeReport() });
    expect(ctx.store.get().inFlight).toBe(false);

    const empty = setup();
    empty.transport.emit('battleEnded', { battleId: 'b9', report: makeReport({ battleId: 'b9', contentId: 'z2s1', runId: 'r9' }) });
    const s = empty.store.get();
    expect(s.battleId).toBe('b9');
    expect(s.contentId).toBe('z2s1');
    expect(s.runId).toBe('r9');
    expect(s.finished).toBe(true);
  });

  it('clearFinished empties the store only when a report exists', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.store.clearFinished();
    expect(ctx.store.get().battleId).toBe('b1');
    ctx.transport.emit('battleEnded', { battleId: 'b1', report: makeReport() });
    ctx.store.clearFinished();
    const s = ctx.store.get();
    expect(s.battleId).toBeNull();
    expect(s.view).toBeNull();
    expect(s.report).toBeNull();
    expect(s.seq).toBe(0);
    expect(s.log).toEqual([]);
    expect(s.locked).toBe(true);
  });

  it('profileUpdated with activeBattleId null resets an unfinished battle but not a finished one', async () => {
    const dropped = setup();
    await openBattle(dropped);
    dropped.transport.emit('profileUpdated', { activeBattleId: null } as unknown as ProfileView);
    expect(dropped.store.get().battleId).toBeNull();

    const kept = setup();
    await openBattle(kept);
    kept.transport.emit('profileUpdated', { activeBattleId: 'b1' } as unknown as ProfileView);
    expect(kept.store.get().battleId).toBe('b1');

    const finished = setup();
    await openBattle(finished);
    finished.transport.emit('battleUpdated', endedUpdate());
    await finished.sched.drain({ skipWatchdog: true });
    finished.transport.emit('profileUpdated', { activeBattleId: null } as unknown as ProfileView);
    expect(finished.store.get().battleId).toBe('b1');

    const reported = setup();
    await openBattle(reported);
    reported.transport.emit('battleEnded', { battleId: 'b1', report: makeReport({ forfeited: true }) });
    reported.transport.emit('profileUpdated', { activeBattleId: null } as unknown as ProfileView);
    expect(reported.store.get().battleId).toBe('b1');
    expect(reported.store.get().finished).toBe(true);
  });

  it('reset cancels playback and keeps attachment flags', async () => {
    const ctx = setup({ settings: { autoBattle: true } });
    ctx.transport.emit('battleUpdated', openingUpdate());
    ctx.store.reset();
    await ctx.sched.drain({ skipWatchdog: true });
    expect(ctx.store.get().battleId).toBeNull();
    expect(ctx.store.get().playing).toBe(false);
    ctx.transport.emit('battleUpdated', openingUpdate({ battleId: 'b3' }));
    await ctx.sched.drain({ skipWatchdog: true });
    expect(sentBodies(ctx)).toEqual([{ expectedSeq: 1, auto: true }]);
  });

  it('state snapshot identity changes on every change and is stable otherwise', async () => {
    const ctx = setup();
    let calls = 0;
    ctx.store.subscribe(() => calls++);
    const a = ctx.store.get();
    expect(ctx.store.get()).toBe(a);
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(ctx.store.get()).not.toBe(a);
    expect(calls).toBeGreaterThan(0);
  });

  it('dispose unsubscribes from the transport', async () => {
    const ctx = setup();
    ctx.store.dispose();
    ctx.transport.emit('battleUpdated', openingUpdate());
    expect(ctx.store.get().battleId).toBeNull();
  });
});

describe('forfeit', () => {
  it('returns notFound without a battle', async () => {
    const ctx = setup();
    expect(await ctx.store.forfeit()).toEqual({ ok: false, code: 'notFound', error: null });
    expect(ctx.transport.callsOf('forfeit')).toHaveLength(0);
  });

  it('calls transport.forfeit with the battle id', async () => {
    const ctx = setup();
    await openBattle(ctx);
    expect(await ctx.store.forfeit()).toEqual({ ok: true });
    expect(ctx.transport.callsOf('forfeit')[0].args).toEqual(['b1']);
  });

  it('retryable failure pushes a retry toast; battleOver syncs quietly', async () => {
    const ctx = setup();
    await openBattle(ctx);
    ctx.transport.responders.forfeit = () => Promise.reject(new ApiFailure(0, 'network'));
    const r = await ctx.store.forfeit();
    expect(r).toMatchObject({ ok: false, code: 'network' });
    expect(ctx.toasts.pushed).toHaveLength(1);
    ctx.transport.responders.forfeit = () => Promise.resolve();
    ctx.toasts.pushed[0].action?.run();
    await flush();
    expect(ctx.transport.callsOf('forfeit')).toHaveLength(2);

    ctx.transport.responders.forfeit = () => Promise.reject(new ApiFailure(409, 'battleOver'));
    const r2 = await ctx.store.forfeit();
    expect(r2).toMatchObject({ ok: false, code: 'battleOver' });
    await flush();
    expect(ctx.transport.callsOf('sync')).toHaveLength(1);
    expect(ctx.toasts.pushed).toHaveLength(1);
  });
});
