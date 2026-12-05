/**
 * MÔ PHỎNG TRẬN ĐẤU ĐỒ CHƠI (dev only) — xấp xỉ luật trong `contracts/battle.ts`. KHÔNG phải engine thật.
 * Trạng thái dùng thẳng kiểu `BattleState` (JSON thuần → lưu sessionStorage được).
 * Một bộ giải (`Sim`) dùng chung cho apply, preview và AI.
 */
import type {
  ActionPreview, ActionResult, BattleAction, BattleEvent, BattleOutcome, BattleEndReason, BattleRules, BattleSetup,
  BattleState, BattleUnit, EffectDef, EffectSelector, EnergyReason, Intent, LockReason, PassiveCondition, PolicyId,
  PreviewEntry, SideBattleStats, Side, SkillDef, SkillOption, Slot, StatusId, TargetOption, UnitPlacement,
  UnitSnapshot, UnitTemplate, UpcomingTurn, StatusInstance,
} from '../../contracts/battle';
import { NEGATIVE_STATUSES } from '../../contracts/battle';
import type { BattleView, SkillOptionView, UnitView } from '../../contracts/api';
import { RULES } from './content';

const opp = (s: Side): Side => (s === 'ally' ? 'enemy' : 'ally');
const alive = (u: BattleUnit): boolean => u.alive && u.hp > 0;
const slot = (n: number): Slot => n as Slot;
const isNeg = (id: StatusId): boolean => NEGATIVE_STATUSES.includes(id);

export function getStatus(u: BattleUnit, id: StatusId): StatusInstance | undefined {
  return u.statuses.find((x) => x.id === id);
}
const has = (u: BattleUnit, id: StatusId): boolean => getStatus(u, id) !== undefined;
export const living = (s: BattleState, side: Side): BattleUnit[] =>
  s.units.filter((u) => u.side === side && alive(u)).sort((a, b) => a.slot - b.slot);
export const findUnit = (s: BattleState, uid: string | null | undefined): BattleUnit | undefined =>
  uid ? s.units.find((u) => u.uid === uid) : undefined;

export function effectiveStats(u: BattleUnit): { atk: number; def: number; spd: number } {
  const v = (id: StatusId) => getStatus(u, id)?.value ?? 0;
  return {
    atk: Math.max(0, Math.floor((u.atk * (100 + v('atkUp'))) / 100 + 1e-9)),
    def: Math.max(0, Math.floor((u.def * (100 + v('defUp') - v('defDown'))) / 100 + 1e-9)),
    spd: Math.max(0, Math.floor((u.spd * (100 - v('slow'))) / 100 + 1e-9)),
  };
}
export function isCovered(s: BattleState, u: BattleUnit): boolean {
  return u.slot >= 3 && s.units.some((x) => x.side === u.side && x.slot === u.slot - 3 && alive(x));
}
export function computeDamage(atk: number, power: number, def: number): number {
  return Math.max(1, Math.floor((atk * power * 100) / (100 + Math.max(0, def)) + 1e-9));
}
export function anchorForSlot(shape: string, sl: number): Slot | null {
  if (shape === 'single') return slot(sl);
  if (shape === 'column') return slot(sl % 3);
  if (shape === 'row') return slot(sl < 3 ? 0 : 3);
  return null;
}
export function snapshotUnit(u: BattleUnit): UnitSnapshot {
  return { uid: u.uid, defId: u.defId, nameKey: u.nameKey, side: u.side, slot: u.slot, role: u.role, level: u.level,
    isBoss: u.isBoss, inert: u.inert, tags: u.tags, maxHp: u.maxHp, hp: u.hp, shield: u.shield };
}

// ── RNG mulberry32 ──
export function nextRandom(state: number): { value: number; state: number } {
  let t = (state + 0x6d2b79f5) >>> 0;
  const st = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: st };
}

// ── Chọn đích ──
export function targetOptions(s: BattleState, actor: BattleUnit, skill: SkillDef): TargetOption[] {
  const t = skill.targeting;
  if (!t) return [];
  const mk = (anchor: number | null, side: Side, us: BattleUnit[]): TargetOption =>
    ({ anchor: anchor === null ? null : slot(anchor), side, slots: us.map((u) => u.slot), uids: us.map((u) => u.uid) });
  if (t.side === 'self' || t.shape === 'self') return alive(actor) ? [mk(null, actor.side, [actor])] : [];
  const enemy = t.side === 'enemy';
  const side = enemy ? opp(actor.side) : actor.side;
  const liv = living(s, side);
  if (liv.length === 0) return [];
  switch (t.shape) {
    case 'single': {
      let c = liv;
      if (enemy && !t.pierce) {
        c = liv.filter((u) => !isCovered(s, u) || has(u, 'mark'));
        const taunt = c.filter((u) => has(u, 'taunt'));
        if (taunt.length) c = taunt;
      }
      return c.map((u) => mk(u.slot, side, [u]));
    }
    case 'column':
      return [0, 1, 2].map((col) => ({ col, us: liv.filter((u) => u.slot % 3 === col) })).filter((x) => x.us.length).map((x) => mk(x.col, side, x.us));
    case 'row': {
      const front = liv.filter((u) => u.slot < 3);
      const back = liv.filter((u) => u.slot >= 3);
      const r: TargetOption[] = [];
      if (enemy && !t.pierce) {
        if (front.length) r.push(mk(0, side, front));
        else if (back.length) r.push(mk(3, side, back));
      } else {
        if (front.length) r.push(mk(0, side, front));
        if (back.length) r.push(mk(3, side, back));
      }
      return r;
    }
    default:
      return [mk(null, side, liv)];
  }
}

function freeSlot(s: BattleState, side: Side): number | null {
  for (let i = 0; i < 6; i++) if (!s.units.some((u) => u.side === side && u.slot === i && alive(u))) return i;
  return null;
}
const hasSummon = (sk: SkillDef): boolean => sk.effects.some((e) => e.type === 'summon');

export function isUsableNow(s: BattleState, u: BattleUnit, sk: SkillDef): boolean {
  if (sk.kind === 'passive' || !sk.targeting) return false;
  if (sk.kind === 'scripted' && !u.script) return false;
  if ((u.cooldowns[sk.id] ?? 0) > s.round) return false;
  return sk.cost <= s.sides[u.side].energy;
}

