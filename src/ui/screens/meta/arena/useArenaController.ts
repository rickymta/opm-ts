/**
 * Logic dùng chung của màn Đấu trường (màn cũ responsive và cảnh sân khấu): băng đang chọn
 * (chốt MỘT lần khi vào màn), đội Đấu trường của người chơi, phím mũi tên trong danh sách,
 * tiến độ chiến dịch khi chưa mở. Chỉ tính toán/state, không vẽ.
 */
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { ArenaBotDef } from '../../../../contracts/content';
import { formatSigned } from '../_shared/format';
import { useContentIndex, useProfileView } from '../_shared/platform';
import { arenaTeamUnits, campaignProgress, initialBotId, stepIndex } from './logic';
import type { ArenaTeamUnit } from './logic';

export interface ArenaController {
  bots: readonly ArenaBotDef[];
  /** Băng đang chọn (mặc định: chưa thắng, điểm gần nhất); không có băng → null. */
  bot: ArenaBotDef | null;
  /** Băng nhận liên kết "Sửa đội" (băng đang chọn, hoặc băng đầu). */
  editTarget: ArenaBotDef | null;
  myTeam: readonly ArenaTeamUnit[];
  empty: boolean;
  maxAllyUnits: number;
  /** Dấu điểm đã định dạng: thắng / thua / hoà. */
  rules: { win: string; loss: string; draw: string };
  setChosenId: (id: string) => void;
  /** Phím ↑/↓ trên `<ul>` danh sách: chuyển focus giữa các `[data-list-item]`. */
  onListKey: (e: KeyboardEvent<HTMLUListElement>) => void;
}

export function useArenaController(): ArenaController {
  const content = useContentIndex();
  const { profile } = useProfileView();
  const arena = profile.arena;
  const bots = content.catalog.arenaBots;
  const balance = content.catalog.balance.arena;
  const myTeam = arenaTeamUnits(profile.formations.arena, profile.roster);

  // Băng chọn sẵn chốt MỘT lần khi vào màn (đặc tả 4.11): chưa thắng, điểm gần điểm của bạn nhất.
  const [chosenId, setChosenId] = useState<string | null>(() => initialBotId(bots, arena, arena.rating));
  const bot = bots.find((b) => b.id === chosenId) ?? bots[0] ?? null;

  const onListKey = (e: KeyboardEvent<HTMLUListElement>): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-list-item]'));
    const from = buttons.findIndex((b) => b === document.activeElement);
    const next = stepIndex(buttons.length, from, e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) return;
    e.preventDefault();
    buttons[next]?.focus();
  };

  return {
    bots,
    bot,
    editTarget: bot ?? bots[0] ?? null,
    myTeam,
    empty: myTeam.length === 0,
    maxAllyUnits: balance.maxAllyUnits,
    rules: { win: formatSigned(balance.winDelta), loss: formatSigned(balance.lossDelta), draw: formatSigned(balance.drawDelta) },
    setChosenId,
    onListKey,
  };
}

export interface ArenaLockedInfo {
  cleared: number;
  total: number;
  /** Màn kế tiếp cần qua (nếu còn). */
  nextStageId: string | null;
}

/** Tiến độ chiến dịch + màn kế tiếp, cho trạng thái Đấu trường chưa mở. */
export function useArenaLocked(): ArenaLockedInfo {
  const content = useContentIndex();
  const { derived, profile } = useProfileView();
  const progress = campaignProgress(
    content.catalog.stages.map((stage) => stage.id),
    profile.stages,
  );
  const next = derived.nextStageId ? content.stages[derived.nextStageId] : undefined;
  return { ...progress, nextStageId: next && derived.nextStageId ? derived.nextStageId : null };
}
