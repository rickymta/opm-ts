/** Gom sự kiện thành các nhịp phát và tính thời lượng từng nhịp (hàm thuần). */
import type { BattleEvent } from '../contracts/battle';

export type BattleSpeed = 'normal' | 'fast';

/** Thời lượng (ms) tốc độ thường. `intent` chỉ tính khi có ý định mới (xem `stepDuration`). */
export const STEP_DURATIONS: Record<BattleEvent['type'], number> = {
  battleStart: 700,
  waveStart: 900,
  roundStart: 650,
  roundEnd: 150,
  turnStart: 220,
  turnSkipped: 450,
  skillUsed: 620,
  skillFizzled: 600,
  damage: 420,
  heal: 420,
  shield: 420,
  statusApplied: 320,
  statusResisted: 300,
  statusExpired: 0,
  statusCleansed: 320,
  ko: 520,
  summon: 520,
  intent: 520,
  energy: 140,
  policyTriggered: 650,
  battleEnd: 900,
};

export const FAST_FACTOR = 0.4;

/** Khoá gom nhóm; null = sự kiện đứng một mình. */
function groupKey(ev: BattleEvent): string | null {
  switch (ev.type) {
    case 'damage':
      return ev.cause === 'corrode' ? 'damage:corrode' : `damage:${ev.cause}:${ev.sourceUid ?? ''}`;
    case 'heal':
      return ev.cause === 'regen' ? 'heal:regen' : `heal:${ev.cause}:${ev.sourceUid ?? ''}`;
    case 'shield':
      return `shield:${ev.cause}:${ev.sourceUid ?? ''}`;
    case 'statusApplied':
      return `statusApplied:${ev.sourceUid ?? ''}`;
    case 'ko':
      return 'ko';
    default:
      return null;
  }
}

/** Các sự kiện liên tiếp cùng khoá (cùng một đòn) thành một nhóm; còn lại mỗi sự kiện một nhóm. */
export function groupEvents(events: BattleEvent[]): BattleEvent[][] {
  const groups: BattleEvent[][] = [];
  let lastKey: string | null = null;
  for (const ev of events) {
    const key = groupKey(ev);
    if (key !== null && key === lastKey && groups.length > 0) {
      groups[groups.length - 1].push(ev);
    } else {
      groups.push([ev]);
    }
    lastKey = key;
  }
  return groups;
}

function normalDuration(ev: BattleEvent): number {
  if (ev.type === 'intent') return ev.intent !== null ? STEP_DURATIONS.intent : 0;
  return STEP_DURATIONS[ev.type];
}

export function stepDuration(group: BattleEvent[], speed: BattleSpeed): number {
  if (group.length === 0) return 0;
  const normal = normalDuration(group[0]);
  return speed === 'fast' ? Math.round(normal * FAST_FACTOR) : normal;
}