export function cloneState(s: BattleState): BattleState {
  return {
    ...s,
    pendingWaves: [...s.pendingWaves],
    units: s.units.map((u) => ({
      ...u, statuses: u.statuses.map((x) => ({ ...x })), cooldowns: { ...u.cooldowns }, intent: u.intent ? { ...u.intent, affectedSlots: [...u.intent.affectedSlots] } : null,
    })),
    order: [...s.order],
    sides: { ally: { ...s.sides.ally }, enemy: { ...s.sides.enemy } },
    initialDeployed: { ...s.initialDeployed },
    stats: structuredClone(s.stats),
  };
}

const emptySide = (): SideBattleStats => ({ damageDealt: 0, damageTaken: 0, healingDone: 0, shieldGiven: 0, shieldAbsorbed: 0,
  energyGained: 0, energySpent: 0, energyWasted: 0, skillsUsed: 0, basicsUsed: 0, unitsLost: 0, fizzles: 0, statusesApplied: {} });

type Ctx = 'skill' | 'passive' | 'fizzle';

class Sim {
  events: BattleEvent[] = [];
  possible: { uid: string; status: StatusId }[] = [];
  private lastHit = new Map<string, string | null>();
  constructor(public s: BattleState, private preview = false) {}

  private ev(e: BattleEvent): void { this.events.push(e); }
  private ss(side: Side): SideBattleStats { return this.s.stats.sides[side]; }

  // ── đơn vị ──
  mkUnit(t: UnitTemplate, side: Side, sl: number, summoned: boolean): BattleUnit {
    const s = this.s;
    const uid = side === 'ally' && !summoned ? `a${sl}` : `${side === 'enemy' && !summoned ? 'e' : 's'}${s.nextUidSeq++}`;
    const u: BattleUnit = {
      uid, defId: t.defId, nameKey: t.nameKey, side, slot: slot(sl), role: t.role, level: t.level, tags: t.tags,
      isBoss: !!t.isBoss, inert: !!t.inert, summoned, maxHp: Math.max(1, t.stats.hp), hp: Math.max(1, t.stats.hp), shield: 0,
      atk: t.stats.atk, def: t.stats.def, spd: t.stats.spd, alive: true, statuses: [], cooldowns: {}, skills: t.skills,
      script: t.script ?? null, scriptIndex: 0, intent: null,
    };
    s.units.push(u);
    s.stats.units[uid] = { defId: t.defId, side, damageDealt: 0, damageTaken: 0, healingDone: 0, shieldGiven: 0, kills: 0, skillsUsed: 0, knockedOut: false };
    return u;
  }

  // ── điện / chính sách ──
  addEnergy(side: Side, amount: number, reason: EnergyReason): void {
    if (amount === 0) return;
    const st = this.s.sides[side];
    if (amount > 0) {
      const actual = Math.max(0, Math.min(amount, this.s.rules.energyCap - st.energy));
      st.energy += actual;
      this.ss(side).energyGained += actual;
      this.ss(side).energyWasted += amount - actual;
      this.ev({ type: 'energy', side, delta: actual, value: st.energy, wasted: amount - actual, reason });
      this.checkFortify(side);
    } else {
      const actual = Math.min(-amount, st.energy);
      st.energy -= actual;
      if (reason === 'skillCost') this.ss(side).energySpent += actual;
      if (actual > 0) this.ev({ type: 'energy', side, delta: -actual, value: st.energy, wasted: 0, reason });
    }
  }
  private checkFortify(side: Side): void {
    const st = this.s.sides[side];
    if (st.policy !== 'fortify' || st.fortifyUsed || st.energy < this.s.rules.fortifyThreshold) return;
    st.fortifyUsed = true;
    this.ev({ type: 'policyTriggered', side, policy: 'fortify' });
    for (const u of living(this.s, side).filter((x) => x.slot < 3))
      this.giveShield(null, u, Math.floor((u.maxHp * this.s.rules.fortifyShieldPct) / 100 + 1e-9), 'fortify');
  }

  // ── thay đổi HP / khiên / trạng thái ──
  damage(src: BattleUnit | null, t: BattleUnit, amount: number, cause: 'skill' | 'corrode', marked: boolean): void {
    const absorbed = Math.min(t.shield, amount);
    t.shield -= absorbed;
    const hpLost = Math.min(t.hp, amount - absorbed);
    t.hp -= hpLost;
    this.lastHit.set(t.uid, src?.uid ?? null);
    const d = this.ss(t.side); d.damageTaken += hpLost; d.shieldAbsorbed += absorbed;
    this.s.stats.units[t.uid].damageTaken += hpLost;
    this.ss(src ? src.side : opp(t.side)).damageDealt += hpLost;
    if (src) this.s.stats.units[src.uid].damageDealt += hpLost;
    this.ev({ type: 'damage', sourceUid: src?.uid ?? null, targetUid: t.uid, amount, shieldAbsorbed: absorbed, hpLost, hpAfter: t.hp, shieldAfter: t.shield, cause, marked });
  }
  heal(src: BattleUnit | null, t: BattleUnit, amount: number, cause: 'skill' | 'regen' | 'passive'): void {
    if (!alive(t)) return;
    const actual = Math.min(amount, t.maxHp - t.hp);
    if (actual <= 0) return;
    t.hp += actual;
    this.ss(src?.side ?? t.side).healingDone += actual;
    if (src) this.s.stats.units[src.uid].healingDone += actual;
    this.ev({ type: 'heal', sourceUid: src?.uid ?? null, targetUid: t.uid, amount: actual, hpAfter: t.hp, cause });
  }
  giveShield(src: BattleUnit | null, t: BattleUnit, amount: number, cause: 'skill' | 'passive' | 'fortify'): void {
    if (!alive(t)) return;
    const cap = Math.floor((t.maxHp * this.s.rules.shieldCapPct) / 100 + 1e-9);
    const actual = Math.min(amount, cap - t.shield);
    if (actual <= 0) return;
    t.shield += actual;
    this.ss(src?.side ?? t.side).shieldGiven += actual;
    if (src) this.s.stats.units[src.uid].shieldGiven += actual;
    this.ev({ type: 'shield', sourceUid: src?.uid ?? null, targetUid: t.uid, amount: actual, shieldAfter: t.shield, cause });
  }
  applyStatus(src: BattleUnit | null, t: BattleUnit, e: Extract<EffectDef, { type: 'status' }>): void {
    if (!alive(t)) return;
    if (e.chance != null && e.chance < 1) {
      if (this.preview) { this.possible.push({ uid: t.uid, status: e.status }); return; }
      const r = nextRandom(this.s.rngState);
      this.s.rngState = r.state;
      if (r.value >= e.chance) { this.ev({ type: 'statusResisted', targetUid: t.uid, status: e.status }); return; }
    }
    const value = e.value ?? (e.valueAtkScale != null && src ? Math.floor(effectiveStats(src).atk * e.valueAtkScale + 1e-9) : this.s.rules.statusDefaults[e.status] ?? 0);
    const duration = e.status === 'stun' ? 1 : Math.max(1, e.duration);
    let x = getStatus(t, e.status);
    if (!x) { x = { id: e.status, remaining: duration, value, sourceUid: src?.uid ?? null }; t.statuses.push(x); }
    else { x.remaining = Math.max(x.remaining, duration); x.value = Math.max(x.value, value); x.sourceUid = src?.uid ?? x.sourceUid; }
    const ap = this.ss(src?.side ?? t.side).statusesApplied;
    ap[e.status] = (ap[e.status] ?? 0) + 1;
    this.ev({ type: 'statusApplied', sourceUid: src?.uid ?? null, targetUid: t.uid, status: e.status, remaining: x.remaining, value: x.value });
  }
  private cleanse(t: BattleUnit, count: number | null | undefined): void {
    const removed: StatusId[] = [];
    for (let i = 0; i < t.statuses.length && removed.length < (count ?? 99);) {
      if (isNeg(t.statuses[i].id)) removed.push(t.statuses.splice(i, 1)[0].id); else i++;
    }
    if (removed.length) this.ev({ type: 'statusCleansed', targetUid: t.uid, statuses: removed });
  }

