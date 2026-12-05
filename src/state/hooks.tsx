import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { ProfileView } from '../contracts/api';
import type { GuildView } from '../contracts/guild';
import type {
  AuthState,
  CommandName,
  BattleState,
  ConnectionView,
  ContentIndex,
  Game,
  PrefsState,
  Store,
} from './types';
import { mentorIdFor } from './mentor';
import type { MentorId } from './mentor';
import { guildBadgeCount } from './guildStore';
import type { GuildState } from './guildStore';

const GameContext = createContext<Game | null>(null);

export function GameProvider(props: { game: Game; children: ReactNode }): ReactElement {
  return <GameContext.Provider value={props.game}>{props.children}</GameContext.Provider>;
}

export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame phải nằm trong <GameProvider>');
  return game;
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useAuth(): AuthState {
  return useStore(useGame().auth);
}

export function useContentIndex(): ContentIndex {
  const { index } = useStore(useGame().content);
  if (!index) throw new Error('Nội dung chưa tải xong');
  return index;
}

export function useProfileView(): ProfileView {
  const { view } = useStore(useGame().profile);
  if (!view) throw new Error('Hồ sơ chưa được tải');
  return view;
}

export function usePrefs(): PrefsState {
  return useStore(useGame().prefs);
}

export function useConnection(): ConnectionView {
  return useStore(useGame().connection);
}

export function useBattle(): BattleState {
  return useStore(useGame().battle);
}

export function usePending(name: CommandName): boolean {
  const pending = useStore(useGame().commands.pending);
  return (pending[name] ?? 0) > 0;
}

/** Người hướng dẫn theo phe ĐÃ LƯU; 'mentor_common' khi chưa có hồ sơ (không ném lỗi). */
export function useMentorId(): MentorId {
  const { view } = useStore(useGame().profile);
  return mentorIdFor(view?.profile);
}

/** Giờ server (epoch ms), render lại mỗi `tickMs` (mặc định 1000) và khi offset đổi. */
export function useServerNow(tickMs = 1000): number {
  const { clock } = useGame();
  useStore(clock); // offset đổi → render lại
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return clock.now();
}

// ── Bang Hội (docs/DAC-TA-BANG-HOI.md 5.3, 5.6) ─────────────────────────────────────
/** Toàn bộ trạng thái bang (view, thư mục, chi tiết, nhật ký cũ). */
export function useGuild(): GuildState {
  return useStore(useGame().guild);
}

/** View bang đã gộp theo revision; null cho tới `guildUpdated` đầu tiên. */
export function useGuildView(): GuildView | null {
  return useGuild().view;
}

/** Số việc chờ ở bang (huy hiệu sảnh); 0 khi chưa có view hoặc chưa mở khoá. */
export function useGuildBadge(): number {
  return guildBadgeCount(useGuildView());
}

/**
 * Bang đã mở cho người chơi chưa. Có view → `personal.unlocked` (thành viên luôn mở); chưa có →
 * tạm tính theo hồ sơ: màn `guild.unlockStageId` đã qua.
 */
export function useGuildUnlocked(): boolean {
  const view = useGuildView();
  const { index } = useStore(useGame().content);
  const { view: profile } = useStore(useGame().profile);
  if (view) return view.personal.unlocked;
  const stageId = index?.catalog.guild?.unlockStageId;
  if (!stageId || !profile) return false;
  return (profile.profile.stages[stageId]?.clears ?? 0) > 0;
}

/** Đồng bộ bang vì view "cũ": MỘT chuyến bay mỗi `Game` (nhiều component cùng mount chỉ gửi một lần), và sau khi lỗi (kể cả 429) chờ ≥ 30 s mới thử lại. */
const STALE_SYNC_COOLDOWN_MS = 30_000;
const staleSyncs = new WeakMap<Game, { flying: boolean; failedAt: number }>();
export function syncGuildIfStale(game: Game, now: () => number = Date.now): void {
  const { view, stale } = game.guild.get();
  if (view === null || !stale) return;
  const entry = staleSyncs.get(game) ?? { flying: false, failedAt: Number.NEGATIVE_INFINITY };
  staleSyncs.set(game, entry);
  if (entry.flying || now() - entry.failedAt < STALE_SYNC_COOLDOWN_MS) return;
  entry.flying = true;
  void game.commands.guildSync().then((result) => {
    entry.flying = false;
    if (!result.ok) entry.failedAt = now();
  });
}

/** Vào sảnh/cảnh Bang Hội khi view đang "cũ" (sau trận) → `guildSync` một lần (single-flight, không lặp khi lỗi/429). */
export function useGuildSyncWhenStale(): void {
  const game = useGame();
  const { view, stale } = useGuild();
  const ready = view !== null;
  useEffect(() => {
    if (ready && stale) syncGuildIfStale(game);
  }, [game, ready, stale]);
}
