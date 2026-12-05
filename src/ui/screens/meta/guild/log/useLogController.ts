/**
 * Controller của tab NHẬT KÝ — MỘT controller cho `LogScene` và `LogScreen` (docs/DAC-TA-BANG-HOI.md 6.4, 6.6).
 * Danh sách = `hall.log` (30 dòng mới, cập nhật trực tiếp qua push) rồi `olderLog.entries` (trang "Xem cũ hơn"), gom theo NGÀY GAME
 * (ranh giới 05:00 theo `nextDailyResetAt` của server), mỗi dòng: câu `logLine` (tên chèn bằng tham số i18n, chuỗi thuần),
 * giờ tuyệt đối (giờ Việt Nam) + tương đối (đồng hồ server qua `useServerNow`).
 */
import { useGuild, useServerNow } from '../../../../../state/hooks';
import { logHasMore } from '../../../../../state/guildStore';
import type { GuildLogEntry, GuildLogKind } from '../../../../../contracts/guild';
import { t, useGame } from '../../_shared/platform';
import { activityText, logLine } from '../logic';
import { useGuildHall } from '../useGuildController';
import { formatClock, formatStamp, groupLogByDay } from './logic';

export interface LogLineModel {
  id: number;
  kind: GuildLogKind;
  text: string;
  /** "HH:mm" */
  clock: string;
  /** "HH:mm dd/MM" */
  stamp: string;
  /** "Vừa xong" / "{n} phút trước" … */
  relative: string;
}

export interface LogGroupModel {
  key: string;
  /** "Hôm nay" / "Hôm qua" / "dd/MM". */
  label: string;
  /** "dd/MM" (luôn có). */
  date: string;
  lines: LogLineModel[];
}

export function useLogController() {
  const game = useGame();
  const ctx = useGuildHall();
  const state = useGuild();
  const now = useServerNow(30_000);
  const { hall, config, view } = ctx;
  const known = new Set(hall.log.map((e) => e.id));
  const entries: GuildLogEntry[] = [...hall.log, ...state.olderLog.entries.filter((e) => !known.has(e.id))];
  const bossName = (bossId: string): string => {
    const def = config.bosses.find((b) => b.id === bossId);
    return def ? t(def.nameKey) : bossId;
  };
  const groups: LogGroupModel[] = groupLogByDay(entries, view.gameDay, view.nextDailyResetAt).map((g) => ({
    key: `d${g.back}`,
    label: g.back === 0 ? t('guild.today.title') : g.back === 1 ? t('guild.log.day.yesterday') : g.date,
    date: g.date,
    lines: g.entries.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      text: logLine(entry, bossName),
      clock: formatClock(entry.at),
      stamp: formatStamp(entry.at),
      relative: activityText(entry.at, now),
    })),
  }));
  return {
    ...ctx,
    now,
    count: entries.length,
    groups,
    empty: entries.length === 0,
    hasMore: logHasMore(state),
    loading: state.olderLog.status === 'loading',
    failed: state.olderLog.status === 'error',
    failedText: t('guild.log.moreFailed'),
    loadMore: () => void game.guild.loadOlderLog(),
  };
}

export type LogController = ReturnType<typeof useLogController>;