  // ── nội tại ──
  private cond(c: PassiveCondition | null | undefined, self: BattleUnit, other: BattleUnit | null): boolean {
    if (!c) return true;
    if (c.selfInFront != null && (self.slot < 3) !== c.selfInFront) return false;
    if (c.selfInBack != null && (self.slot >= 3) !== c.selfInBack) return false;
    if (c.selfHpBelowPct != null && !(self.hp * 100 < c.selfHpBelowPct * self.maxHp)) return false;
    if (c.allyWithTagAlive && !this.s.units.some((u) => u.side === self.side && u.uid !== self.uid && alive(u) && u.tags.includes(c.allyWithTagAlive!))) return false;
    if (!other) return true;
    if (c.otherHasStatus && !has(other, c.otherHasStatus)) return false;
    if (c.otherHpBelowPct != null && !(other.hp * 100 < c.otherHpBelowPct * other.maxHp)) return false;
    if (c.otherHpAbovePct != null && !(other.hp * 100 >= c.otherHpAbovePct * other.maxHp)) return false;
    if (c.otherInBack != null && (other.slot >= 3) !== c.otherInBack) return false;
    if (c.otherShielded != null && (other.shield > 0) !== c.otherShielded) return false;
    return true;
  }
  private modSum(owner: BattleUnit, stat: string, other: BattleUnit | null): number {
    let sum = 0;
    for (const k of owner.skills) for (const p of k.passives ?? [])
      if (p.type === 'modifier' && p.stat === stat && this.cond(p.condition, owner, other)) sum += p.value;
    return sum;
  }
  runTriggers(on: 'roundStart' | 'roundEnd' | 'waveStart' | 'onKill', only?: BattleUnit): void {
    const owners = only ? [only] : [...living(this.s, 'ally'), ...living(this.s, 'enemy')];
    for (const o of owners) for (const k of o.skills) for (const p of k.passives ?? [])
      if (p.type === 'trigger' && p.on === on && alive(o) && this.cond(p.condition, o, null)) this.applyEffects(o, p.effects, [], 'passive');
  }

  // ── effect ──
  private recipients(user: BattleUnit, to: EffectSelector | null | undefined, targets: BattleUnit[], ctx: Ctx): BattleUnit[] {
    let sel: EffectSelector = to ?? 'targets';
    if (sel === 'targets' && ctx !== 'skill') sel = 'self';
    const s = this.s;
    const lowest = (us: BattleUnit[]) => {
      let b: BattleUnit | null = null;
      for (const u of us) if (!b || u.hp * b.maxHp < b.hp * u.maxHp) b = u;
      return b ? [b] : [];
    };
    switch (sel) {
      case 'targets': return targets.filter(alive).sort((a, b) => a.slot - b.slot);
      case 'self': return alive(user) ? [user] : [];
      case 'allAllies': return living(s, user.side);
      case 'frontAllies': return living(s, user.side).filter((u) => u.slot < 3);
      case 'allEnemies': return living(s, opp(user.side));
      case 'lowestHpAlly': return lowest(living(s, user.side));
      case 'lowestHpEnemy': return lowest(living(s, opp(user.side)));
      case 'highestAtkEnemy': {
        let b: BattleUnit | null = null;
        for (const u of living(s, opp(user.side))) if (!b || effectiveStats(u).atk > effectiveStats(b).atk) b = u;
        return b ? [b] : [];
      }
    }
  }
  private scaled(user: BattleUnit, t: BattleUnit, atkScale?: number | null, pct?: number | null): number {
    return (atkScale != null ? Math.floor(effectiveStats(user).atk * atkScale + 1e-9) : 0) + (pct != null ? Math.floor((t.maxHp * pct) / 100 + 1e-9) : 0);
  }
  applyEffects(user: BattleUnit, effects: EffectDef[], targets: BattleUnit[], ctx: Ctx): void {
    for (const e of effects) {
      switch (e.type) {
        case 'damage':
          for (const t of this.recipients(user, e.to, targets, ctx)) {
            let dealt = this.modSum(user, 'damageDealtPct', t);
            if (e.bonusVsStatus?.status && has(t, e.bonusVsStatus.status)) dealt += e.bonusVsStatus.pct;
            const mark = getStatus(t, 'mark');
            const taken = this.modSum(t, 'damageTakenPct', user) + (mark?.value ?? 0);
            const coef = e.power * Math.max(0.1, 1 + dealt / 100) * Math.max(0.1, 1 + taken / 100);
            this.damage(user, t, computeDamage(effectiveStats(user).atk, coef, effectiveStats(t).def), 'skill', !!mark);
          }
          break;
        case 'heal':
          for (const t of this.recipients(user, e.to, targets, ctx)) {
            const mult = Math.max(0.1, 1 + this.modSum(user, 'healDonePct', t) / 100);
            this.heal(user, t, Math.floor(this.scaled(user, t, e.atkScale, e.pctMaxHp) * mult + 1e-9), ctx === 'passive' ? 'passive' : 'skill');
          }
          break;
        case 'shield':
          for (const t of this.recipients(user, e.to, targets, ctx)) this.giveShield(user, t, this.scaled(user, t, e.atkScale, e.pctMaxHp), ctx === 'passive' ? 'passive' : 'skill');
          break;
        case 'status':
          for (const t of this.recipients(user, e.to, targets, ctx)) this.applyStatus(user, t, e);
          break;
        case 'cleanse':
          for (const t of this.recipients(user, e.to, targets, ctx)) this.cleanse(t, e.count);
          break;
        case 'energy':
          this.addEnergy(e.side === 'own' ? user.side : opp(user.side), e.amount, 'effect');
          break;
        case 'summon': {
          const tpl = this.s.summonTemplates[e.templateId];
          if (!tpl) break;
          for (let i = 0; i < e.count; i++) {
            const fs = freeSlot(this.s, user.side);
            if (fs === null) break;
            this.s.units = this.s.units.filter((u) => !(u.side === user.side && u.slot === fs && !alive(u)));
            this.ev({ type: 'summon', byUid: user.uid, unit: snapshotUnit(this.mkUnit(tpl, user.side, fs, true)) });
          }
          break;
        }
      }
    }
  }

