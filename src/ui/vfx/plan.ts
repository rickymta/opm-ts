// Kế hoạch hiệu ứng THUẦN (không DOM): PlaybackStep → danh sách EffectPlan.
import type { BattleEvent, Side, Slot, StatusId, TargetShape, SkillDef } from '../../contracts/battle';
import { NEGATIVE_STATUSES } from '../../contracts/battle';
import type { PlaybackStep } from '../../state/types';

export type Flavour = NonNullable<SkillDef['vfx']>;
export const FLAVOURS: readonly Flavour[] = [
  'strike', 'beam', 'spin', 'drill', 'wave', 'mist', 'heal', 'shield', 'sweep', 'spore', 'pulse', 'slam',
];

export function flavourOf(v: SkillDef['vfx'] | null | undefined): Flavour {
  return v && FLAVOURS.includes(v) ? v : 'strike';
}

export type FloatGlyph = 'wedge' | 'plus' | 'shield' | 'drop';
export type FloatTone = 'damage' | 'corrode' | 'heal' | 'shield' | 'fortify' | 'chip';
export type LabelTone = 'neutral' | 'danger' | 'amber' | 'ok' | 'shield';
export type FxName = 'shieldBreak' | 'reticle' | 'hex' | 'hexFortify' | 'sparkle' | 'koFall' | 'warn' | 'sputter';
export type BannerSize = 'small' | 'normal' | 'large';
export type BannerTone = 'signal' | 'amber' | 'ok' | 'danger';

export type EffectPlan =
  | {
      type: 'skill';
      actorUid: string;
      shape: TargetShape;
      targetSide: Side;
      targetSlot: Slot | null;
      slots: Slot[];
      flavour: Flavour;
      small: boolean;
    }
  | { type: 'float'; uid: string; text: string; glyph: FloatGlyph; tone: FloatTone; lane: number }
  | { type: 'label'; uid: string; key: string; params?: Record<string, string | number>; tone: LabelTone; lane: number }
  | { type: 'tag'; uid: string; status: StatusId; negative: boolean; lane: number; expired?: boolean }
  | { type: 'fx'; uid: string; fx: FxName; lane: number }
  | { type: 'summon'; side: Side; slot: Slot }
  | {
      type: 'banner';
      key: string;
      params?: Record<string, string | number>;
      size: BannerSize;
      tone: BannerTone;
      /** Có giá trị → đặt gần phe đó (đo các ô của phe), null → giữa sân. */
      side: Side | null;
    };

const MINUS = '−';

export function planStep(step: PlaybackStep): EffectPlan[] {
  const plans: EffectPlan[] = [];
  const lanes = new Map<string, number>();
  const lane = (uid: string): number => {
    const n = lanes.get(uid) ?? 0;
    lanes.set(uid, n + 1);
    return n;
  };
  for (const e of step.events) planEvent(e, plans, lane);
  return plans;
}

