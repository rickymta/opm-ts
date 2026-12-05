/** Trạng thái phản ứng của thẻ đơn vị theo nhịp hoạt ảnh đang phát (thuần). */
import type { PlaybackStep } from '../../../state/types';

export type UnitReaction = 'acting' | 'hit' | 'healed' | 'shielded' | 'status' | 'ko' | 'skipped';

export function reactionFor(step: PlaybackStep | null, uid: string): UnitReaction | null {
  if (!step) return null;
  const rank: Record<UnitReaction, number> = { ko: 6, hit: 5, acting: 4, healed: 3, shielded: 3, status: 2, skipped: 1 };
  const best: { r: UnitReaction | null } = { r: null };
  const assign = (r: UnitReaction): void => {
    if (best.r === null || rank[r] > rank[best.r]) best.r = r;
  };
  for (const ev of step.events) {
    switch (ev.type) {
      case 'skillUsed': if (ev.uid === uid) assign('acting'); break;
      case 'damage': if (ev.targetUid === uid) assign('hit'); break;
      case 'heal': if (ev.targetUid === uid) assign('healed'); break;
      case 'shield': if (ev.targetUid === uid) assign('shielded'); break;
      case 'statusApplied':
      case 'statusResisted':
      case 'statusExpired':
      case 'statusCleansed': if (ev.targetUid === uid) assign('status'); break;
      case 'ko': if (ev.uid === uid) assign('ko'); break;
      case 'turnSkipped': if (ev.uid === uid) assign('skipped'); break;
      default: break;
    }
  }
  return best.r;
}