  /** Bước 2–4. */
  executeSkill(actor: BattleUnit, sk: SkillDef, opt: TargetOption): void {
    const s = this.s;
    if (sk.cost > 0) this.addEnergy(actor.side, -sk.cost, 'skillCost');
    if (sk.cooldown > 0) actor.cooldowns[sk.id] = s.round + sk.cooldown + 1;
    if (sk.kind === 'basic') this.ss(actor.side).basicsUsed++;
    else { this.ss(actor.side).skillsUsed++; s.stats.units[actor.uid].skillsUsed++; }
    this.ev({ type: 'skillUsed', uid: actor.uid, skillId: sk.id, kind: sk.kind, targetSide: opt.side, targetSlot: opt.anchor,
      shape: sk.targeting?.shape ?? 'self', slots: opt.slots, vfx: sk.vfx ?? null });
    let fizzled = false;
    if (sk.channel) {
      const linkUid = actor.intent && actor.intent.skillId === sk.id ? actor.intent.linkUid : null;
      const link = findUnit(s, linkUid);
      if (!link || !alive(link)) {
        fizzled = true;
        this.ss(actor.side).fizzles++;
        this.ev({ type: 'skillFizzled', uid: actor.uid, skillId: sk.id, linkUid });
        this.applyEffects(actor, sk.channel.onFizzle, [actor], 'fizzle');
      }
    }
    if (!fizzled) this.applyEffects(actor, sk.effects, opt.uids.map((u) => findUnit(s, u)).filter((u): u is BattleUnit => !!u), 'skill');
    if (sk.energyGain > 0) this.addEnergy(actor.side, sk.energyGain, 'basic');
  }

  // ── knock-out / kết thúc ──
  processKnockouts(): void {
    for (;;) {
      const dead = this.s.units.filter((u) => u.alive && u.hp <= 0).sort((a, b) => (a.side === b.side ? a.slot - b.slot : a.side === 'ally' ? -1 : 1));
      if (!dead.length) return;
      const killers: BattleUnit[] = [];
      for (const u of dead) {
        u.alive = false; u.hp = 0; u.shield = 0; u.statuses = []; u.intent = null;
        this.ss(u.side).unitsLost++;
        this.s.stats.units[u.uid].knockedOut = true;
        const by = this.lastHit.get(u.uid) ?? null;
        this.ev({ type: 'ko', uid: u.uid, byUid: by });
        const k = findUnit(this.s, by);
        if (k) { this.s.stats.units[k.uid].kills++; killers.push(k); }
      }
      for (const k of killers) if (alive(k)) this.runTriggers('onKill', k);
    }
  }
  scores(): { ally: number; enemy: number } {
    const s = this.s;
    let ally = 0, enemy = 0;
    for (const u of s.units) if (alive(u)) { if (u.side === 'ally') ally += u.hp / u.maxHp; else enemy += u.hp / u.maxHp; }
    for (const w of s.pendingWaves) enemy += w.length;
    return { ally: Math.min(1, ally / Math.max(1, s.initialDeployed.ally)), enemy: Math.min(1, enemy / Math.max(1, s.initialDeployed.enemy)) };
  }
  private end(outcome: BattleOutcome, reason: BattleEndReason): void {
    const sc = this.scores();
    const s = this.s;
    s.phase = 'ended'; s.activeUid = null;
    s.result = { outcome, reason, rounds: Math.max(1, s.round), allyScore: sc.ally, enemyScore: sc.enemy };
    this.ev({ type: 'battleEnd', result: s.result });
  }
  checkEnd(): boolean {
    const s = this.s;
    if (s.phase === 'ended') return true;
    const tag = s.objective.protectTag;
    if (tag && s.units.some((u) => u.side === 'ally' && !alive(u) && u.tags.includes(tag))) { this.end('defeat', 'deviceDestroyed'); return true; }
    if (!s.units.some((u) => u.side === 'ally' && alive(u) && !u.inert)) { this.end('defeat', 'alliesDefeated'); return true; }
    if (s.pendingWaves.length === 0 && living(s, 'enemy').length === 0) { this.end('victory', 'enemiesDefeated'); return true; }
    return false;
  }