function planEvent(e: BattleEvent, out: EffectPlan[], lane: (uid: string) => number): void {
  switch (e.type) {
    case 'skillUsed':
      out.push({
        type: 'skill',
        actorUid: e.uid,
        shape: e.shape,
        targetSide: e.targetSide,
        targetSlot: e.targetSlot ?? null,
        slots: [...e.slots],
        flavour: flavourOf(e.vfx),
        small: e.kind === 'basic',
      });
      return;
    case 'damage': {
      const corrode = e.cause === 'corrode';
      if (e.marked) out.push({ type: 'fx', uid: e.targetUid, fx: 'reticle', lane: 0 });
      if (e.hpLost > 0 || e.shieldAbsorbed <= 0) {
        out.push({
          type: 'float',
          uid: e.targetUid,
          text: `${MINUS}${e.hpLost}`,
          glyph: corrode ? 'drop' : 'wedge',
          tone: corrode ? 'corrode' : 'damage',
          lane: lane(e.targetUid),
        });
      }
      if (e.shieldAbsorbed > 0) {
        out.push({
          type: 'float',
          uid: e.targetUid,
          text: String(e.shieldAbsorbed),
          glyph: 'shield',
          tone: 'chip',
          lane: lane(e.targetUid),
        });
        if (e.shieldAfter === 0) {
          out.push({ type: 'fx', uid: e.targetUid, fx: 'shieldBreak', lane: 0 });
          out.push({ type: 'label', uid: e.targetUid, key: 'vfx.shieldBroken', tone: 'shield', lane: lane(e.targetUid) });
        }
      }
      return;
    }
    case 'heal':
      out.push({ type: 'float', uid: e.targetUid, text: `+${e.amount}`, glyph: 'plus', tone: 'heal', lane: lane(e.targetUid) });
      return;
    case 'shield': {
      const fortify = e.cause === 'fortify';
      out.push({
        type: 'float',
        uid: e.targetUid,
        text: `+${e.amount}`,
        glyph: 'shield',
        tone: fortify ? 'fortify' : 'shield',
        lane: lane(e.targetUid),
      });
      out.push({ type: 'fx', uid: e.targetUid, fx: fortify ? 'hexFortify' : 'hex', lane: 0 });
      return;
    }
    case 'statusApplied':
      out.push({
        type: 'tag',
        uid: e.targetUid,
        status: e.status,
        negative: NEGATIVE_STATUSES.includes(e.status),
        lane: lane(e.targetUid),
      });
      return;
    case 'statusExpired':
      out.push({
        type: 'tag',
        uid: e.targetUid,
        status: e.status,
        negative: NEGATIVE_STATUSES.includes(e.status),
        lane: lane(e.targetUid),
        expired: true,
      });
      return;
    case 'energy':
      if (e.wasted > 0) {
        out.push({ type: 'banner', key: 'vfx.energyWasted', params: { n: e.wasted }, size: 'small', tone: 'amber', side: e.side });
      }
      return;
    case 'statusResisted':
      out.push({ type: 'label', uid: e.targetUid, key: 'vfx.resisted', tone: 'neutral', lane: lane(e.targetUid) });
      return;
    case 'statusCleansed':
      out.push({ type: 'fx', uid: e.targetUid, fx: 'sparkle', lane: 0 });
      return;
    case 'ko':
      out.push({ type: 'fx', uid: e.uid, fx: 'koFall', lane: 0 });
      out.push({ type: 'label', uid: e.uid, key: 'vfx.ko', tone: 'danger', lane: lane(e.uid) });
      return;
    case 'summon':
      out.push({ type: 'summon', side: e.unit.side, slot: e.unit.slot });
      return;
    case 'skillFizzled':
      out.push({ type: 'fx', uid: e.uid, fx: 'sputter', lane: 0 });
      out.push({ type: 'label', uid: e.uid, key: 'vfx.fizzled', tone: 'amber', lane: lane(e.uid) });
      return;
    case 'turnSkipped':
      if (e.reason === 'stun' || e.reason === 'noAction') {
        out.push({
          type: 'label',
          uid: e.uid,
          key: e.reason === 'stun' ? 'vfx.skipped.stun' : 'vfx.skipped.noAction',
          tone: 'amber',
          lane: lane(e.uid),
        });
      }
      return;
    case 'intent':
      if (e.intent) out.push({ type: 'fx', uid: e.uid, fx: 'warn', lane: 0 });
      return;
    case 'battleStart':
      out.push({ type: 'banner', key: 'vfx.battleStart', size: 'normal', tone: 'signal', side: null });
      return;
    case 'waveStart':
      out.push({
        type: 'banner',
        key: 'vfx.wave',
        params: { n: e.wave, total: e.totalWaves },
        size: 'normal',
        tone: 'amber',
        side: null,
      });
      return;
    case 'roundStart':
      out.push({ type: 'banner', key: 'vfx.round', params: { n: e.round }, size: 'small', tone: 'signal', side: null });
      return;
    case 'policyTriggered':
      out.push({
        type: 'banner',
        key: `vfx.policy.${e.policy}`,
        size: 'small',
        tone: e.policy === 'fortify' ? 'amber' : 'ok',
        side: e.side,
      });
      return;
    case 'battleEnd': {
      const o = e.result.outcome;
      out.push({
        type: 'banner',
        key: `vfx.${o}`,
        size: 'large',
        tone: o === 'victory' ? 'ok' : o === 'defeat' ? 'danger' : 'amber',
        side: null,
      });
      return;
    }
    // turnStart / roundEnd: không có gì.
    default:
      return;
  }
}
