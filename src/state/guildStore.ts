/**
 * Store Bang Hội (docs/DAC-TA-BANG-HOI.md 5.3): `view` (đã gộp theo revision), thư mục, chi tiết bang,
 * nhật ký cũ. Lệnh bang đi qua `game.commands`; store này chỉ NHẬN `guildUpdated` và GỌI các truy vấn Q1–Q3.
 */
import type { GuildDirectoryEntry, GuildLogEntry, GuildPublicView, GuildView } from '../contracts/guild';
import { isApiFailure } from '../api/transport';
import type { ClientErrorCode, GameTransport } from '../api/transport';
import { createStore } from './createStore';
import type { Store } from './types';

export type GuildLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface GuildState {
  /** null cho tới `guildUpdated` đầu tiên (đến cùng `session/sync`). */
  view: GuildView | null;
  /** true sau `battleEnded`: controller gọi `guildSync` khi vào sảnh/cảnh Bang Hội. */
  stale: boolean;
  directory: {
    q: string;
    onlyOpen: boolean;
    status: GuildLoadStatus;
    items: GuildDirectoryEntry[];
    page: number;
    hasMore: boolean;
    error: ClientErrorCode | null;
  };
  detail: { id: string | null; status: GuildLoadStatus; data: GuildPublicView | null; error: ClientErrorCode | null };
  olderLog: { status: GuildLoadStatus; entries: GuildLogEntry[]; hasMore: boolean };
}

export interface GuildStore extends Store<GuildState> {
  /** Gộp một `guildUpdated` theo `mergeGuildView`. */
  adopt(view: GuildView): void;
  /** Sau `battleEnded`: view có thể cũ (bộ đếm trận không đẩy hub). */
  markStale(): void;
  /** Trang 1, thay danh sách. */
  search(q: string, onlyOpen: boolean): Promise<void>;
  /** Trang kế, nối thêm (không làm gì khi hết trang hoặc đang tải). */
  loadMore(): Promise<void>;
  /** `null` = bỏ chọn. */
  openDetail(id: string | null): Promise<void>;
  /** `beforeId` = id nhỏ nhất đang có (trong `hall.log` rồi tới `olderLog`). */
  loadOlderLog(): Promise<void>;
  /** Đăng xuất. */
  reset(): void;
}

const EMPTY_DIRECTORY: GuildState['directory'] = {
  q: '',
  onlyOpen: false,
  status: 'idle',
  items: [],
  page: 0,
  hasMore: false,
  error: null,
};
const EMPTY_DETAIL: GuildState['detail'] = { id: null, status: 'idle', data: null, error: null };
const EMPTY_OLDER_LOG: GuildState['olderLog'] = { status: 'idle', entries: [], hasMore: false };

export function initialGuildState(): GuildState {
  return { view: null, stale: false, directory: EMPTY_DIRECTORY, detail: EMPTY_DETAIL, olderLog: EMPTY_OLDER_LOG };
}

function laterNow(a: GuildView, b: GuildView): GuildView {
  const ta = Date.parse(a.serverNow);
  const tb = Date.parse(b.serverNow);
  // Không parse được hoặc bằng nhau → bản đến sau.
  return Number.isFinite(ta) && Number.isFinite(tb) && ta > tb ? a : b;
}

/**
 * Luật gộp 5.3 (thuần). `incoming` là bản đến SAU.
 *  1. cur == null → incoming.
 *  2. personal: revision lớn hơn thắng; bằng nhau → incoming.
 *  3. hall: trong {cur.hall, incoming.hall} chỉ xét bản có id === personal.guildId; revision lớn nhất, bằng nhau → incoming; không có → null.
 *  4. serverNow/gameDay/next*ResetAt: lấy từ bản có serverNow muộn hơn.
 */
