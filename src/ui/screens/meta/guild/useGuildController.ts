/**
 * Controller KHUNG của Bang Hội, dùng chung cho `GuildScene` (cảnh) và `GuildScreen` (màn đáp ứng):
 * chọn chế độ (khoá / đang tải / lỗi / thư mục / sảnh), danh sách tab + chấm đỏ, điều hướng tab,
 * đồng bộ khi view "cũ" sau trận, và các thông báo trực tiếp 6.6 (bị mời rời; được phong / thôi chức / trao quyền).
 * Các tab KHÔNG đọc hook này mà dùng `useGuildHall()` (view đã thu hẹp, hall chắc chắn khác null) và controller riêng của tab.
 */
import { useEffect, useRef, useState } from 'react';
import type { GuildConfig } from '../../../../contracts/content';
import type { GuildHallView, GuildPersonalView, GuildRole, GuildTab, GuildView } from '../../../../contracts/guild';
import { GUILD_TABS } from '../../../../contracts/guild';
import { useConnection, useGuildBadge, useGuildSyncWhenStale, useGuildUnlocked, useGuildView } from '../../../../state/hooks';
import type { ContentIndex } from '../../../../state/types';
import {
  navigate, t, useContentIndex, useGame, useProfileView, useRoute, useStore,
} from '../_shared/platform';
import type { Route } from '../_shared/platform';
import { stageCode } from '../_shared/text';
import { lockReasonText, lockTargetStage, requirementLockReason } from '../_shared/unlock';
import { tabNeedsAttention, tabOfRoute, unlockProgress } from './logic';

export type GuildMode = 'locked' | 'loading' | 'error' | 'directory' | 'hall';

export interface GuildTabInfo {
  id: GuildTab;
  /** Chữ nhãn tab (`guild.tab.<id>`). */
  label: string;
  /** Có chấm đỏ (việc đang chờ). */
  dot: boolean;
}

export interface GuildLockInfo {
  /** Câu lý do ("Cần qua màn …"). */
  reason: string;
  /** `guild.locked.progress` đã nội suy ("{x}/{y} màn"). */
  progressText: string;
  progress: { x: number; y: number };
  /** Nút "Tới màn {mã}"; null khi không còn màn nào để dẫn tới. */
  target: Route | null;
  goLabel: string;
}

export interface GuildFrameController {
  mode: GuildMode;
  /** Tab đang mở (từ URL; mặc định `hall`). Chỉ có nghĩa khi `mode === 'hall'`. */
  tab: GuildTab;
  tabs: GuildTabInfo[];
  view: GuildView | null;
  /** "Điểm Cống Hiến: {n}" khi đã có view; null trước đó. */
  walletText: string | null;
  /** Số CH (để hiện chip). */
  wallet: number | null;
  lock: GuildLockInfo;
  /** Số việc chờ (huy hiệu). */
  badge: number;
  /** Đổi tab = đổi URL `#/guild/<tab>` (không state cục bộ). */
  selectTab(tab: GuildTab): void;
  /** Nút "Thử lại" của trạng thái lỗi tải. */
  retry(): Promise<void>;
  retrying: boolean;
}

/** Thời gian chờ sau lệnh rời/giải tán mà view `hall = null` về muộn (mock đẩy hub sau khi lệnh đã trả). */
const SELF_EXIT_GRACE_MS = 4000;

