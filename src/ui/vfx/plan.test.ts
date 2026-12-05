import { describe, expect, it } from 'vitest';
import battle from '../../../locales/vi/battle.json';
import common from '../../../locales/vi/common.json';
import type { BattleEvent } from '../../contracts/battle';
import type { PlaybackStep } from '../../state/types';
import { flavourOf, planStep } from './plan';

const step = (events: BattleEvent[]): PlaybackStep => ({ id: 1, kind: events[0]?.type ?? 'turnStart', events, duration: 600 });
const dmg = (o: Partial<Extract<BattleEvent, { type: 'damage' }>> = {}): BattleEvent => ({
  type: 'damage', sourceUid: 'a1', targetUid: 'e1', amount: 10, shieldAbsorbed: 0, hpLost: 10, hpAfter: 5, shieldAfter: 0,
  cause: 'skill', marked: false, ...o,
});
const keys = battle as Record<string, string>;

describe('planStep', () => {
  it('skillUsed giữ shape, slots, flavour; basic → small; vfx lạ → strike', () => {
    const [p] = planStep(step([{ type: 'skillUsed', uid: 'a1', skillId: 's', kind: 'active', targetSide: 'enemy', targetSlot: 1, shape: 'column', slots: [1, 4], vfx: 'drill' }]));
    expect(p).toMatchObject({ type: 'skill', shape: 'column', slots: [1, 4], flavour: 'drill', small: false, targetSlot: 1 });
    const [q] = planStep(step([{ type: 'skillUsed', uid: 'a1', skillId: 's', kind: 'basic', targetSide: 'enemy', targetSlot: null, shape: 'all', slots: [], vfx: null }]));
    expect(q).toMatchObject({ flavour: 'strike', small: true, shape: 'all' });
    expect(flavourOf('xyz' as never)).toBe('strike');
  });
  it('damage: số, chip khiên, vỡ khiên, đánh dấu, corrode', () => {
    expect(planStep(step([dmg()]))).toEqual([
      { type: 'float', uid: 'e1', text: '−10', glyph: 'wedge', tone: 'damage', lane: 0 },
    ]);
    const broken = planStep(step([dmg({ hpLost: 3, shieldAbsorbed: 7, shieldAfter: 0, marked: true })]));
    expect(broken.map((p) => p.type)).toEqual(['fx', 'float', 'float', 'fx', 'label']);
    expect(broken[1]).toMatchObject({ text: '−3', lane: 0 });
    expect(broken[2]).toMatchObject({ text: '7', glyph: 'shield', tone: 'chip', lane: 1 });
    expect(broken[3]).toMatchObject({ fx: 'shieldBreak' });
    const held = planStep(step([dmg({ hpLost: 0, shieldAbsorbed: 5, shieldAfter: 4 })]));
    expect(held).toHaveLength(1);
    expect(held[0]).toMatchObject({ tone: 'chip' });
    expect(planStep(step([dmg({ cause: 'corrode' })]))[0]).toMatchObject({ glyph: 'drop', tone: 'corrode' });
  });
  it('nhiều damage lên cùng đơn vị dùng lane khác nhau', () => {
    const lanes = planStep(step([dmg(), dmg()])).map((p) => (p.type === 'float' ? p.lane : -1));
    expect(lanes).toEqual([0, 1]);
  });
  it('heal / shield / fortify', () => {
    expect(planStep(step([{ type: 'heal', sourceUid: 'a1', targetUid: 'a2', amount: 8, hpAfter: 9, cause: 'skill' }]))[0]).toMatchObject({ text: '+8', glyph: 'plus', tone: 'heal' });
    const f = planStep(step([{ type: 'shield', sourceUid: null, targetUid: 'a2', amount: 6, shieldAfter: 6, cause: 'fortify' }]));
    expect(f[0]).toMatchObject({ tone: 'fortify' });
    expect(f[1]).toMatchObject({ fx: 'hexFortify' });
  });
  it('status: tag âm/dương, resisted, cleansed', () => {
    const [bad] = planStep(step([{ type: 'statusApplied', sourceUid: null, targetUid: 'e1', status: 'stun', remaining: 1, value: 0 }]));
    expect(bad).toMatchObject({ type: 'tag', negative: true, status: 'stun' });
    const [good] = planStep(step([{ type: 'statusApplied', sourceUid: null, targetUid: 'a1', status: 'regen', remaining: 2, value: 3 }]));
    expect(good).toMatchObject({ negative: false });
    expect(planStep(step([{ type: 'statusResisted', targetUid: 'e1', status: 'mark' }]))[0]).toMatchObject({ key: 'vfx.resisted' });
    expect(planStep(step([{ type: 'statusCleansed', targetUid: 'a1', statuses: ['slow'] }]))[0]).toMatchObject({ fx: 'sparkle' });
    expect(planStep(step([{ type: 'statusExpired', targetUid: 'a1', status: 'slow' }]))[0]).toMatchObject({ type: 'tag', status: 'slow', expired: true, negative: true });
  });
  it('ko, summon, fizzle, skipped, intent', () => {
    expect(planStep(step([{ type: 'ko', uid: 'e1', byUid: 'a1' }])).map((p) => p.type)).toEqual(['fx', 'label']);
    expect(planStep(step([{ type: 'summon', byUid: 'e1', unit: { uid: 'e9', defId: 'x', nameKey: 'n', side: 'enemy', slot: 4, role: 'minion', level: 1, isBoss: false, inert: false, tags: [], maxHp: 1, hp: 1, shield: 0 } }]))[0]).toEqual({ type: 'summon', side: 'enemy', slot: 4 });
    expect(planStep(step([{ type: 'skillFizzled', uid: 'e1', skillId: 's', linkUid: null }])).map((p) => p.type)).toEqual(['fx', 'label']);
    expect(planStep(step([{ type: 'turnSkipped', uid: 'a1', reason: 'stun' }]))[0]).toMatchObject({ key: 'vfx.skipped.stun' });
    expect(planStep(step([{ type: 'turnSkipped', uid: 'a1', reason: 'noAction' }]))[0]).toMatchObject({ key: 'vfx.skipped.noAction' });
    expect(planStep(step([{ type: 'turnSkipped', uid: 'a1', reason: 'inert' }]))).toEqual([]);
    expect(planStep(step([{ type: 'intent', uid: 'e1', intent: null }]))).toEqual([]);
    expect(planStep(step([{ type: 'intent', uid: 'e1', intent: { skillId: 's', targetSide: 'ally', targetSlot: 0, affectedSlots: [0], linkUid: null } }]))[0]).toMatchObject({ fx: 'warn' });
  });
  it('banner + sự kiện không có hiệu ứng', () => {
    const r = { outcome: 'victory', reason: 'enemiesDefeated', rounds: 3, allyScore: 1, enemyScore: 0 } as const;
    expect(planStep(step([{ type: 'battleEnd', result: r }]))[0]).toMatchObject({ key: 'vfx.victory', size: 'large' });
    expect(planStep(step([{ type: 'waveStart', wave: 2, totalWaves: 3, units: [] }]))[0]).toMatchObject({ key: 'vfx.wave', params: { n: 2, total: 3 } });
    expect(planStep(step([{ type: 'roundStart', round: 4, order: [] }]))[0]).toMatchObject({ key: 'vfx.round', size: 'small' });
    expect(planStep(step([{ type: 'policyTriggered', side: 'enemy', policy: 'fortify' }]))[0]).toMatchObject({ key: 'vfx.policy.fortify', side: 'enemy' });
    expect(planStep(step([{ type: 'battleStart', allies: [], totalWaves: 1 }]))[0]).toMatchObject({ key: 'vfx.battleStart', side: null });
    for (const e of [
      { type: 'energy', side: 'ally', delta: 1, value: 3, wasted: 0, reason: 'basic' },
      { type: 'turnStart', uid: 'a1', round: 1 },
      { type: 'roundEnd', round: 1 },
    ] as BattleEvent[]) expect(planStep(step([e]))).toEqual([]);
  });
  it('energy: chỉ phí Sĩ Khí mới có banner nhỏ cạnh phe đó', () => {
    const [p] = planStep(step([{ type: 'energy', side: 'enemy', delta: 0, value: 8, wasted: 2, reason: 'basic' }]));
    expect(p).toMatchObject({ type: 'banner', key: 'vfx.energyWasted', params: { n: 2 }, size: 'small', tone: 'amber', side: 'enemy' });
  });
  it('mọi khoá văn bản được dùng đều tồn tại', () => {
    const dict = { ...(common as Record<string, string>), ...keys };
    const texts = [
      ...planStep(step([{ type: 'ko', uid: 'x', byUid: null }, { type: 'skillFizzled', uid: 'x', skillId: 's', linkUid: null }, { type: 'statusResisted', targetUid: 'x', status: 'mark' }, { type: 'turnSkipped', uid: 'x', reason: 'stun' }, { type: 'turnSkipped', uid: 'x', reason: 'noAction' }, dmg({ shieldAbsorbed: 1, shieldAfter: 0 })])),
      ...(['victory', 'defeat', 'draw'] as const).flatMap((o) => planStep(step([{ type: 'battleEnd', result: { outcome: o, reason: 'timeoutScore', rounds: 1, allyScore: 0, enemyScore: 0 } }]))),
      ...(['reserve', 'fortify'] as const).flatMap((policy) => planStep(step([{ type: 'policyTriggered', side: 'ally', policy }]))),
      ...planStep(step([{ type: 'energy', side: 'ally', delta: 0, value: 8, wasted: 1, reason: 'basic' }])),
      ...planStep(step([{ type: 'battleStart', allies: [], totalWaves: 1 }, { type: 'roundStart', round: 1, order: [] }, { type: 'waveStart', wave: 1, totalWaves: 1, units: [] }])),
    ];
    for (const p of texts) if ('key' in p) expect(dict[p.key], p.key).toBeTruthy();
    for (const s of ['mark', 'slow', 'taunt', 'stun', 'corrode', 'regen', 'atkUp', 'defUp', 'defDown']) expect(dict[`status.${s}.name`], s).toBeTruthy();
  });
});
