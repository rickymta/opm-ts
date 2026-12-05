/** Kịch bản trình diễn `scenario=battle`: trận boss z3s4 đang dở ở vòng 3. */
import type { BattleState, BattleUnit } from '../../contracts/battle';
import type { Profile } from '../../contracts/profile';
import { createBattle, findUnit, replanIntent, turnOrder } from './sim';
import { buildSetup } from './setup';

export const SHOWCASE_BATTLE_ID = 'b_showcase';
export const SHOWCASE_RUN_ID = 'r_showcase';
export const SHOWCASE_SEQ = 4;

export function buildShowcaseState(p: Profile): BattleState {
  const slots = p.formations.campaign;
  const { state: s } = createBattle(buildSetup(p, 'stage', 'z3s4', slots, { policy: 'fortify', enemyPolicy: 'reserve', seedKey: 'showcase-z3s4' }));
  const by = (defId: string): BattleUnit => s.units.find((u) => u.defId === defId) as BattleUnit;
  const at = (side: 'ally' | 'enemy', slot: number): BattleUnit => s.units.find((u) => u.side === side && u.slot === slot) as BattleUnit;
  s.round = 3;
  s.sides.ally.energy = 5; s.sides.ally.fortifyUsed = true; s.sides.ally.policy = 'fortify';
  s.sides.enemy.energy = 3; s.sides.enemy.policy = 'reserve'; s.sides.enemy.fortifyUsed = false;

  const tia = by('tia_noi'); tia.hp = Math.ceil(tia.maxHp * 0.35);
  const tank = by('de_chan'); tank.shield = Math.floor(tank.maxHp * 0.12);
  tank.statuses.push({ id: 'taunt', remaining: 1, value: 0, sourceUid: tank.uid });
  tank.cooldowns['de_chan_skill'] = 5;
  const healer = by('va_mach'); healer.hp = Math.ceil(healer.maxHp * 0.7);
  healer.statuses.push({ id: 'corrode', remaining: 2, value: 12, sourceUid: at('enemy', 3).uid });
  by('canh_vit').statuses.push({ id: 'defUp', remaining: 2, value: 30, sourceUid: by('diem_neo').uid });

  const boss = by('bao_vanh_dai'); boss.hp = Math.ceil(boss.maxHp * 0.82);
  boss.statuses.push({ id: 'mark', remaining: 2, value: 25, sourceUid: tia.uid });
  const emitter = at('enemy', 1); emitter.hp = Math.ceil(emitter.maxHp * 0.7);
  const emitter0 = at('enemy', 0); emitter0.shield = Math.floor(emitter0.maxHp * 0.3);
  at('enemy', 3).statuses.push({ id: 'slow', remaining: 2, value: 30, sourceUid: by('do_song')?.uid ?? tia.uid });

  // ý định: boss quét cột qua cọc phát xung
  boss.scriptIndex = 1; boss.intent = null;
  for (const u of s.units) if (u.side === 'enemy' && u.script) { if (u !== boss) { u.scriptIndex = 0; u.intent = null; } replanIntent(s, u.uid); }

  s.order = turnOrder(s).map((u) => u.uid);
  const vit = by('canh_vit');
  s.orderIndex = Math.max(0, s.order.indexOf(vit.uid));
  s.activeUid = vit.uid;
  void findUnit;
  return s;
}