export function mergeGuildView(cur: GuildView | null, incoming: GuildView): GuildView {
  if (cur === null) return incoming;
  const personal = incoming.personal.revision >= cur.personal.revision ? incoming.personal : cur.personal;
  const guildId = personal.guildId;
  let hall: GuildView['hall'] = null;
  if (guildId !== null) {
    for (const candidate of [cur.hall, incoming.hall]) {
      if (!candidate || candidate.id !== guildId) continue;
      if (hall === null || candidate.revision >= hall.revision) hall = candidate;
    }
  }
  const clock = laterNow(cur, incoming);
  return {
    serverNow: clock.serverNow,
    gameDay: clock.gameDay,
    nextDailyResetAt: clock.nextDailyResetAt,
    nextWeeklyResetAt: clock.nextWeeklyResetAt,
    personal,
    hall,
  };
}

// ── Chọn lọc dùng chung (thuần) ─────────────────────────────────────────────────────
/** Số nhiệm vụ đủ tiến độ mà chưa nhận. */
export function claimableQuestCount(view: GuildView | null): number {
  if (!view) return 0;
  return view.personal.quests.filter((q) => q.progress >= q.target && !q.claimed).length;
}

/** Số lượt đánh boss còn lại hôm nay (0 khi không ở bang). */
export function raidsLeft(view: GuildView | null): number {
  if (!view || !view.hall) return 0;
  const { raidsUsed, raidsMax } = view.personal.today;
  return Math.max(0, raidsMax - raidsUsed);
}

/**
 * Số việc chờ ở bang (huy hiệu sảnh, 5.6): thưởng chờ nhận + (khi đã ở bang) nhiệm vụ chờ nhận + 1 nếu còn lượt boss.
 * `0` khi chưa có view hoặc chưa mở khoá.
 */
export function guildBadgeCount(view: GuildView | null): number {
  if (!view || !view.personal.unlocked) return 0;
  let n = view.personal.claimables.length;
  if (view.hall) {
    n += claimableQuestCount(view);
    if (view.personal.today.raidsUsed < view.personal.today.raidsMax) n += 1;
  }
  return n;
}

/**
 * Gửi LẠI lệnh `safe` nhận mã "đã xong" nhưng view bang đã phản ánh đúng trạng thái đích ⇒ coi là thành công (5.2):
 * lần gửi đầu đã commit còn phản hồi bị mất. Chỉ áp cho `createGuild` (giờ là Thuyền trưởng một bang) và `donateGuild` (đã góp hôm nay).
 */
export function resendCandidate(command: string, code: ClientErrorCode): boolean {
  return (command === 'createGuild' && code === 'guildAlreadyMember') || (command === 'donateGuild' && code === 'guildDonationLimit');
}

export function resendAlreadyDone(command: string, code: ClientErrorCode, view: GuildView | null): boolean {
  if (!view) return false;
  if (command === 'createGuild' && code === 'guildAlreadyMember') return view.hall !== null && view.personal.role === 'leader';
  if (command === 'donateGuild' && code === 'guildDonationLimit') return view.personal.today.donationTier !== null;
  return false;
}

/** Id nhật ký nhỏ nhất đang có (cursor `beforeId`); null khi chưa có dòng nào. */
export function oldestLogId(state: Pick<GuildState, 'view' | 'olderLog'>): number | null {
  const ids = [...(state.view?.hall?.log ?? []), ...state.olderLog.entries].map((entry) => entry.id);
  return ids.length ? Math.min(...ids) : null;
}

/** Còn nhật ký cũ hơn để tải không: trước lần tải đầu theo `hall.logHasMore`, sau đó theo trang vừa về. */
export function logHasMore(state: Pick<GuildState, 'view' | 'olderLog'>): boolean {
  const { olderLog } = state;
  if (olderLog.entries.length === 0 && olderLog.status !== 'ready') return state.view?.hall?.logHasMore ?? false;
  return olderLog.hasMore;
}

function errorCodeOf(error: unknown): ClientErrorCode {
  return isApiFailure(error) ? error.code : 'internal';
}

