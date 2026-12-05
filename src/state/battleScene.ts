/**
 * Dựng và cập nhật `BattleScene` (thứ đang VẼ trên sân) từ `BattleView` / `BattleEvent`.
 * Hàm thuần, bất biến. Mỗi sự kiện mang giá trị SAU thay đổi nên không tính luật ở đây.
 */
import type { BattleView, UnitView } from '../contracts/api';
import type { BattleEvent, StatusId, UnitSnapshot } from '../contracts/battle';
import type { BattleScene, SceneUnit } from './types';

function unitFromView(u: UnitView): SceneUnit {
  return {
    uid: u.uid,
    defId: u.defId,
    nameKey: u.nameKey,
    side: u.side,
    slot: u.slot,
    role: u.role,
    level: u.level,
    isBoss: u.isBoss,
    inert: u.inert,
    summoned: u.summoned,
    tags: [...u.tags],
    alive: u.alive,
    maxHp: u.maxHp,
    hp: u.hp,
    shield: u.shield,
    statuses: u.statuses.map((s) => ({ ...s })),
    covered: u.covered,
    intent: u.intent,
  };
}

/** Dựng thẳng cảnh từ view (snap / commit). */
export function sceneFromView(view: BattleView): BattleScene {
  return {
    round: view.round,
    maxRounds: view.maxRounds,
    wave: view.wave,
    totalWaves: view.totalWaves,
    units: view.units.map(unitFromView),
    activeUid: view.activeUid,
    energy: { ...view.energy },
    energyCap: view.energyCap,
    policies: { ...view.policies },
    fortifyUsed: { ...view.fortifyUsed },
    objective: { ...view.objective },
    result: view.result,
  };
}

/** Đơn vị dựng từ snapshot; covered/summoned/statuses/intent lấy từ đơn vị cùng uid trong view đích. */
function unitFromSnapshot(s: UnitSnapshot, target: BattleView, forceSummoned = false): SceneUnit {
  const ref = target.units.find((u) => u.uid === s.uid);
  return {
    uid: s.uid,
    defId: s.defId,
    nameKey: s.nameKey,
    side: s.side,
    slot: s.slot,
    role: s.role,
    level: s.level,
    isBoss: s.isBoss,
    inert: s.inert,
    summoned: forceSummoned || (ref?.summoned ?? false),
    tags: [...s.tags],
    alive: true,
    maxHp: s.maxHp,
    hp: s.hp,
    shield: s.shield,
    statuses: ref ? ref.statuses.map((x) => ({ ...x })) : [],
    covered: ref?.covered ?? false,
    intent: ref?.intent ?? null,
  };
}

function mapUnit(scene: BattleScene, uid: string, fn: (u: SceneUnit) => SceneUnit): BattleScene {
  let changed = false;
  const units = scene.units.map((u) => {
    if (u.uid !== uid) return u;
    changed = true;
    return fn(u);
  });
  return changed ? { ...scene, units } : scene;
}

/** Áp MỘT sự kiện lên cảnh. `scene = null` chỉ hợp lệ trước `battleStart` (nếu không: dựng từ `target`). */
export function applyEvent(scene: BattleScene | null, event: BattleEvent, target: BattleView): BattleScene {
  if (event.type === 'battleStart') {
    return {
      round: target.round,
      maxRounds: target.maxRounds,
      wave: 1,
      totalWaves: event.totalWaves,
      units: event.allies.map((s) => unitFromSnapshot(s, target)),
      activeUid: null,
      energy: { ...target.energy },
      energyCap: target.energyCap,
      policies: { ...target.policies },
      fortifyUsed: { ally: false, enemy: false },
      objective: { ...target.objective },
      result: null,
    };
  }
  const s = scene ?? sceneFromView(target);
  switch (event.type) {
    case 'waveStart':
      return {
        ...s,
        wave: event.wave,
        totalWaves: event.totalWaves,
        units: [
          ...s.units.filter((u) => u.side !== 'enemy'),
          ...event.units.map((x) => unitFromSnapshot(x, target)),
        ],
      };
    case 'roundStart':
      return { ...s, round: event.round };
    case 'turnStart':
      return { ...s, activeUid: event.uid };
    case 'energy':
      return { ...s, energy: { ...s.energy, [event.side]: event.value } };
    case 'policyTriggered':
      return event.policy === 'fortify' ? { ...s, fortifyUsed: { ...s.fortifyUsed, [event.side]: true } } : s;
    case 'damage':
      return mapUnit(s, event.targetUid, (u) => ({ ...u, hp: event.hpAfter, shield: event.shieldAfter }));
    case 'heal':
      return mapUnit(s, event.targetUid, (u) => ({ ...u, hp: event.hpAfter }));
    case 'shield':
      return mapUnit(s, event.targetUid, (u) => ({ ...u, shield: event.shieldAfter }));
    case 'statusApplied':
      return mapUnit(s, event.targetUid, (u) => {
        const inst = { id: event.status, remaining: event.remaining, value: event.value, sourceUid: event.sourceUid };
        const exists = u.statuses.some((x) => x.id === event.status);
        return {
          ...u,
          statuses: exists ? u.statuses.map((x) => (x.id === event.status ? inst : x)) : [...u.statuses, inst],
        };
      });
    case 'statusExpired':
      return mapUnit(s, event.targetUid, (u) => ({ ...u, statuses: u.statuses.filter((x) => x.id !== event.status) }));
    case 'statusCleansed': {
      const gone = new Set<StatusId>(event.statuses);
      return mapUnit(s, event.targetUid, (u) => ({ ...u, statuses: u.statuses.filter((x) => !gone.has(x.id)) }));
    }
    case 'ko':
      return mapUnit(s, event.uid, (u) => ({ ...u, alive: false, statuses: [], shield: 0, intent: null }));
    case 'summon':
      return {
        ...s,
        units: [...s.units.filter((u) => u.uid !== event.unit.uid), unitFromSnapshot(event.unit, target, true)],
      };
    case 'intent':
      return mapUnit(s, event.uid, (u) => ({ ...u, intent: event.intent }));
    case 'battleEnd':
      return { ...s, result: event.result, activeUid: null };
    default:
      // skillUsed, skillFizzled, turnSkipped, statusResisted, roundEnd: không đổi cảnh
      return s;
  }
}
