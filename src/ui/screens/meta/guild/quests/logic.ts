/**
 * Hàm THUẦN của tab NHIỆM VỤ (docs/DAC-TA-BANG-HOI.md 2.8, 6.4): đích "đi làm", tổng hợp tiến độ trong ngày.
 */
import type { GuildQuestCounter } from '../../../../../contracts/guild';
import type { Route } from '../../_shared/platform';

/** Đích liên kết "đi làm" của nhiệm vụ theo bộ đếm: chiến dịch / đấu trường / thử thách / góp quỹ (sảnh) / boss bang. */
export function questGoTarget(counter: GuildQuestCounter): Route {
  switch (counter) {
    case 'stageWins': return { name: 'campaign' };
    case 'arenaWins': return { name: 'arena' };
    case 'challengeClears': return { name: 'contracts' };
    case 'donations': return { name: 'guild', tab: 'hall' };
    case 'raids': return { name: 'guild', tab: 'boss' };
  }
}

export interface QuestTotalsInput {
  state: 'progress' | 'claimable' | 'claimed';
  def: { contribution: number; guildXp: number };
}

export interface QuestTotals {
  total: number;
  claimed: number;
  claimable: number;
  /** CH / XP bang đang chờ nhận (các nhiệm vụ đã đạt nhưng chưa nhận). */
  pendingCh: number;
  pendingXp: number;
  /** Cả bộ đã nhận hết (và có ít nhất một nhiệm vụ). */
  allDone: boolean;
}

export function questTotals(rows: readonly QuestTotalsInput[]): QuestTotals {
  let claimed = 0;
  let claimable = 0;
  let pendingCh = 0;
  let pendingXp = 0;
  for (const row of rows) {
    if (row.state === 'claimed') claimed += 1;
    else if (row.state === 'claimable') {
      claimable += 1;
      pendingCh += row.def.contribution;
      pendingXp += row.def.guildXp;
    }
  }
  return { total: rows.length, claimed, claimable, pendingCh, pendingXp, allDone: rows.length > 0 && claimed === rows.length };
}

/** Phần đầy của thanh tiến độ (0–1), kẹp. */
export function questFill(progress: number, target: number): number {
  if (!(target > 0)) return 0;
  return Math.max(0, Math.min(1, progress / target));
}
