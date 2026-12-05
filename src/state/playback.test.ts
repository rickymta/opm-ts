import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../contracts/battle';
import { STEP_DURATIONS, groupEvents, stepDuration } from './playback';
import { damageEv, makeUnit, snap } from './testing/battleFixtures';

const heal = (target: string, cause: 'skill' | 'regen' | 'passive' = 'skill', source: string | null = 'a2'): BattleEvent => ({
  type: 'heal',
  sourceUid: source,
  targetUid: target,
  amount: 5,
  hpAfter: 50,
  cause,
});
const shield = (target: string, source: string | null = 'a2', cause: 'skill' | 'passive' | 'fortify' = 'skill'): BattleEvent => ({
  type: 'shield',
  sourceUid: source,
  targetUid: target,
  amount: 5,
  shieldAfter: 5,
  cause,
});
const status = (target: string, source: string | null = 'a1'): BattleEvent => ({
  type: 'statusApplied',
  sourceUid: source,
  targetUid: target,
  status: 'slow',
  remaining: 2,
  value: 20,
});
const ko = (uid: string): BattleEvent => ({ type: 'ko', uid, byUid: 'a1' });
const sizes = (g: BattleEvent[][]) => g.map((x) => x.length);

describe('groupEvents', () => {
  it('groups consecutive skill damage with same source', () => {
    const g = groupEvents([damageEv('e1', 1), damageEv('e2', 2), damageEv('e3', 3)]);
    expect(sizes(g)).toEqual([3]);
  });

  it('splits skill damage by source', () => {
    const g = groupEvents([damageEv('e1', 1), damageEv('e2', 2, { sourceUid: 'a2' })]);
    expect(sizes(g)).toEqual([1, 1]);
  });

  it('groups corrode damage regardless of source, but not with skill damage', () => {
    const g = groupEvents([
      damageEv('e1', 1, { cause: 'corrode', sourceUid: null }),
      damageEv('e2', 1, { cause: 'corrode', sourceUid: 'a9' }),
      damageEv('e3', 1),
    ]);
    expect(sizes(g)).toEqual([2, 1]);
  });

  it('groups heal (same source+cause), regen, and shield', () => {
    expect(sizes(groupEvents([heal('a1'), heal('a2'), heal('a3', 'skill', 'a9')]))).toEqual([2, 1]);
    expect(sizes(groupEvents([heal('a1', 'regen', null), heal('a2', 'regen', null), heal('a3')]))).toEqual([2, 1]);
    expect(sizes(groupEvents([shield('a1'), shield('a2'), shield('a3', 'a2', 'fortify')]))).toEqual([2, 1]);
  });

  it('groups statusApplied by source and consecutive ko', () => {
    expect(sizes(groupEvents([status('e1'), status('e2'), status('e3', 'a2')]))).toEqual([2, 1]);
    expect(sizes(groupEvents([ko('e1'), ko('e2'), ko('e3')]))).toEqual([3]);
  });

  it('everything else is a group of one and groups do not span other events', () => {
    const g = groupEvents([
      { type: 'turnStart', uid: 'a1', round: 1 },
      { type: 'turnStart', uid: 'a2', round: 1 },
      damageEv('e1', 1),
      { type: 'energy', side: 'ally', delta: 1, value: 3, wasted: 0, reason: 'basic' },
      damageEv('e2', 1),
      { type: 'summon', byUid: 'e1', unit: snap(makeUnit({ uid: 'e5', side: 'enemy' })) },
    ]);
    expect(sizes(g)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('empty input', () => {
    expect(groupEvents([])).toEqual([]);
  });
});

describe('stepDuration', () => {
  it('uses the normal table', () => {
    expect(STEP_DURATIONS.battleStart).toBe(700);
    expect(stepDuration([damageEv('e1', 1), damageEv('e2', 1)], 'normal')).toBe(420);
    expect(stepDuration([{ type: 'roundEnd', round: 1 }], 'normal')).toBe(150);
    expect(stepDuration([{ type: 'statusExpired', targetUid: 'a', status: 'slow' }], 'normal')).toBe(0);
  });

  it('fast is 0.4x rounded', () => {
    expect(stepDuration([{ type: 'waveStart', wave: 1, totalWaves: 1, units: [] }], 'fast')).toBe(360);
    expect(stepDuration([{ type: 'turnStart', uid: 'a', round: 1 }], 'fast')).toBe(88);
    expect(stepDuration([{ type: 'roundEnd', round: 1 }], 'fast')).toBe(60);
  });

  it('intent is 520 only when not null', () => {
    const intent = { skillId: 'x', targetSide: 'ally' as const, targetSlot: 0 as const, affectedSlots: [0 as const], linkUid: null };
    expect(stepDuration([{ type: 'intent', uid: 'e1', intent }], 'normal')).toBe(520);
    expect(stepDuration([{ type: 'intent', uid: 'e1', intent: null }], 'normal')).toBe(0);
    expect(stepDuration([{ type: 'intent', uid: 'e1', intent }], 'fast')).toBe(208);
  });

  it('every event type has a duration entry', () => {
    expect(Object.keys(STEP_DURATIONS)).toHaveLength(21);
  });
});