  // ── lượt / vòng / đợt ──
  finishTurn(actor: BattleUnit): void {
    const s = this.s;
    if (this.checkEnd()) return;
    if (actor.script && alive(actor)) { actor.scriptIndex++; actor.intent = null; }
    if (this.needsWave()) { this.endRoundAndBegin(); this.advance(); return; }
    if (actor.script && alive(actor)) this.planIntent(actor);
    this.refreshIntents();
    s.orderIndex++;
    this.advance();
  }
  private needsWave(): boolean { return this.s.pendingWaves.length > 0 && living(this.s, 'enemy').length === 0; }
  hasLegalAction(u: BattleUnit): boolean {
    if (u.script) return resolveScripted(this.s, u) !== null;
    return u.skills.some((k) => isUsableNow(this.s, u, k) && targetOptions(this.s, u, k).length > 0);
  }
  advance(): void {
    const s = this.s;
    s.activeUid = null;
    for (let guard = 0; s.phase !== 'ended'; guard++) {
      if (guard > 5000) throw new Error('mock sim: vòng lặp lượt không dừng');
      if (s.orderIndex >= s.order.length) { this.endRoundAndBegin(); continue; }
      const u = findUnit(s, s.order[s.orderIndex]);
      if (!u || !alive(u)) { s.orderIndex++; continue; }
      if (u.inert) { this.ev({ type: 'turnSkipped', uid: u.uid, reason: 'inert' }); s.orderIndex++; continue; }
      const stun = getStatus(u, 'stun');
      if (stun) {
        u.statuses = u.statuses.filter((x) => x !== stun);
        this.ev({ type: 'turnSkipped', uid: u.uid, reason: 'stun' });
        this.ev({ type: 'statusExpired', targetUid: u.uid, status: 'stun' });
        s.orderIndex++; continue;
      }
      if (!this.hasLegalAction(u)) {
        this.ev({ type: 'turnStart', uid: u.uid, round: s.round });
        this.ev({ type: 'turnSkipped', uid: u.uid, reason: 'noAction' });
        if (u.script) { u.scriptIndex++; this.planIntent(u); }
        s.orderIndex++; continue;
      }
      s.activeUid = u.uid;
      this.ev({ type: 'turnStart', uid: u.uid, round: s.round });
      return;
    }
    s.activeUid = null;
  }
  private endRoundAndBegin(): void {
    this.endRound();
    if (this.s.phase === 'ended') return;
    if (this.needsWave()) this.deployWave();
    this.startRound();
  }
  private endRound(): void {
    const s = this.s;
    const all = () => [...living(s, 'ally'), ...living(s, 'enemy')];
    for (const u of all()) { const c = getStatus(u, 'corrode'); if (c && c.value > 0) this.damage(findUnit(s, c.sourceUid) ?? null, u, c.value, 'corrode', false); }
    for (const u of all()) { const r = getStatus(u, 'regen'); if (r && r.value > 0) this.heal(findUnit(s, r.sourceUid) ?? null, u, r.value, 'regen'); }
    this.runTriggers('roundEnd');
    this.processKnockouts();
    if (this.checkEnd()) return;
    for (const u of s.units) {
      if (!u.alive) continue;
      u.statuses = u.statuses.filter((x) => {
        if (x.id === 'stun') return true;
        x.remaining--;
        if (x.remaining <= 0) { this.ev({ type: 'statusExpired', targetUid: u.uid, status: x.id }); return false; }
        return true;
      });
    }
    this.ev({ type: 'roundEnd', round: s.round });
    if (s.objective.surviveRounds != null && s.round >= s.objective.surviveRounds) { this.end('victory', 'survived'); return; }
    if (s.round >= s.rules.maxRounds) {
      const sc = this.scores();
      this.end(sc.ally > sc.enemy + 1e-9 ? 'victory' : sc.enemy > sc.ally + 1e-9 ? 'defeat' : 'draw', 'timeoutScore');
    }
  }
  startRound(): void {
    const s = this.s;
    s.round++;
    if (s.round % 2 === 0) for (const side of ['ally', 'enemy'] as Side[]) if (s.sides[side].policy === 'reserve') this.addEnergy(side, s.rules.reserveAmount, 'reserve');
    this.runTriggers('roundStart');
    this.processKnockouts();
    if (this.checkEnd()) return;
    s.order = turnOrder(s).map((u) => u.uid);
    s.orderIndex = 0;
    this.ev({ type: 'roundStart', round: s.round, order: [...s.order] });
    for (const u of [...living(s, 'ally'), ...living(s, 'enemy')]) if (u.script && !u.intent) this.planIntent(u);
  }
  deployWave(): void {
    const s = this.s;
    s.units = s.units.filter((u) => !(u.side === 'enemy' && !u.alive));
    const wave = s.pendingWaves.shift() as UnitPlacement[];
    s.wave++;
    const snaps = [...wave].sort((a, b) => a.slot - b.slot).map((p) => snapshotUnit(this.mkUnit(p, 'enemy', p.slot, false)));
    this.ev({ type: 'waveStart', wave: s.wave, totalWaves: s.totalWaves, units: snaps });
    this.runTriggers('waveStart');
  }