export function useGuildController(): GuildFrameController {
  const game = useGame();
  const route = useRoute();
  const content = useContentIndex();
  const profileView = useProfileView();
  const view = useGuildView();
  const unlocked = useGuildUnlocked();
  const badge = useGuildBadge();
  const connection = useConnection();
  const pending = useStore(game.commands.pending);
  const [syncFailed, setSyncFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useGuildSyncWhenStale();

  const hall = view?.hall ?? null;
  const routeTab = route.name === 'guild' ? route.tab : undefined;

  let mode: GuildMode;
  if (!unlocked) mode = 'locked';
  else if (view === null) mode = connection.state === 'disconnected' || syncFailed ? 'error' : 'loading';
  else mode = hall ? 'hall' : 'directory';

  // `#/guild/<tab>` khi chưa vào bang → về `#/guild` (thư mục).
  useEffect(() => {
    if (routeTab !== undefined && view !== null && view.hall === null) navigate({ name: 'guild' }, { replace: true });
  }, [routeTab, view]);

  // ── Thông báo trực tiếp 6.6 ──
  const exiting = (pending.leaveGuild ?? 0) > 0 || (pending.disbandGuild ?? 0) > 0;
  const selfExit = useRef(false);
  const selfExitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (exiting) {
      selfExit.current = true;
      if (selfExitTimer.current !== null) clearTimeout(selfExitTimer.current);
      selfExitTimer.current = null;
    } else if (selfExit.current && selfExitTimer.current === null) {
      selfExitTimer.current = setTimeout(() => {
        selfExit.current = false;
        selfExitTimer.current = null;
      }, SELF_EXIT_GRACE_MS);
    }
  }, [exiting]);
  useEffect(() => () => {
    if (selfExitTimer.current !== null) clearTimeout(selfExitTimer.current);
  }, []);

  const prev = useRef<{ guildId: string | null; role: GuildRole | null; name: string } | null>(null);
  const guildId = view?.personal.guildId ?? null;
  const role = view?.personal.role ?? null;
  const hallName = hall?.name ?? null;
  useEffect(() => {
    if (view === null) return;
    const before = prev.current;
    if (before && before.guildId !== null && guildId === null && !selfExit.current) {
      game.toasts.push({ kind: 'info', message: t('guild.toast.removed', { name: before.name }) });
      navigate({ name: 'guild' }, { replace: true });
    } else if (before && before.guildId !== null && before.guildId === guildId && before.role !== role) {
      if (before.role === 'member' && role === 'officer') game.toasts.push({ kind: 'info', message: t('guild.toast.promoted') });
      else if (before.role === 'officer' && role === 'member') game.toasts.push({ kind: 'info', message: t('guild.toast.demoted') });
      else if (before.role !== 'leader' && role === 'leader') game.toasts.push({ kind: 'info', message: t('guild.toast.leader') });
    }
    prev.current = { guildId, role, name: hallName ?? before?.name ?? '' };
  }, [view, guildId, role, hallName, game]);

  // ── khoá ──
  // Server cũ chưa có `catalog.guild`: khoá, không ném lỗi.
  const config = content.catalog.guild as GuildConfig | undefined;
  const unlockStageId = config?.unlockStageId ?? '';
  const reason = requirementLockReason(unlockStageId as never, profileView);
  const targetStageId = lockTargetStage(reason, profileView);
  const targetStage = targetStageId ? content.stages[targetStageId] : undefined;
  const progress = unlockProgress(
    content.catalog.stages.map((stage) => stage.id),
    (id) => profileView.profile.stages[id as keyof typeof profileView.profile.stages]?.clears ?? 0,
    unlockStageId,
  );
  const lock: GuildLockInfo = {
    reason: lockReasonText(reason, content),
    progress,
    progressText: t('guild.locked.progress', progress),
    target: targetStageId ? { name: 'campaign', stageId: targetStageId } : null,
    goLabel: targetStage ? t('guild.locked.go', { code: stageCode(content, targetStage) }) : '',
  };

  const tabs: GuildTabInfo[] = GUILD_TABS.map((id) => ({ id, label: t(`guild.tab.${id}`), dot: tabNeedsAttention(id, view) }));

  return {
    mode,
    tab: tabOfRoute(routeTab),
    tabs,
    view,
    walletText: view && mode !== 'locked' ? t('guild.wallet', { n: view.personal.contribution }) : null,
    wallet: view && mode !== 'locked' ? view.personal.contribution : null,
    lock,
    badge,
    selectTab: (next) => navigate({ name: 'guild', tab: next }),
    retry: async () => {
      setRetrying(true);
      setSyncFailed(false);
      const result = await game.commands.guildSync();
      setRetrying(false);
      if (!result.ok) setSyncFailed(true);
    },
    retrying,
  };
}

// ── Ngữ cảnh cho các tab (hall chắc chắn khác null) ─────────────────────────────────
export interface GuildHallContext {
  view: GuildView;
  hall: GuildHallView;
  personal: GuildPersonalView;
  config: GuildConfig;
  content: ContentIndex;
  /** Vai trò của chính mình trong bang. */
  role: GuildRole;
}

/** Dùng TRONG panel của tab (chỉ được dựng khi đã ở trong bang). Ném lỗi nếu bị dùng ngoài sảnh. */
export function useGuildHall(): GuildHallContext {
  const view = useGuildView();
  const content = useContentIndex();
  if (!view || !view.hall || !view.personal.role) throw new Error('useGuildHall chỉ dùng được khi đã ở trong bang');
  return { view, hall: view.hall, personal: view.personal, config: content.catalog.guild, content, role: view.personal.role };
}
