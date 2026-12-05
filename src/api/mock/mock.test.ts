import { describe, expect, it } from 'vitest';
import type { BattleEnded, BattleUpdate, ContentCatalog, ProfileView } from '../../contracts/api';
import { ENEMY_IDS, HERO_IDS, STAGE_IDS } from '../../contracts/content';
import type { HeroId } from '../../contracts/content';
import type { FormationSlots } from '../../contracts/profile';
import { hasKey } from '../../i18n';
import { isApiFailure } from '../transport';
import { createMockTransport } from './index';
import type { ScenarioName } from './profile';

function rig(scenario: ScenarioName = 'fresh', fail = 0) {
  const t = createMockTransport({ latency: 0, storage: null, scenario, fail });
  const log = { profile: [] as ProfileView[], battle: [] as BattleUpdate[], ended: [] as BattleEnded[], order: [] as string[] };
  t.on('profileUpdated', (v) => { log.profile.push(v); log.order.push('profile'); });
  t.on('battleUpdated', (v) => { log.battle.push(v); log.order.push('battle'); });
  t.on('battleEnded', (v) => { log.ended.push(v); log.order.push('ended'); });
  const settle = () => new Promise<void>((r) => setTimeout(r, 2));
  return { t, log, settle };
}
type Rig = ReturnType<typeof rig>;

async function login(r: Rig): Promise<void> {
  const a = await r.t.login({ username: 'tester', password: 'password1' });
  r.t.setToken(a.token);
  await r.t.connect();
  await r.settle();
}
const lastProfile = (r: Rig): ProfileView => r.log.profile[r.log.profile.length - 1];
const lastBattle = (r: Rig): BattleUpdate => r.log.battle[r.log.battle.length - 1];

async function start(r: Rig, mode: 'stage' | 'challenge' | 'arena', id: string, slots?: FormationSlots): Promise<void> {
  const p = lastProfile(r).profile;
  const kind = mode === 'arena' ? 'arena' : 'campaign';
  await r.t.startBattle({ mode, contentId: id, slots: slots ?? p.formations[kind], policy: p.policies[kind] });
  await r.settle();
}

/** Đánh Auto tới hết trận; kiểm tra seq tăng đúng 1. Trả số hành động. */
async function playAuto(r: Rig, max = 400): Promise<number> {
  const endedBefore = r.log.ended.length;
  let n = 0;
  while (r.log.ended.length === endedBefore) {
    const b = lastBattle(r);
    await r.t.battleAction(b.battleId, { expectedSeq: b.seq, auto: true });
    await r.settle();
    n++;
    expect(lastBattle(r).seq === b.seq + 1 || r.log.ended.length > endedBefore).toBe(true);
    expect(n).toBeLessThan(max);
  }
  return n;
}

function memStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
}