  // ── kịch bản & ý định ──
  planIntent(u: BattleUnit): void {
    let intent: Intent | null = null;
    const pat = u.script?.pattern ?? [];
    if (pat.length) {
      const step = pat[u.scriptIndex % pat.length];
      intent = this.tryPlan(u, step.skillId);
      if (!intent && step.fallbackSkillId) intent = this.tryPlan(u, step.fallbackSkillId);
      if (!intent) { const b = u.skills.find((k) => k.kind === 'basic'); if (b) intent = this.tryPlan(u, b.id); }
    }
    u.intent = intent;
    this.ev({ type: 'intent', uid: u.uid, intent });
  }
  private tryPlan(u: BattleUnit, skillId: string): Intent | null {
    const s = this.s;
    const sk = u.skills.find((k) => k.id === skillId);
    if (!sk || !isUsableNow(s, u, sk)) return null;
    if (sk.channel) {
      const links = living(s, u.side).filter((l) => l.uid !== u.uid && l.tags.includes(sk.channel!.linkTag));
      if (!links.length) return null;
      const oppLiv = living(s, opp(u.side));
      const withT = links.filter((l) => oppLiv.some((o) => o.slot % 3 === l.slot % 3));
      const pool = withT.length ? withT : links;
      const r = nextRandom(s.rngState);
      s.rngState = r.state;
      const link = pool[Math.min(pool.length - 1, Math.floor(r.value * pool.length))];
      const col = link.slot % 3;
      return { skillId: sk.id, targetSide: opp(u.side), targetSlot: slot(col), affectedSlots: oppLiv.filter((o) => o.slot % 3 === col).map((o) => o.slot), linkUid: link.uid };
    }
    if (hasSummon(sk) && freeSlot(s, u.side) === null) return null;
    const opts = targetOptions(s, u, sk);
    if (!opts.length) return null;
    const o = opts.length === 1 ? opts[0] : pickTarget(s, u, sk, opts);
    return { skillId: sk.id, targetSide: o.side, targetSlot: o.anchor, affectedSlots: o.slots, linkUid: null };
  }
  private refreshIntents(): void {
    const s = this.s;
    for (const u of [...living(s, 'ally'), ...living(s, 'enemy')]) {
      const it = u.intent;
      if (!u.script || !it) continue;
      const sk = u.skills.find((k) => k.id === it.skillId);
      if (!sk?.targeting) continue;
      let updated: Intent | null = null;
      if (sk.channel) {
        if (it.targetSlot !== null) {
          const slots = living(s, it.targetSide).filter((o) => o.slot % 3 === it.targetSlot).map((o) => o.slot);
          if (slots.join() !== it.affectedSlots.join()) updated = { ...it, affectedSlots: slots };
        }
      } else {
        const opts = targetOptions(s, u, sk);
        const m = opts.find((o) => o.anchor === it.targetSlot);
        if (m) { if (m.slots.join() !== it.affectedSlots.join()) updated = { ...it, affectedSlots: m.slots }; }
        else if (opts.length) { const o = opts.length === 1 ? opts[0] : pickTarget(s, u, sk, opts); updated = { ...it, targetSide: o.side, targetSlot: o.anchor, affectedSlots: o.slots }; }
      }
      if (updated) { u.intent = updated; this.ev({ type: 'intent', uid: u.uid, intent: updated }); }
    }
  }
}

export function turnOrder(s: BattleState): BattleUnit[] {
  return s.units.filter(alive).map((u) => ({ u, spd: effectiveStats(u).spd }))
    .sort((a, b) => b.spd - a.spd || a.u.slot - b.u.slot || (a.u.side === b.u.side ? 0 : a.u.side === 'ally' ? -1 : 1)).map((x) => x.u);
}

/** Hành động của đơn vị có kịch bản: theo ý định; hết đích → fallback → đòn thường → null. */
export function resolveScripted(s: BattleState, u: BattleUnit): BattleAction | null {
  const pat = u.script?.pattern ?? [];
  if (!pat.length) return null;
  const step = pat[u.scriptIndex % pat.length];
  const intended = u.intent?.skillId ?? null;
  if (u.intent) {
    const sk = u.skills.find((k) => k.id === u.intent!.skillId);
    if (sk && isUsableNow(s, u, sk)) {
      const opts = targetOptions(s, u, sk);
      const m = opts.find((o) => o.anchor === u.intent!.targetSlot);
      if (m) return { actorUid: u.uid, skillId: sk.id, targetSlot: m.anchor };
      if (opts.length) return { actorUid: u.uid, skillId: sk.id, targetSlot: pickTarget(s, u, sk, opts).anchor };
    }
  }
  const cands: (string | null | undefined)[] = [];
  if (!intended) cands.push(step.skillId);
  cands.push(step.fallbackSkillId, u.skills.find((k) => k.kind === 'basic')?.id);
  for (const id of cands) {
    if (!id || id === intended) continue;
    const sk = u.skills.find((k) => k.id === id);
    if (!sk || sk.channel || !isUsableNow(s, u, sk)) continue;
    if (hasSummon(sk) && freeSlot(s, u.side) === null) continue;
    const opts = targetOptions(s, u, sk);
    if (opts.length) return { actorUid: u.uid, skillId: sk.id, targetSlot: (opts.length === 1 ? opts[0] : pickTarget(s, u, sk, opts)).anchor };
  }
  return null;
}

// ── mô phỏng thử (preview + AI) ──
interface SimResult { entries: PreviewEntry[]; after: BattleState; events: BattleEvent[] }
function simulate(s: BattleState, actor: BattleUnit, sk: SkillDef, opt: TargetOption): SimResult {
  const sim = new Sim(cloneState(s), true);
  const a = findUnit(sim.s, actor.uid) as BattleUnit;
  sim.executeSkill(a, sk, opt);
  const map = new Map<string, PreviewEntry>();
  const get = (uid: string): PreviewEntry | null => {
    const u = findUnit(sim.s, uid);
    if (!u) return null;
    let e = map.get(uid);
    if (!e) { e = { uid, side: u.side, slot: u.slot, damage: 0, shieldAbsorbed: 0, hpLost: 0, lethal: false, heal: 0, shield: 0, statuses: [], possibleStatuses: [] }; map.set(uid, e); }
    return e;
  };
  for (const uid of opt.uids) get(uid);
  for (const ev of sim.events) {
    if (ev.type === 'damage') { const e = get(ev.targetUid); if (e) { e.damage += ev.amount; e.shieldAbsorbed += ev.shieldAbsorbed; e.hpLost += ev.hpLost; } }
    else if (ev.type === 'heal') { const e = get(ev.targetUid); if (e) e.heal += ev.amount; }
    else if (ev.type === 'shield') { const e = get(ev.targetUid); if (e) e.shield += ev.amount; }
    else if (ev.type === 'statusApplied') { const e = get(ev.targetUid); if (e && !e.statuses.includes(ev.status)) e.statuses.push(ev.status); }
  }
  for (const p of sim.possible) { const e = get(p.uid); if (e && !e.possibleStatuses.includes(p.status)) e.possibleStatuses.push(p.status); }
  for (const e of map.values()) { const u = findUnit(sim.s, e.uid); e.lethal = !!u && u.hp <= 0 && e.hpLost > 0; }
  return { entries: [...map.values()].sort((x, y) => (x.side === y.side ? x.slot - y.slot : x.side === 'ally' ? -1 : 1)), after: sim.s, events: sim.events };
}

