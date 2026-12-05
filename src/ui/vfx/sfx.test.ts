import { describe, expect, it } from 'vitest';
import type { BattleEvent, Intent } from '../../contracts/battle';
import type { PlaybackStep } from '../../state/types';
import { sfxForStep } from './sfx';

const s = (...events: BattleEvent[]): PlaybackStep => ({ id: 1, kind: events[0]?.type ?? 'turnStart', events, duration: 500 });
const dmg = (o: object = {}): BattleEvent => ({
  type: 'damage', sourceUid: null, targetUid: 'e1', amount: 5, shieldAbsorbed: 0, hpLost: 5, hpAfter: 1, shieldAfter: 0, cause: 'skill', marked: false, ...o,
} as BattleEvent);
const result = (outcome: 'victory' | 'defeat' | 'draw'): BattleEvent => ({
  type: 'battleEnd', result: { outcome, reason: 'timeoutScore', rounds: 1, allyScore: 0, enemyScore: 0 },
});

describe('sfxForStep', () => {
  it('skillUsed theo vfx', () => {
    expect(sfxForStep(s({ type: 'skillUsed', uid: 'a', skillId: 'x', kind: 'basic', targetSide: 'enemy', targetSlot: 0, shape: 'single', slots: [0], vfx: null }))).toBe('basic');
    expect(sfxForStep(s({ type: 'skillUsed', uid: 'a', skillId: 'x', kind: 'active', targetSide: 'enemy', targetSlot: 0, shape: 'single', slots: [0], vfx: 'beam' }))).toBe('skillBeam');
  });
  it('damage: hit hoặc shieldBreak', () => {
    expect(sfxForStep(s(dmg()))).toBe('hit');
    expect(sfxForStep(s(dmg({ shieldAbsorbed: 3, shieldAfter: 2 })))).toBe('hit');
    expect(sfxForStep(s(dmg(), dmg({ shieldAbsorbed: 3, shieldAfter: 0 })))).toBe('shieldBreak');
  });
  it('heal, shield, status, ko', () => {
    expect(sfxForStep(s({ type: 'heal', sourceUid: null, targetUid: 'a', amount: 1, hpAfter: 1, cause: 'skill' }))).toBe('heal');
    expect(sfxForStep(s({ type: 'shield', sourceUid: null, targetUid: 'a', amount: 1, shieldAfter: 1, cause: 'skill' }))).toBe('shieldUp');
    expect(sfxForStep(s({ type: 'statusApplied', sourceUid: null, targetUid: 'a', status: 'stun', remaining: 1, value: 0 }))).toBe('statusBad');
    expect(sfxForStep(s({ type: 'statusApplied', sourceUid: null, targetUid: 'a', status: 'atkUp', remaining: 1, value: 0 }))).toBe('statusGood');
    expect(sfxForStep(s({ type: 'ko', uid: 'a', byUid: null }))).toBe('ko');
  });
  it('intent, energy, vòng, đợt, kết thúc, hụt', () => {
    const intent: Intent = { skillId: 's', targetSide: 'ally', targetSlot: 0, affectedSlots: [0], linkUid: null };
    expect(sfxForStep(s({ type: 'intent', uid: 'e', intent }))).toBe('bossIntent');
    expect(sfxForStep(s({ type: 'intent', uid: 'e', intent: null }))).toBeNull();
    expect(sfxForStep(s({ type: 'energy', side: 'ally', delta: 1, value: 3, wasted: 0, reason: 'basic' }))).toBe('energy');
    expect(sfxForStep(s({ type: 'energy', side: 'ally', delta: -2, value: 1, wasted: 0, reason: 'skillCost' }))).toBeNull();
    expect(sfxForStep(s({ type: 'roundStart', round: 1, order: [] }))).toBe('roundStart');
    expect(sfxForStep(s({ type: 'waveStart', wave: 2, totalWaves: 2, units: [] }))).toBe('waveStart');
    expect(sfxForStep(s(result('victory')))).toBe('victory');
    expect(sfxForStep(s(result('defeat')))).toBe('defeat');
    expect(sfxForStep(s(result('draw')))).toBe('draw');
    expect(sfxForStep(s({ type: 'skillFizzled', uid: 'e', skillId: 's', linkUid: null }))).toBe('error');
    expect(sfxForStep(s({ type: 'turnStart', uid: 'a', round: 1 }))).toBeNull();
    expect(sfxForStep(s({ type: 'statusExpired', targetUid: 'a', status: 'slow' }))).toBeNull();
  });
});
