/**
 * Controller của tab NHIỆM VỤ — một controller cho `QuestsScenePanel` và `QuestsScreenPanel`.
 * 5 nhiệm vụ theo thứ tự content (tên/mô tả/tiến độ/thưởng), trạng thái `progress | claimable | claimed`, nhận thưởng
 * (lệnh `claimGuildQuest`, toast `guild.quests.ok`), nhiệm vụ chờ nhận ĐẦU TIÊN (`firstClaimableId`, mang nút chính),
 * đếm ngược làm mới (`useServerNow` + `msUntil(view.nextDailyResetAt)`), liên kết "đi làm" và tổng hợp trong ngày.
 */
import { useState } from 'react';
import type { GuildConfig } from '../../../../../contracts/content';
import { useServerNow } from '../../../../../state/hooks';
import { t, useGame } from '../../_shared/platform';
import type { Route } from '../../_shared/platform';
import { useGuildAction } from '../useGuildAction';
import { useGuildHall } from '../useGuildController';
import { formatDuration, msUntil } from '../logic';
import { questGoTarget, questTotals } from './logic';

export type QuestState = 'progress' | 'claimable' | 'claimed';

export interface QuestRow {
  def: GuildConfig['quests'][number];
  progress: number;
  target: number;
  state: QuestState;
  /** Chữ đã nội suy: tên và mô tả. */
  name: string;
  desc: string;
  /** Liên kết "đi làm" (null khi đã nhận hoặc đã đạt: không cần đi làm nữa). */
  go: { to: Route; label: string } | null;
}

export function useQuestsController() {
  const game = useGame();
  const ctx = useGuildHall();
  const { personal, config, view } = ctx;
  const action = useGuildAction();
  const now = useServerNow(30_000);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const rows: QuestRow[] = config.quests.map((def) => {
    const p = personal.quests.find((q) => q.questId === def.id);
    const progress = p?.progress ?? 0;
    const target = p?.target ?? def.target;
    const state: QuestState = p?.claimed ? 'claimed' : progress >= target ? 'claimable' : 'progress';
    return {
      def,
      progress,
      target,
      state,
      name: t(def.nameKey),
      desc: t(def.descKey, { target }),
      go: state === 'progress' ? { to: questGoTarget(def.counter), label: t(`guild.quests.go.${def.id}`) } : null,
    };
  });
  const totals = questTotals(rows);
  const resetMs = msUntil(view.nextDailyResetAt, now);
  return {
    ...ctx,
    rows,
    totals,
    firstClaimableId: rows.find((r) => r.state === 'claimable')?.def.id ?? null,
    claimingId,
    /** Đang gửi một lệnh nhận: khoá mọi nút Nhận khác để không gửi chồng. */
    busy: claimingId !== null,
    resetMs,
    resetText: formatDuration(resetMs),
    error: action.error,
    claim: (questId: string, ch: number) => {
      if (claimingId !== null) return Promise.resolve();
      setClaimingId(questId);
      return action
        .run(() => game.commands.claimGuildQuest(questId), () => {
          game.toasts.push({ kind: 'success', message: t('guild.quests.ok', { ch }) });
        })
        .then(() => undefined)
        .finally(() => setClaimingId(null));
    },
  };
}

export type QuestsController = ReturnType<typeof useQuestsController>;