export function createGuildStore(deps: { transport: GameTransport }): GuildStore {
  const { transport } = deps;
  const store = createStore<GuildState>(initialGuildState());
  // Mỗi truy vấn mang một "thế hệ" để bỏ kết quả về trễ (gõ tìm liên tiếp, đổi bang đang xem).
  let searchGen = 0;
  let detailGen = 0;
  let logGen = 0;

  async function fetchPage(page: number, append: boolean, gen: number): Promise<void> {
    const { q, onlyOpen } = store.get().directory;
    try {
      const result = await transport.searchGuilds(q, page, onlyOpen);
      if (gen !== searchGen) return;
      store.set((s) => ({
        ...s,
        directory: {
          ...s.directory,
          status: 'ready',
          items: append ? [...s.directory.items, ...result.items] : result.items,
          page: result.page,
          hasMore: result.hasMore,
          error: null,
        },
      }));
    } catch (error) {
      if (gen !== searchGen) return;
      store.set((s) => ({ ...s, directory: { ...s.directory, status: 'error', error: errorCodeOf(error) } }));
    }
  }

  return {
    get: store.get,
    subscribe: store.subscribe,

    adopt(incoming) {
      store.set((s) => {
        const merged = mergeGuildView(s.view, incoming);
        const sameGuild = (s.view?.hall?.id ?? null) === (merged.hall?.id ?? null);
        return { ...s, view: merged, stale: false, olderLog: sameGuild ? s.olderLog : EMPTY_OLDER_LOG };
      });
    },

    markStale() {
      if (!store.get().stale) store.set((s) => ({ ...s, stale: true }));
    },

    async search(q, onlyOpen) {
      searchGen += 1;
      const gen = searchGen;
      store.set((s) => ({
        ...s,
        directory: { ...s.directory, q, onlyOpen, status: 'loading', page: 0, hasMore: false, error: null },
      }));
      await fetchPage(1, false, gen);
    },

    async loadMore() {
      const { status, hasMore, page } = store.get().directory;
      if (status === 'loading' || !hasMore) return;
      searchGen += 1;
      const gen = searchGen;
      store.set((s) => ({ ...s, directory: { ...s.directory, status: 'loading', error: null } }));
      await fetchPage(page + 1, true, gen);
    },

    async openDetail(id) {
      detailGen += 1;
      const gen = detailGen;
      if (id === null) {
        store.set((s) => ({ ...s, detail: EMPTY_DETAIL }));
        return;
      }
      store.set((s) => ({
        ...s,
        detail: { id, status: 'loading', data: s.detail.id === id ? s.detail.data : null, error: null },
      }));
      try {
        const data = await transport.getGuild(id);
        if (gen !== detailGen) return;
        store.set((s) => ({ ...s, detail: { id, status: 'ready', data, error: null } }));
      } catch (error) {
        if (gen !== detailGen) return;
        store.set((s) => ({ ...s, detail: { id, status: 'error', data: null, error: errorCodeOf(error) } }));
      }
    },

    async loadOlderLog() {
      const state = store.get();
      if (state.olderLog.status === 'loading') return;
      const beforeId = oldestLogId(state);
      if (beforeId === null) return;
      logGen += 1;
      const gen = logGen;
      store.set((s) => ({ ...s, olderLog: { ...s.olderLog, status: 'loading' } }));
      try {
        const page = await transport.getGuildLog(beforeId);
        if (gen !== logGen) return;
        store.set((s) => {
          const known = new Set(s.olderLog.entries.map((entry) => entry.id));
          const fresh = page.entries.filter((entry) => !known.has(entry.id));
          return { ...s, olderLog: { status: 'ready', entries: [...s.olderLog.entries, ...fresh], hasMore: page.hasMore } };
        });
      } catch {
        if (gen !== logGen) return;
        store.set((s) => ({ ...s, olderLog: { ...s.olderLog, status: 'error' } }));
      }
    },

    reset() {
      searchGen += 1;
      detailGen += 1;
      logGen += 1;
      store.set(initialGuildState());
    },
  };
}