describe('mock transport', () => {
  it('stale / foreign tokens are accepted; no token is 401; expire flag is one-shot until login', async () => {
    const storage = memStorage();
    const a = createMockTransport({ latency: 0, storage, scenario: 'battle' });
    const tokA = (await a.login({ username: 'tester', password: 'password1' })).token;

    // (a) kịch bản B, storage có state của A, token của A
    const b = createMockTransport({ latency: 0, storage, scenario: 'fresh' });
    const seen: ProfileView[] = [];
    let unauth = 0;
    b.on('profileUpdated', (v) => seen.push(v));
    b.onUnauthorized(() => unauth++);
    b.setToken(tokA);
    await b.connect(); await b.sync();
    await new Promise<void>((r) => setTimeout(r, 2));
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].activeBattleId).toBeNull();
    expect(unauth).toBe(0);

    // (b) token lạ + storage rỗng
    const c = createMockTransport({ latency: 0, storage: memStorage(), scenario: 'mid' });
    c.setToken('eyJ.real-server.token');
    await c.connect(); await c.sync();
    expect(unauth).toBe(0);

    // (c) không token
    let u2 = 0;
    c.onUnauthorized(() => u2++);
    c.setToken(null);
    await expect(c.sync()).rejects.toMatchObject({ code: 'unauthorized', status: 401 });
    expect(u2).toBe(1);

    // (d) cờ hết hạn tường minh
    const g = globalThis as { window?: unknown };
    const prev = g.window;
    g.window = {};
    try {
      const d = createMockTransport({ latency: 0, storage: null, scenario: 'fresh' });
      let u3 = 0;
      d.onUnauthorized(() => u3++);
      const tok = (await d.login({ username: 'tester', password: 'password1' })).token;
      d.setToken(tok);
      await d.sync();
      (g.window as { __tchMock: { expireSession(): void } }).__tchMock.expireSession();
      expect(u3).toBe(1);
      await expect(d.sync()).rejects.toMatchObject({ code: 'unauthorized' });
      const tok2 = (await d.login({ username: 'tester', password: 'password1' })).token;
      d.setToken(tok2);
      await d.sync();
    } finally { g.window = prev; }
  });

  it('scenario switch battle -> fresh -> battle rebuilds the showcase battle', async () => {
    const storage = memStorage();
    const run = async (scenario: ScenarioName) => {
      const t = createMockTransport({ latency: 0, storage, scenario });
      const ups: ProfileView[] = []; const bus: BattleUpdate[] = [];
      t.on('profileUpdated', (v) => ups.push(v)); t.on('battleUpdated', (v) => bus.push(v));
      t.setToken('stale-token');
      await t.connect();
      await new Promise<void>((r) => setTimeout(r, 2));
      return { t, ups, bus };
    };
    const one = await run('battle');
    expect(one.ups[0].activeBattleId).not.toBeNull();
    const seq0 = one.bus[0].seq;
    const bid = one.bus[0].battleId;
    await one.t.battleAction(bid, { expectedSeq: seq0, auto: true });
    const two = await run('fresh');
    expect(two.ups[0].activeBattleId).toBeNull();
    expect(two.bus.length).toBe(0);
    const three = await run('battle');
    expect(three.bus[0].seq).toBe(seq0);
    expect(three.bus[0].battleId).toBe(bid);
  });

  it('login → connect → profileUpdated; auth errors', async () => {
    const r = rig();
    await expect(r.t.register({ username: 'a', password: 'password1' })).rejects.toMatchObject({ code: 'usernameInvalid' });
    await expect(r.t.register({ username: 'abcd', password: 'short' })).rejects.toMatchObject({ code: 'passwordTooShort' });
    await expect(r.t.register({ username: 'taken', password: 'password1' })).rejects.toMatchObject({ code: 'usernameTaken', status: 409 });
    await expect(r.t.login({ username: 'abcd', password: 'wrongpass1' })).rejects.toMatchObject({ code: 'invalidCredentials', status: 401 });
    let unauthorized = 0;
    r.t.onUnauthorized(() => unauthorized++);
    await expect(r.t.levelUp('de_chan')).rejects.toMatchObject({ code: 'unauthorized' });
    expect(unauthorized).toBe(1);
    await login(r);
    expect(r.log.profile.length).toBe(1);
    expect(lastProfile(r).profile.tutorial).toBe('battle');
    expect(lastProfile(r).activeBattleId).toBeNull();
  });

  it('content: every key resolves, ids match', async () => {
    const r = rig();
    const c: ContentCatalog = await r.t.getContent();
    expect(c.heroes.map((h) => h.id)).toEqual([...HERO_IDS]);
    expect(c.enemies.map((e) => e.id)).toEqual([...ENEMY_IDS]);
    expect(c.stages.map((s) => s.id)).toEqual([...STAGE_IDS]);
    const missing: string[] = [];
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          if (typeof x === 'string' && /Key$/.test(k) && x && !hasKey(x)) missing.push(x);
          else walk(x);
        }
      }
    };
    walk(c);
    for (const z of c.zones) for (const m of z.mechanicKeys) if (!hasKey(`mechanic.${m}.name`) || !hasKey(`mechanic.${m}.desc`)) missing.push(m);
    for (const h of c.heroes) if (h.skills.length < 3) missing.push(`skills:${h.id}`);
    expect(missing).toEqual([]);
    expect(Object.keys(c.skills).length).toBeGreaterThan(50);
    expect(c.heroStats.de_chan.length).toBe(c.balance.maxLevel + 1);
    for (const k of ['game.title', 'story.prologue.body', 'story.ending.body', 'explain.victory.enemiesDefeated']) expect(hasKey(k)).toBe(true);
  });

  it('z1s1: opening update, previews, auto play, rewards once, tutorial', async () => {
    const r = rig();
    await login(r);
    await start(r, 'stage', 'z1s1');
    const first = r.log.battle[0];
    expect(first.baseSeq).toBe(0);
    expect(first.view.activeUid).toBeTruthy();
    const active = first.view.units.find((u) => u.uid === first.view.activeUid)!;
    expect(active.side).toBe('ally');
    expect(first.view.options.length).toBeGreaterThan(0);
    const usable = first.view.options.filter((o) => o.usable);
    expect(usable.length).toBeGreaterThan(0);
    for (const o of usable) for (const tg of o.targets) expect(tg.preview.ok).toBe(true);
    expect(first.events.map((e) => e.type)).toEqual(expect.arrayContaining(['battleStart', 'waveStart', 'roundStart', 'turnStart']));
    expect(first.view.units.some((u) => u.covered && u.side === 'enemy')).toBe(true);
    expect(lastProfile(r).activeBattleId).toBe(first.battleId);
    await expect(r.t.startBattle({ mode: 'stage', contentId: 'z1s1', slots: lastProfile(r).profile.formations.campaign, policy: 'reserve' })).rejects.toMatchObject({ code: 'battleInProgress' });
    // seq cũ
    await expect(r.t.battleAction(first.battleId, { expectedSeq: 99, auto: true })).rejects.toMatchObject({ code: 'staleSeq' });
    // hành động bị từ chối
    await expect(r.t.battleAction(first.battleId, { expectedSeq: first.seq, skillId: 'nope', targetSlot: 0 })).rejects.toMatchObject({ code: 'actionRejected', error: { lockReason: 'unknownSkill' } });

    r.log.order.length = 0;
    const n = await playAuto(r);
    expect(n).toBeLessThan(400);
    const tail = r.log.order.slice(-3);
    expect(tail).toEqual(['battle', 'ended', 'profile']);
    expect(r.log.ended[0].report.result.outcome).toBe('victory');
    expect(lastProfile(r).activeBattleId).toBeNull();
    expect(lastProfile(r).profile.roster.canh_vit).toBeDefined();
    expect(r.log.ended[0].report.unlockedHeroes).toEqual(['canh_vit']);
    expect(lastProfile(r).profile.tutorial).toBe('reward');
    const mat = lastProfile(r).profile.resources.materials;
    // chơi lại: không tặng lại nhân vật, nhận thưởng lặp
    await start(r, 'stage', 'z1s1');
    await playAuto(r);
    const rep = r.log.ended[1].report;
    expect(rep.unlockedHeroes).toEqual([]);
    expect(rep.granted[0].kind).toBe('replay');
    expect(lastProfile(r).profile.resources.materials).toBeGreaterThan(mat);
    // luồng tutorial
    await r.t.tutorialRewardSeen(); await r.settle();
    expect(lastProfile(r).profile.tutorial).toBe('recruit');
    const f = lastProfile(r).profile.formations.campaign.slice() as FormationSlots;
    f[0] = 'canh_vit';
    await r.t.setFormation('campaign', f); await r.settle();
    expect(lastProfile(r).profile.tutorial).toBe('levelUp');
    await r.t.levelUp('de_chan'); await r.settle();
    expect(lastProfile(r).profile.tutorial).toBe('nextBattle');
    await start(r, 'stage', 'z1s2');
    expect(lastProfile(r).profile.tutorial).toBe('done');
  });

  it('formation validation codes + forfeit', async () => {
    const r = rig();
    await login(r);
    const bad = (slots: unknown) => r.t.setFormation('campaign', slots as FormationSlots);
    await expect(bad([null, null, null, null, null, null])).rejects.toMatchObject({ code: 'formationInvalid', error: { formationCodes: ['emptyTeam'] } });
    await expect(bad(['de_chan', 'de_chan', null, null, null, null])).rejects.toMatchObject({ error: { formationCodes: ['duplicateHero'] } });
    await expect(bad(['mu_suong', null, null, null, null, null])).rejects.toMatchObject({ error: { formationCodes: ['notOwned'] } });
    await expect(bad(['de_chan'])).rejects.toMatchObject({ error: { formationCodes: ['invalidSlot'] } });
    await expect(r.t.setFormation('arena', ['de_chan', 'tia_noi', 'va_mach', 'canh_vit', null, null])).rejects.toSatisfy(isApiFailure);
    await expect(r.t.startBattle({ mode: 'stage', contentId: 'z2s1', slots: lastProfile(r).profile.formations.campaign, policy: 'reserve' })).rejects.toMatchObject({ code: 'locked', status: 403 });
    await start(r, 'stage', 'z1s1');
    const b = lastBattle(r);
    await r.t.forfeit(b.battleId); await r.settle();
    expect(r.log.ended[0].report.forfeited).toBe(true);
    expect(r.log.ended[0].report.granted).toEqual([]);
    expect(lastProfile(r).activeBattleId).toBeNull();
    await expect(r.t.forfeit(b.battleId)).rejects.toMatchObject({ code: 'notFound' });
  });

  it('fail=n rejects with network', async () => {
    const r = rig('fresh', 2);
    await login(r);
    await r.t.patchSettings({ muted: true });
    await expect(r.t.patchSettings({ muted: false })).rejects.toMatchObject({ code: 'network', status: 0 });
  });

  it('scenario battle: boss intent through emitter, then 3 auto actions', async () => {
    const r = rig('battle');
    await login(r);
    expect(lastProfile(r).activeBattleId).toBeTruthy();
    const b = r.log.battle[0];
    expect(b.events).toEqual([]);
    expect(b.view.activeUid?.startsWith('a')).toBe(true);
    const boss = b.view.units.find((u) => u.isBoss)!;
    expect(boss.intent?.linkUid).toBeTruthy();
    expect(boss.intent!.affectedSlots.length).toBeGreaterThan(0);
    expect(b.view.units.filter((u) => u.side === 'ally' && u.alive).length).toBeGreaterThanOrEqual(4);
    expect(b.view.units.some((u) => u.side === 'enemy' && u.covered)).toBe(true);
    expect(b.view.upcoming.length).toBe(8);
    expect(b.view.energy.ally).toBe(5);
    for (let i = 0; i < 3; i++) {
      const cur = lastBattle(r);
      await r.t.battleAction(cur.battleId, { expectedSeq: cur.seq, auto: true });
      await r.settle();
      if (r.log.ended.length) break;
      expect(lastBattle(r).seq).toBe(cur.seq + 1);
    }
  });

  it('scenario battle: persists through storage', async () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const a = createMockTransport({ latency: 0, storage, scenario: 'battle' });
    a.setToken(((await a.login({ username: 'tester', password: 'password1' }))).token);
    let seqA = 0;
    a.on('battleUpdated', (u) => { seqA = u.seq; });
    await a.connect();
    await new Promise((r) => setTimeout(r, 2));
    await a.battleAction('b_showcase', { expectedSeq: seqA, auto: true });
    await new Promise((r) => setTimeout(r, 2));
    const b = createMockTransport({ latency: 0, storage });
    let seqB = -1;
    b.on('battleUpdated', (u) => { seqB = u.seq; });
    b.setToken((await b.login({ username: 'tester', password: 'password1' })).token);
    await b.connect();
    await new Promise((r) => setTimeout(r, 2));
    expect(seqA).toBe(5);
    expect(seqB).toBe(seqA);
  });

  for (const scenario of ['late', 'mid'] as const) {
    it(`auto-plays the campaign from scenario ${scenario}`, async () => {
      const r = rig(scenario);
      await login(r);
      let guard = 0;
      let completed = false;
      let lost = 0;
      while (!completed && guard++ < 200) {
        const view = lastProfile(r);
        const next = view.derived.nextStageId;
        if (!next) break;
        // nâng cấp tối đa theo Vật Liệu
        for (const id of Object.keys(view.profile.roster) as HeroId[]) {
          for (let k = 0; k < 12; k++) {
            const li = lastProfile(r).derived.levelUp[id];
            if (!li?.ok) break;
            await r.t.levelUp(id); await r.settle();
          }
        }
        const p = lastProfile(r).profile;
        const owned = Object.keys(p.roster) as HeroId[];
        const slots: FormationSlots = [null, null, null, null, null, null];
        const front: HeroId[] = ['de_chan', 'diem_neo', 'canh_vit'].filter((h) => owned.includes(h as HeroId)) as HeroId[];
        const back = owned.filter((h) => !front.includes(h));
        front.forEach((h, i) => { slots[i] = h; });
        back.slice(0, 3).forEach((h, i) => { slots[3 + i] = h; });
        // thua → cày màn trước để lấy Vật Liệu nâng cấp
        const idx = STAGE_IDS.indexOf(next);
        const target = lost >= 2 && idx > 0 ? STAGE_IDS[idx - 1] : next;
        await start(r, 'stage', target, slots);
        await playAuto(r);
        const outcome = r.log.ended[r.log.ended.length - 1].report.result.outcome;
        if (target === next) lost = outcome === 'victory' ? 0 : lost + 1;
        else lost = 0;
        const rep = r.log.ended[r.log.ended.length - 1].report;
        if (process.env.MOCK_DEBUG) console.log(next, rep.result.outcome, rep.result.reason, rep.result.rounds);
        completed = rep.campaignJustCompleted;
      }
      expect(completed).toBe(true);
      expect(lastProfile(r).derived.campaignComplete).toBe(true);
    }, 120_000);
  }
});