export function previewAction(s: BattleState, action: BattleAction): ActionPreview {
  const err = validate(s, action);
  if (err) return { ok: false, lockReason: err.reason, entries: [], energyAfter: s.sides.ally.energy };
  const actor = findUnit(s, action.actorUid) as BattleUnit;
  const sk = actor.skills.find((k) => k.id === action.skillId) as SkillDef;
  const opt = targetOptions(s, actor, sk).find((o) => o.anchor === action.targetSlot) as TargetOption;
  const r = simulate(s, actor, sk, opt);
  return { ok: true, lockReason: null, entries: r.entries, energyAfter: r.after.sides[actor.side].energy };
}

// ── AI ──
function score(s: BattleState, u: BattleUnit, sk: SkillDef, opt: TargetOption): number {
  const style = s.sides[u.side].ai.style;
  const focus = s.sides[u.side].ai.focusTag ?? null;
  const w = { damage: style === 'aggressive' ? 1.25 : 0.95, heal: style === 'defensive' ? 1.4 : 1, guard: style === 'defensive' ? 1.6 : 0.8, debuff: style === 'control' ? 1.8 : 1 };
  const r = simulate(s, u, sk, opt);
  const teamAtk = Math.max(20, effectiveStats(u).atk);
  let sc = 0;
  for (const e of r.entries) {
    const before = findUnit(s, e.uid);
    if (!before) continue;
    const ratio = before.hp / before.maxHp;
    if (e.side !== u.side) {
      let v = (e.hpLost + 0.4 * e.shieldAbsorbed) * (1 + 0.5 * (1 - ratio)) * w.damage;
      if (e.lethal) v += (1.5 + (before.isBoss ? 2 : 0)) * teamAtk;
      if (focus && before.tags.includes(focus)) v = v * 2 + (e.hpLost > 0 ? teamAtk : 0);
      const deb = e.statuses.length + 0.4 * e.possibleStatuses.length;
      sc += v + (e.lethal ? 0 : deb * 0.6 * teamAtk * w.debuff);
    } else {
      sc += e.heal * (ratio < 0.5 ? 1.5 : 0.6) * w.heal + e.shield * (before.shield > 0 ? 0.25 : 0.7) * w.guard;
      for (const st of e.statuses) if (!has(before, st)) sc += (st === 'taunt' ? 0.9 : 0.4) * teamAtk * (isNeg(st) ? 0 : 1);
    }
  }
  if (r.events.some((e) => e.type === 'summon')) sc += 1.2 * teamAtk;
  const energy = s.sides[u.side].energy;
  sc -= sk.cost * 0.25 * teamAtk * (1 - (0.7 * energy) / s.rules.energyCap) * (style === 'defensive' ? 1.2 : 1);
  sc += sk.energyGain * 0.25 * teamAtk;
  return sc;
}
function pickTarget(s: BattleState, u: BattleUnit, sk: SkillDef, opts: TargetOption[]): TargetOption {
  let best = opts[0], bs = -Infinity;
  for (const o of opts) { const v = score(s, u, sk, o); if (v > bs + 1e-9) { bs = v; best = o; } }
  return best;
}
export function chooseAction(s: BattleState): BattleAction {
  const u = findUnit(s, s.activeUid);
  if (!u) throw new Error('mock sim: không có đơn vị tới lượt');
  if (u.script) { const sc = resolveScripted(s, u); if (sc) return sc; }
  let best: BattleAction | null = null, bs = -Infinity;
  for (const k of u.skills) {
    if (!isUsableNow(s, u, k)) continue;
    for (const o of targetOptions(s, u, k)) {
      const v = score(s, u, k, o);
      if (v > bs + 1e-9) { bs = v; best = { actorUid: u.uid, skillId: k.id, targetSlot: o.anchor }; }
    }
  }
  if (!best) throw new Error('mock sim: đơn vị không có hành động hợp lệ');
  return best;
}

// ── tuỳ chọn kỹ năng / hợp lệ ──
export function getSkillOptions(s: BattleState, uid: string): SkillOption[] {
  const u = findUnit(s, uid);
  if (!u) return [];
  return u.skills.filter((k) => k.kind !== 'passive').map((skill): SkillOption => {
    const cdLeft = Math.max(0, (u.cooldowns[skill.id] ?? 0) - s.round);
    const energyShort = Math.max(0, skill.cost - s.sides[u.side].energy);
    const targets = targetOptions(s, u, skill);
    let lock: LockReason | null = null;
    if (s.phase === 'ended') lock = 'battleOver';
    else if (skill.kind === 'scripted' && !u.script) lock = 'scriptedOnly';
    else if (cdLeft > 0) lock = 'onCooldown';
    else if (energyShort > 0) lock = 'notEnoughEnergy';
    else if (!targets.length) lock = 'noValidTarget';
    return { skill, usable: lock === null, lockReason: lock, cooldownRemaining: cdLeft, energyShort, targets: lock === null ? targets : [] };
  });
}
function validate(s: BattleState, a: BattleAction): { reason: LockReason } | null {
  if (s.phase === 'ended') return { reason: 'battleOver' };
  if (a.actorUid !== s.activeUid) return { reason: 'notYourTurn' };
  const u = findUnit(s, a.actorUid) as BattleUnit;
  const sk = u.skills.find((k) => k.id === a.skillId);
  if (!sk) return { reason: 'unknownSkill' };
  if (sk.kind === 'passive') return { reason: 'passiveSkill' };
  if (sk.kind === 'scripted' && !u.script) return { reason: 'scriptedOnly' };
  if ((u.cooldowns[sk.id] ?? 0) > s.round) return { reason: 'onCooldown' };
  if (sk.cost > s.sides[u.side].energy) return { reason: 'notEnoughEnergy' };
  const opts = targetOptions(s, u, sk);
  if (!opts.length) return { reason: 'noValidTarget' };
  if (!opts.some((o) => o.anchor === a.targetSlot)) return { reason: 'invalidTarget' };
  return null;
}
export function applyAction(state: BattleState, action: BattleAction): ActionResult {
  const err = validate(state, action);
  if (err) return { ok: false, error: err.reason, state, events: [] };
  const sim = new Sim(cloneState(state));
  const actor = findUnit(sim.s, action.actorUid) as BattleUnit;
  const sk = actor.skills.find((k) => k.id === action.skillId) as SkillDef;
  const opt = targetOptions(sim.s, actor, sk).find((o) => o.anchor === action.targetSlot) as TargetOption;
  sim.executeSkill(actor, sk, opt);
  sim.processKnockouts();
  sim.finishTurn(actor);
  return { ok: true, state: sim.s, events: sim.events };
}

