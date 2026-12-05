import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../../../contracts/battle';
import type { PlaybackStep } from '../../../state/types';
import { reactionFor } from './reactions';

const step = (events: BattleEvent[]): PlaybackStep => ({ id: 1, kind: events[0].type, events, duration: 300 });

describe('reactionFor', () => {
  it('không có nhịp → null', () => {
    expect(reactionFor(null, 'a1')).toBeNull();
  });
  it('người dùng kỹ năng = acting; đích sát thương = hit; ko ưu tiên cao nhất', () => {
    expect(reactionFor(step([{ type: 'skillUsed', uid: 'a1', skillId: 's', kind: 'basic', targetSide: 'enemy', targetSlot: 0, shape: 'single', slots: [0], vfx: null }]), 'a1')).toBe('acting');
    const dmg = step([
      { type: 'damage', sourceUid: 'a1', targetUid: 'e1', amount: 5, shieldAbsorbed: 0, hpLost: 5, hpAfter: 0, shieldAfter: 0, cause: 'skill', marked: false },
      { type: 'ko', uid: 'e1', byUid: 'a1' },
    ]);
    expect(reactionFor(dmg, 'e1')).toBe('ko');
    expect(reactionFor(dmg, 'a1')).toBeNull();
  });
  it('hồi / khiên / trạng thái / bỏ lượt', () => {
    expect(reactionFor(step([{ type: 'heal', sourceUid: null, targetUid: 'a2', amount: 1, hpAfter: 1, cause: 'skill' }]), 'a2')).toBe('healed');
    expect(reactionFor(step([{ type: 'shield', sourceUid: null, targetUid: 'a2', amount: 1, shieldAfter: 1, cause: 'skill' }]), 'a2')).toBe('shielded');
    expect(reactionFor(step([{ type: 'statusApplied', sourceUid: null, targetUid: 'a2', status: 'mark', remaining: 2, value: 1 }]), 'a2')).toBe('status');
    expect(reactionFor(step([{ type: 'turnSkipped', uid: 'e1', reason: 'stun' }]), 'e1')).toBe('skipped');
  });
});