describe('mock onboarding', () => {
  const profileOf = (r: Rig) => lastProfile(r).profile;

  it('fresh profile has no faction and starts at common', async () => {
    const r = rig('fresh');
    await login(r);
    expect(profileOf(r)).toMatchObject({ faction: null, onboarding: 'common' });
  });

  it('full flow ends with the saved faction and done, pushing a profile after each command', async () => {
    const r = rig('fresh');
    await login(r);
    let n = r.log.profile.length;
    await r.t.onboardingCommonSeen(); await r.settle();
    expect(r.log.profile.length).toBe(++n);
    expect(profileOf(r)).toMatchObject({ faction: null, onboarding: 'faction' });
    await r.t.chooseFaction('marine'); await r.settle();
    expect(r.log.profile.length).toBe(++n);
    expect(profileOf(r)).toMatchObject({ faction: 'marine', onboarding: 'mentor' });
    await r.t.onboardingMentorSeen(); await r.settle();
    expect(r.log.profile.length).toBe(++n);
    expect(profileOf(r)).toMatchObject({ faction: 'marine', onboarding: 'done' });
  });

  it('other steps are no-ops that still succeed', async () => {
    const r = rig('fresh');
    await login(r);
    await r.t.onboardingMentorSeen(); await r.settle();
    expect(profileOf(r).onboarding).toBe('common');
    await r.t.onboardingCommonSeen(); await r.t.onboardingCommonSeen(); await r.settle();
    expect(profileOf(r).onboarding).toBe('faction');
  });

  it('same faction again is OK and changes nothing; another faction is 409', async () => {
    const r = rig('fresh');
    await login(r);
    await r.t.chooseFaction('marine'); await r.settle();
    await r.t.onboardingMentorSeen(); await r.settle();
    await r.t.chooseFaction('marine'); await r.settle();
    expect(profileOf(r)).toMatchObject({ faction: 'marine', onboarding: 'done' });
    try { await r.t.chooseFaction('pirate'); throw new Error('expected rejection'); } catch (e) {
      expect(isApiFailure(e)).toBe(true);
      expect(e).toMatchObject({ status: 409, code: 'factionAlreadyChosen' });
    }
    await r.settle();
    expect(profileOf(r)).toMatchObject({ faction: 'marine', onboarding: 'done' });
  });

  it('invalid faction → 400 validation', async () => {
    const r = rig('fresh');
    await login(r);
    await expect(r.t.chooseFaction('navy' as never)).rejects.toMatchObject({ status: 400, code: 'validation' });
    expect(profileOf(r).faction).toBeNull();
  });

  it('fail flag: saving the faction fails with network, profile unchanged, retry succeeds', async () => {
    const r = rig('fresh', 2);
    await login(r);
    await r.t.onboardingCommonSeen(); await r.settle(); // lệnh thứ 1
    await expect(r.t.chooseFaction('pirate')).rejects.toMatchObject({ code: 'network' }); // lệnh thứ 2
    await r.settle();
    expect(profileOf(r)).toMatchObject({ faction: null, onboarding: 'faction' });
    await r.t.chooseFaction('pirate'); await r.settle(); // lệnh thứ 3
    expect(profileOf(r)).toMatchObject({ faction: 'pirate', onboarding: 'mentor' });
  });

  it('tutorialSkip without a faction → onboarding faction; with one → done', async () => {
    const r = rig('fresh');
    await login(r);
    await r.t.tutorialSkip(); await r.settle();
    expect(profileOf(r)).toMatchObject({ tutorial: 'done', faction: null, onboarding: 'faction' });
    await r.t.chooseFaction('marine'); await r.t.tutorialSkip(); await r.settle();
    expect(profileOf(r).onboarding).toBe('done');
  });

  it('reset → faction null, onboarding common', async () => {
    const r = rig('mid');
    await login(r);
    expect(profileOf(r)).toMatchObject({ faction: 'pirate', onboarding: 'done' });
    await r.t.resetProfile(); await r.settle();
    expect(profileOf(r)).toMatchObject({ faction: null, onboarding: 'common' });
  });

  it('scenario legacy: progress kept, no faction, reminded to choose', async () => {
    const r = rig('legacy');
    await login(r);
    const v = lastProfile(r);
    expect(v.profile).toMatchObject({ faction: null, onboarding: 'faction', tutorial: 'done' });
    expect(Object.keys(v.profile.roster)).toHaveLength(4);
    expect(Object.keys(v.profile.stages)).toEqual(['z1s1', 'z1s2', 'z1s3']);
    expect(v.derived.campaignProgress.cleared).toBe(3);
  });

  it('migrates a stored pre-v3 state on load', async () => {
    const storage = memStorage();
    const seed = createMockTransport({ latency: 0, storage, scenario: 'mid' });
    void seed;
    const mutate = (fn: (p: Record<string, unknown>) => void) => {
      const st = JSON.parse(storage.getItem('tch.mock')!);
      fn(st.profile);
      storage.setItem('tch.mock', JSON.stringify(st));
    };
    const load = async () => {
      const t = createMockTransport({ latency: 0, storage, scenario: 'mid' });
      let view: ProfileView | null = null;
      t.on('profileUpdated', (v) => { view = v; });
      t.setToken('x'); await t.connect(); await t.sync();
      await new Promise<void>((res) => setTimeout(res, 2));
      return view as ProfileView | null;
    };
    mutate((p) => { delete p.faction; delete p.onboarding; });
    expect((await load())!.profile).toMatchObject({ faction: null, onboarding: 'faction' });
    mutate((p) => { delete p.faction; delete p.onboarding; p.stages = {}; p.tutorial = 'battle'; });
    expect((await load())!.profile).toMatchObject({ faction: null, onboarding: 'common' });
  });

describe('mock supply', () => {
  const advance = (ms: number) => ((globalThis as unknown as { window: { __tchMock: { advanceTime(n: number): void } } }).window.__tchMock.advanceTime(ms));
  async function withWindow<T>(fn: () => Promise<T>): Promise<T> {
    const g = globalThis as { window?: unknown };
    const prev = g.window;
    g.window = {};
    try { return await fn(); } finally { g.window = prev; }
  }

  it('hồ sơ mới: collect/daily → 403 locked', async () => {
    const r = rig('fresh'); await login(r);
    await expect(r.t.collectSupply()).rejects.toMatchObject({ status: 403, code: 'locked' });
    await expect(r.t.claimSupplyDaily()).rejects.toMatchObject({ status: 403, code: 'locked' });
    const s = lastProfile(r).derived.supply;
    expect(s).toMatchObject({ unlocked: false, requiredStageId: 'z1s3', ratePerHour: 0, capAmount: 0, storedAmount: 0, dailyAvailable: false, nextDailyAt: null });
  });

  it('mid: derived đúng bảng 2.1; collect lần đầu = capAmount; collect lại → 409 supplyEmpty', async () => {
    const r = rig('mid'); await login(r);
    const v0 = lastProfile(r);
    const c = v0.derived.campaignProgress.cleared;
    const s = v0.derived.supply;
    expect(s).toMatchObject({ unlocked: true, ratePerHour: 6 + 3 * c, capAmount: (6 + 3 * c) * 8, storedAmount: (6 + 3 * c) * 8, accrualStartAt: null, fullAt: null, isFull: true, dailyAvailable: true });
    expect(s.dailyCrate).toEqual({ materials: (6 + 3 * c) * 3, tokens: 1 });
    await r.t.collectSupply(); await r.settle();
    const v1 = lastProfile(r);
    expect(v1.profile.resources.materials).toBe(v0.profile.resources.materials + s.capAmount);
    expect(v1.profile.supply.collectCount).toBe(1);
    expect(v1.profile.supply.recentTx).toEqual(['supply:collect:1']);
    expect(v1.derived.supply).toMatchObject({ storedAmount: 0, isFull: false });
    await expect(r.t.collectSupply()).rejects.toMatchObject({ status: 409, code: 'supplyEmpty' });
  });

  it('advanceTime đẩy profileUpdated có serverNow +1 giờ và storedAmount = ratePerHour', async () => {
    await withWindow(async () => {
      const r = rig('mid'); await login(r);
      await r.t.collectSupply(); await r.settle();
      const before = lastProfile(r);
      const n = r.log.profile.length;
      advance(3_600_000);
      expect(r.log.profile.length).toBe(n + 1);
      const after = lastProfile(r);
      expect(Date.parse(after.serverNow) - Date.parse(before.serverNow)).toBeGreaterThan(3_599_000);
      expect(after.derived.supply.storedAmount).toBe(after.derived.supply.ratePerHour);
      expect(() => advance(0)).toThrow(RangeError);
      expect(() => advance(Number.NaN)).toThrow(RangeError);
    });
  });

  it('rương: một lần mỗi ngày game; advanceTime qua nextDailyAt → mở lại được', async () => {
    await withWindow(async () => {
      const r = rig('mid'); await login(r);
      const t0 = lastProfile(r);
      await r.t.claimSupplyDaily(); await r.settle();
      const v = lastProfile(r);
      expect(v.profile.resources.tokens).toBe(t0.profile.resources.tokens + 1);
      expect(v.profile.resources.materials).toBe(t0.profile.resources.materials + t0.derived.supply.dailyCrate.materials);
      expect(v.derived.supply.dailyAvailable).toBe(false);
      await expect(r.t.claimSupplyDaily()).rejects.toMatchObject({ status: 409, code: 'supplyDailyClaimed' });
      advance(Date.parse(v.derived.supply.nextDailyAt!) - Date.parse(v.serverNow) + 1000);
      expect(lastProfile(r).derived.supply.dailyAvailable).toBe(true);
      await r.t.claimSupplyDaily(); await r.settle();
      expect(lastProfile(r).profile.supply.recentTx.filter((x) => x.startsWith('supply:daily:'))).toHaveLength(2);
    });
  });

  it('fail=n tính cả hai lệnh mới', async () => {
    const r = rig('mid', 1); await login(r);
    await expect(r.t.collectSupply()).rejects.toMatchObject({ code: 'network' });
    await expect(r.t.claimSupplyDaily()).rejects.toMatchObject({ code: 'network' });
    expect(lastProfile(r).profile.supply.collectCount).toBe(0);
  });
});
});
