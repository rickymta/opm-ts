import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../contracts/battle';
import { applyEvent, sceneFromView } from './battleScene';
import { allyUnit, damageEv, enemyUnit, makeUnit, makeView, openingEvents, snap } from './testing/battleFixtures';

const view = makeView();
const base = sceneFromView(view);
const unit = (scene: typeof base, uid: string) => {
  const u = scene.units.find((x) => x.uid === uid);
  if (!u) throw new Error('missing ' + uid);
  return u;
};

describe('sceneFromView', () => {
  it('copies units and globals', () => {
    expect(base.units).toHaveLength(2);
    expect(base.activeUid).toBe('a1');
    expect(base.energy).toEqual({ ally: 2, enemy: 2 });
    expect(base.maxRounds).toBe(15);
    expect(base.result).toBeNull();
  });
});

describe('applyEvent', () => {
  it('battleStart creates scene with allies and globals from target', () => {
    const v = makeView({ round: 3, energy: { ally: 5, enemy: 1 }, policies: { ally: 'reserve', enemy: null } });
    const ev: BattleEvent = { type: 'battleStart', allies: [snap(allyUnit())], totalWaves: 2 };
    const s = applyEvent(null, ev, v);
    expect(s.units.map((u) => u.uid)).toEqual(['a1']);
    expect(s.totalWaves).toBe(2);
    expect(s.round).toBe(3);
    expect(s.energy.ally).toBe(5);
    expect(s.policies.ally).toBe('reserve');
    expect(s.maxRounds).toBe(15);
    expect(s.energyCap).toBe(8);
  });

  it('battleStart takes covered/statuses from target unit with same uid, defaults otherwise', () => {
    const v = makeView({
      units: [
        allyUnit({ covered: true, statuses: [{ id: 'defUp', remaining: 2, value: 10, sourceUid: null }] }),
        allyUnit({ uid: 'a2', slot: 3 }),
      ],
    });
    const ev: BattleEvent = {
      type: 'battleStart',
      allies: [snap(allyUnit()), snap(allyUnit({ uid: 'a9', slot: 4 }))],
      totalWaves: 1,
    };
    const s = applyEvent(null, ev, v);
    expect(unit(s, 'a1').covered).toBe(true);
    expect(unit(s, 'a1').statuses).toHaveLength(1);
    expect(unit(s, 'a9').covered).toBe(false);
    expect(unit(s, 'a9').statuses).toEqual([]);
    expect(unit(s, 'a9').intent).toBeNull();
    expect(unit(s, 'a9').summoned).toBe(false);
  });

  it('waveStart replaces all enemy units and sets wave', () => {
    const e2 = enemyUnit({ uid: 'e2', slot: 1 });
    const v = makeView({ units: [allyUnit(), e2], wave: 2, totalWaves: 2 });
    const s = applyEvent(base, { type: 'waveStart', wave: 2, totalWaves: 2, units: [snap(e2)] }, v);
    expect(s.wave).toBe(2);
    expect(s.totalWaves).toBe(2);
    expect(s.units.map((u) => u.uid)).toEqual(['a1', 'e2']);
  });

  it('roundStart / turnStart / energy', () => {
    let s = applyEvent(base, { type: 'roundStart', round: 4, order: ['a1'] }, view);
    expect(s.round).toBe(4);
    s = applyEvent(s, { type: 'turnStart', uid: 'e1', round: 4 }, view);
    expect(s.activeUid).toBe('e1');
    s = applyEvent(s, { type: 'energy', side: 'ally', delta: 1, value: 7, wasted: 0, reason: 'basic' }, view);
    expect(s.energy).toEqual({ ally: 7, enemy: 2 });
    expect(base.energy.ally).toBe(2); // bất biến
  });

  it('policyTriggered fortify sets fortifyUsed only for fortify', () => {
    let s = applyEvent(base, { type: 'policyTriggered', side: 'ally', policy: 'fortify' }, view);
    expect(s.fortifyUsed).toEqual({ ally: true, enemy: false });
    s = applyEvent(base, { type: 'policyTriggered', side: 'enemy', policy: 'reserve' }, view);
    expect(s.fortifyUsed).toEqual({ ally: false, enemy: false });
  });

  it('damage sets hp/shield; heal sets hp; shield sets shield', () => {
    let s = applyEvent(base, damageEv('e1', 30, { shieldAfter: 4 }), view);
    expect(unit(s, 'e1').hp).toBe(30);
    expect(unit(s, 'e1').shield).toBe(4);
    s = applyEvent(s, { type: 'heal', sourceUid: 'a1', targetUid: 'e1', amount: 5, hpAfter: 35, cause: 'skill' }, view);
    expect(unit(s, 'e1').hp).toBe(35);
    s = applyEvent(s, { type: 'shield', sourceUid: 'a1', targetUid: 'a1', amount: 9, shieldAfter: 9, cause: 'skill' }, view);
    expect(unit(s, 'a1').shield).toBe(9);
    expect(unit(base, 'e1').hp).toBe(50);
  });

  it('statusApplied upserts', () => {
    let s = applyEvent(
      base,
      { type: 'statusApplied', sourceUid: 'a1', targetUid: 'e1', status: 'slow', remaining: 2, value: 20 },
      view,
    );
    expect(unit(s, 'e1').statuses).toEqual([{ id: 'slow', remaining: 2, value: 20, sourceUid: 'a1' }]);
    s = applyEvent(
      s,
      { type: 'statusApplied', sourceUid: 'a1', targetUid: 'e1', status: 'slow', remaining: 3, value: 25 },
      view,
    );
    expect(unit(s, 'e1').statuses).toEqual([{ id: 'slow', remaining: 3, value: 25, sourceUid: 'a1' }]);
    s = applyEvent(
      s,
      { type: 'statusApplied', sourceUid: null, targetUid: 'e1', status: 'mark', remaining: 1, value: 10 },
      view,
    );
    expect(unit(s, 'e1').statuses.map((x) => x.id)).toEqual(['slow', 'mark']);
  });

  it('statusExpired and statusCleansed remove statuses', () => {
    const v = makeView();
    let s = base;
    for (const status of ['slow', 'mark', 'corrode'] as const) {
      s = applyEvent(s, { type: 'statusApplied', sourceUid: null, targetUid: 'e1', status, remaining: 2, value: 5 }, v);
    }
    s = applyEvent(s, { type: 'statusExpired', targetUid: 'e1', status: 'slow' }, v);
    expect(unit(s, 'e1').statuses.map((x) => x.id)).toEqual(['mark', 'corrode']);
    s = applyEvent(s, { type: 'statusCleansed', targetUid: 'e1', statuses: ['mark', 'corrode'] }, v);
    expect(unit(s, 'e1').statuses).toEqual([]);
  });

  it('ko clears alive/statuses/shield/intent', () => {
    let s = applyEvent(
      base,
      { type: 'statusApplied', sourceUid: null, targetUid: 'e1', status: 'mark', remaining: 2, value: 5 },
      view,
    );
    s = applyEvent(s, { type: 'shield', sourceUid: null, targetUid: 'e1', amount: 3, shieldAfter: 3, cause: 'skill' }, view);
    s = applyEvent(
      s,
      {
        type: 'intent',
        uid: 'e1',
        intent: { skillId: 'x', targetSide: 'ally', targetSlot: 0, affectedSlots: [0], linkUid: null },
      },
      view,
    );
    expect(unit(s, 'e1').intent).not.toBeNull();
    s = applyEvent(s, { type: 'ko', uid: 'e1', byUid: 'a1' }, view);
    const e = unit(s, 'e1');
    expect(e.alive).toBe(false);
    expect(e.statuses).toEqual([]);
    expect(e.shield).toBe(0);
    expect(e.intent).toBeNull();
  });

  it('summon adds a summoned unit taking covered from target', () => {
    const sm = enemyUnit({ uid: 'e7', slot: 1, summoned: true, covered: true });
    const v = makeView({ units: [allyUnit(), enemyUnit(), sm] });
    const s = applyEvent(base, { type: 'summon', byUid: 'e1', unit: snap(sm) }, v);
    const u = unit(s, 'e7');
    expect(u.summoned).toBe(true);
    expect(u.covered).toBe(true);
    expect(u.alive).toBe(true);
    const s2 = applyEvent(base, { type: 'summon', byUid: 'e1', unit: snap(makeUnit({ uid: 'e8', side: 'enemy' })) }, v);
    expect(unit(s2, 'e8').summoned).toBe(true);
    expect(unit(s2, 'e8').covered).toBe(false);
  });

  it('intent sets and clears unit intent', () => {
    const intent = { skillId: 'x', targetSide: 'ally' as const, targetSlot: 0 as const, affectedSlots: [0 as const], linkUid: null };
    let s = applyEvent(base, { type: 'intent', uid: 'e1', intent }, view);
    expect(unit(s, 'e1').intent).toEqual(intent);
    s = applyEvent(s, { type: 'intent', uid: 'e1', intent: null }, view);
    expect(unit(s, 'e1').intent).toBeNull();
  });

  it('battleEnd sets result and clears active unit', () => {
    const result = { outcome: 'victory' as const, reason: 'enemiesDefeated' as const, rounds: 3, allyScore: 1, enemyScore: 0 };
    const s = applyEvent(base, { type: 'battleEnd', result }, view);
    expect(s.result).toEqual(result);
    expect(s.activeUid).toBeNull();
  });

  it('no-op events return the same scene', () => {
    const noops: BattleEvent[] = [
      { type: 'skillUsed', uid: 'a1', skillId: 's', kind: 'basic', targetSide: 'enemy', targetSlot: 0, shape: 'single', slots: [0], vfx: null },
      { type: 'skillFizzled', uid: 'a1', skillId: 's', linkUid: null },
      { type: 'turnSkipped', uid: 'a1', reason: 'stun' },
      { type: 'statusResisted', targetUid: 'e1', status: 'stun' },
      { type: 'roundEnd', round: 1 },
    ];
    for (const ev of noops) expect(applyEvent(base, ev, view)).toBe(base);
  });

  it('unknown target uid leaves the scene unchanged', () => {
    expect(applyEvent(base, damageEv('zz', 1), view)).toBe(base);
  });

  it('opening events replay to a coherent scene', () => {
    let s = null as ReturnType<typeof sceneFromView> | null;
    for (const ev of openingEvents(view)) s = applyEvent(s, ev, view);
    expect(s?.units.map((u) => u.uid)).toEqual(['a1', 'e1']);
    expect(s?.activeUid).toBe('a1');
  });
});