/** Chạy lượt địch tới khi tới lượt phe ta hoặc hết trận. Trả trạng thái mới + sự kiện nối thêm. */
export function runEnemyTurns(state: BattleState): { state: BattleState; events: BattleEvent[] } {
  let cur = state;
  const events: BattleEvent[] = [];
  for (let i = 0; i < 200 && cur.phase !== 'ended'; i++) {
    const u = findUnit(cur, cur.activeUid);
    if (!u || u.side === 'ally') break;
    const r = applyAction(cur, chooseAction(cur));
    if (!r.ok) throw new Error(`mock sim: AI địch chọn sai (${r.error})`);
    cur = r.state;
    events.push(...r.events);
  }
  return { state: cur, events };
}

export function upcomingTurns(s: BattleState, count = 8): UpcomingTurn[] {
  const out: UpcomingTurn[] = [];
  if (s.phase === 'ended') return out;
  for (let i = s.orderIndex; i < s.order.length && out.length < count; i++) {
    const u = findUnit(s, s.order[i]);
    if (u && alive(u) && !u.inert) out.push({ uid: u.uid, round: s.round, projected: false });
  }
  const next = turnOrder(s).filter((u) => !u.inert);
  for (let k = 0; out.length < count && next.length; k++) out.push({ uid: next[k % next.length].uid, round: s.round + 1 + Math.floor(k / next.length), projected: true });
  return out;
}

export function makeView(s: BattleState): BattleView {
  const units: UnitView[] = s.units.map((u) => {
    const e = effectiveStats(u);
    return {
      uid: u.uid, defId: u.defId as UnitView['defId'], nameKey: u.nameKey, side: u.side, slot: u.slot, role: u.role, level: u.level,
      isBoss: u.isBoss, inert: u.inert, summoned: u.summoned, tags: u.tags, alive: u.alive, maxHp: u.maxHp, hp: u.hp, shield: u.shield,
      atk: e.atk, def: e.def, spd: e.spd, statuses: u.statuses.map((x) => ({ ...x })), covered: alive(u) && isCovered(s, u),
      skillIds: u.skills.map((k) => k.id),
      cooldowns: Object.fromEntries(u.skills.filter((k) => k.cooldown > 0).map((k) => [k.id, Math.max(0, (u.cooldowns[k.id] ?? 0) - s.round)])),
      intent: u.intent,
    };
  });
  const active = findUnit(s, s.activeUid);
  const options: SkillOptionView[] = active && s.phase !== 'ended'
    ? getSkillOptions(s, active.uid).map((o) => ({
        skillId: o.skill.id, usable: o.usable, lockReason: o.lockReason, cooldownRemaining: o.cooldownRemaining, energyShort: o.energyShort,
        targets: o.targets.map((t) => ({ ...t, preview: previewAction(s, { actorUid: active.uid, skillId: o.skill.id, targetSlot: t.anchor }) })),
      }))
    : [];
  return {
    round: s.round, maxRounds: s.rules.maxRounds, wave: s.wave, totalWaves: s.totalWaves, units, order: [...s.order], orderIndex: s.orderIndex,
    activeUid: s.activeUid, upcoming: upcomingTurns(s, 8), energy: { ally: s.sides.ally.energy, enemy: s.sides.enemy.energy },
    energyCap: s.rules.energyCap, policies: { ally: s.sides.ally.policy, enemy: s.sides.enemy.policy },
    fortifyUsed: { ally: s.sides.ally.fortifyUsed, enemy: s.sides.enemy.fortifyUsed }, objective: s.objective, phase: s.phase, result: s.result, options,
  };
}

/** Tạo trận + sự kiện mở trận, KHÔNG chạy lượt địch (gọi `runEnemyTurns` sau). */
export function createBattle(setup: BattleSetup): { state: BattleState; events: BattleEvent[] } {
  const rules: BattleRules = { ...RULES, ...(setup.rules ?? {}) } as BattleRules;
  const total = setup.enemy.waves.length;
  const state: BattleState = {
    rules, objective: setup.objective ?? {}, rngState: setup.seed >>> 0, round: 0, wave: 1, totalWaves: total,
    pendingWaves: setup.enemy.waves.slice(1), units: [], order: [], orderIndex: 0, activeUid: null,
    sides: { ally: { energy: rules.startEnergy, policy: setup.ally.policy, fortifyUsed: false, ai: setup.ally.ai },
      enemy: { energy: rules.startEnergy, policy: setup.enemy.policy, fortifyUsed: false, ai: setup.enemy.ai } },
    phase: 'awaitAction', result: null, summonTemplates: setup.summonTemplates ?? {}, nextUidSeq: 1,
    initialDeployed: { ally: setup.ally.units.length, enemy: setup.enemy.waves.reduce((n, w) => n + w.length, 0) },
    stats: { sides: { ally: emptySide(), enemy: emptySide() }, units: {} },
  };
  const sim = new Sim(state);
  for (const p of [...setup.ally.units].sort((a, b) => a.slot - b.slot)) sim.mkUnit(p, 'ally', p.slot, false);
  const allies = state.units.map(snapshotUnit);
  sim.events.push({ type: 'battleStart', allies, totalWaves: total });
  const snaps = [...setup.enemy.waves[0]].sort((a, b) => a.slot - b.slot).map((p) => snapshotUnit(sim.mkUnit(p, 'enemy', p.slot, false)));
  sim.events.push({ type: 'waveStart', wave: 1, totalWaves: total, units: snaps });
  sim.runTriggers('waveStart');
  sim.processKnockouts();
  sim.startRound();
  sim.advance();
  return { state: sim.s, events: sim.events };
}

export type { PolicyId };

/** Lập lại ý định của một đơn vị có kịch bản (dùng khi dựng kịch bản trình diễn). */
export function replanIntent(s: BattleState, uid: string): void {
  const u = findUnit(s, uid);
  if (u && u.script && alive(u)) new Sim(s).planIntent(u);
}
