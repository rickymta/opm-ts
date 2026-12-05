/**
 * Store trận đấu: phát lại `BattleEvent` theo hàng đợi, khoá nhập, Auto, đồng bộ lại.
 * TS thuần; server là nguồn sự thật — store chỉ phát hoạt ảnh rồi chốt `BattleView`.
 */
import { ApiFailure, RETRYABLE_CODES, isApiFailure } from '../api/transport';
import type { ClientErrorCode, GameTransport } from '../api/transport';
import type { BattleActionRequest, BattleEnded, BattleUpdate, BattleView, ProfileView } from '../contracts/api';
import type { BattleEvent, Slot } from '../contracts/battle';
import { t } from '../i18n';
import { applyEvent, sceneFromView } from './battleScene';
import { groupEvents, stepDuration } from './playback';
import type {
  BattleScene,
  BattleState,
  BattleStore,
  CommandResult,
  LogEntry,
  LogEvent,
  PrefsStore,
  ToastStore,
  UnitDirectoryEntry,
} from './types';

export interface Scheduler {
  wait(ms: number): Promise<void>;
}

export interface BattleStoreDeps {
  transport: GameTransport;
  prefs: PrefsStore;
  toasts: ToastStore;
  scheduler?: Scheduler;
}

export interface BattleStoreController extends BattleStore {
  reset(): void;
  dispose(): void;
}

const LOG_CAP = 400;
const WATCHDOG_MS = 4000;
const WATCHDOG_SYNC_MS = 1500;

const defaultScheduler: Scheduler = {
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

function isLocked(s: Pick<BattleState, 'playing' | 'inFlight' | 'view' | 'report'>): boolean {
  // `report !== null`: sau forfeit không có `battleUpdated` cuối, `view.phase` vẫn là awaitAction.
  return s.report !== null || s.playing || s.inFlight || !s.view || s.view.phase !== 'awaitAction' || !s.view.activeUid;
}

function derive(s: BattleState): BattleState {
  return { ...s, locked: isLocked(s), finished: s.report !== null && !s.playing };
}

function emptyState(): BattleState {
  return derive({
    battleId: null,
    mode: null,
    contentId: null,
    runId: null,
    seq: 0,
    view: null,
    scene: null,
    step: null,
    playing: false,
    inFlight: false,
    locked: true,
    directory: {},
    log: [],
    rejection: null,
    report: null,
    finished: false,
  });
}

function toFailure(error: unknown): ApiFailure {
  return isApiFailure(error) ? error : new ApiFailure(0, 'network');
}

/** Gom đơn vị từ view / snapshot vào danh bạ (chỉ tạo object mới khi có thay đổi). */
function mergeDirectory(
  dir: Record<string, UnitDirectoryEntry>,
  units: ReadonlyArray<{ uid: string; defId: string; nameKey: string; side: UnitDirectoryEntry['side'] }>,
): Record<string, UnitDirectoryEntry> {
  let next = dir;
  for (const u of units) {
    const cur = next[u.uid];
    if (cur && cur.defId === u.defId && cur.nameKey === u.nameKey && cur.side === u.side) continue;
    if (next === dir) next = { ...dir };
    next[u.uid] = { defId: u.defId, nameKey: u.nameKey, side: u.side };
  }
  return next;
}

function snapshotsOf(ev: BattleEvent) {
  if (ev.type === 'battleStart') return ev.allies;
  if (ev.type === 'waveStart') return ev.units;
  if (ev.type === 'summon') return [ev.unit];
  return [];
}

type ActionKind = { auto: false; skillId: string; targetSlot: Slot | null } | { auto: true };

export function createBattleStore(deps: BattleStoreDeps): BattleStoreController {
  const { transport, prefs, toasts } = deps;
  const scheduler = deps.scheduler ?? defaultScheduler;

  let state = emptyState();
  const listeners = new Set<() => void>();

  // ── điều khiển phát ──
  let generation = 0;
  let running = false;
  let queue: BattleUpdate[] = [];
  let current: { update: BattleUpdate; shown: number } | null = null;
  let stepCounter = 0;
  let logCounter = 0;
  // ── hành động ──
  let actionToken = 0;
  let sentSeq = 0;
  let autoSentSeq = -1;
  // ── gắn màn ──
  let attached = false;
  // Tháo màn chỉ được GHI NHẬN rồi làm thật ở tick sau (StrictMode/mount nhanh: tháo → gắn lại
  // trong cùng tick không được làm mất hoạt ảnh). Trong lúc chờ vẫn coi như đang gắn.
  let detachPending = false;
  let detachToken = 0;
  let autoAllowed = true;
  let disposed = false;
  // Mở màn của trận MỚI đến khi chưa gắn màn: đã snap, nhớ lại để phát lại khi gắn.
  let pendingIntro: { battleId: string; seq: number; update: BattleUpdate } | null = null;

  function setState(next: BattleState): void {
    state = derive(next);
    for (const l of [...listeners]) l();
  }
  function patch(p: Partial<BattleState>): void {
    setState({ ...state, ...p });
  }

  function makeLog(events: BattleEvent[], startScene: BattleScene | null, view: BattleView) {
    const entries: LogEntry[] = [];
    let scene = startScene;
    for (const ev of events) {
      scene = applyEvent(scene, ev, view);
      entries.push({ id: ++logCounter, round: scene.round, event: ev });
    }
    return { entries, scene };
  }

  function appendLog(log: LogEntry[], entries: LogEntry[]): LogEntry[] {
    if (entries.length === 0) return log;
    const all = [...log, ...entries];
    return all.length > LOG_CAP ? all.slice(all.length - LOG_CAP) : all;
  }

  function resyncEntry(round: number): LogEntry {
    const event: LogEvent = { type: 'resync' };
    return { id: ++logCounter, round, event };
  }

  function cancelPlayback(): void {
    generation++;
    running = false;
    queue = [];
    current = null;
  }

  async function quietSync(): Promise<void> {
    try {
      await transport.sync();
    } catch {
      /* im lặng */
    }
  }

  // ── Auto ──
  function maybeAuto(): void {
    if (disposed) return;
    if (!attached || !autoAllowed) return;
    if (!prefs.get().settings.autoBattle) return;
    if (state.locked) return;
    if (autoSentSeq === state.seq) return;
    void sendAction({ auto: true });
  }

  // ── Phát lại ──
  function startRunner(): void {
    running = true;
    void runPlayback(generation);
  }

  async function runPlayback(gen: number): Promise<void> {
    while (gen === generation) {
      const u = queue.shift();
      if (!u) break;
      const entry = { update: u, shown: 0 };
      current = entry;
      for (const group of groupEvents(u.events)) {
        const { entries, scene } = makeLog(group, state.scene, u.view);
        let dir = state.directory;
        for (const ev of group) dir = mergeDirectory(dir, snapshotsOf(ev));
        entry.shown += group.length;
        const duration = stepDuration(group, prefs.get().settings.battleSpeed);
        patch({
          scene,
          directory: dir,
          log: appendLog(state.log, entries),
          step: { id: ++stepCounter, kind: group[0].type, events: group, duration },
        });
        if (duration > 0) {
          await scheduler.wait(duration);
          if (gen !== generation) return;
        }
      }
      if (gen !== generation) return;
      // COMMIT
      patch({
        view: u.view,
        scene: sceneFromView(u.view),
        step: null,
        directory: mergeDirectory(state.directory, u.view.units),
        playing: queue.length > 0,
      });
      current = null;
    }
    if (gen !== generation) return;
    running = false;
    current = null;
    patch({ playing: false, step: null });
    maybeAuto();
  }

  function skipPlayback(): void {
    if (!running && queue.length === 0 && !current) return;
    const segments: Array<{ events: BattleEvent[]; view: BattleView }> = [];
    if (current) {
      segments.push({ events: current.update.events.slice(current.shown), view: current.update.view });
    }
    for (const q of queue) segments.push({ events: q.events, view: q.view });
    cancelPlayback();
    if (segments.length === 0) return;
    const lastView = segments[segments.length - 1].view;
    let scene = state.scene;
    let log = state.log;
    let dir = state.directory;
    for (const seg of segments) {
      const r = makeLog(seg.events, scene, seg.view);
      scene = r.scene;
      log = appendLog(log, r.entries);
      for (const ev of seg.events) dir = mergeDirectory(dir, snapshotsOf(ev));
    }
    setState({
      ...state,
      view: lastView,
      scene: sceneFromView(lastView),
      step: null,
      playing: false,
      log,
      directory: mergeDirectory(dir, lastView.units),
    });
    maybeAuto();
  }

  // ── Nhận cập nhật ──
  function onBattleUpdated(u: BattleUpdate): void {
    if (disposed) return;
    let next = state;
    let hadPrior = true;
    if (u.battleId !== state.battleId) {
      cancelPlayback();
      actionToken++;
      autoSentSeq = -1;
      next = {
        ...emptyState(),
        battleId: u.battleId,
        mode: u.mode,
        contentId: u.contentId,
        runId: u.runId,
      };
      hadPrior = false;
    } else if (u.seq <= state.seq) {
      return; // trùng / cũ
    }
    pendingIntro = null; // bất kỳ cập nhật mới nào cũng huỷ phát lại mở màn
    const prevSeq = next.seq;
    next = { ...next, seq: u.seq, rejection: null };
    if (next.inFlight && u.seq > sentSeq) next = { ...next, inFlight: false };

    const resync = u.events.length === 0;
    const gap = hadPrior && u.baseSeq !== prevSeq;
    if (resync || gap || !attached) {
      cancelPlayback();
      if (!hadPrior && !resync && !gap && !attached) {
        pendingIntro = { battleId: u.battleId, seq: u.seq, update: u };
      }
      let log = next.log;
      let dir = next.directory;
      if (resync || gap) {
        log = appendLog(log, [resyncEntry(u.view.round)]);
      } else {
        const r = makeLog(u.events, next.scene, u.view);
        log = appendLog(log, r.entries);
        for (const ev of u.events) dir = mergeDirectory(dir, snapshotsOf(ev));
      }
      setState({
        ...next,
        view: u.view,
        scene: sceneFromView(u.view),
        step: null,
        playing: false,
        log,
        directory: mergeDirectory(dir, u.view.units),
      });
      maybeAuto();
      return;
    }
    queue.push(u);
    setState({ ...next, playing: true });
    if (!running) startRunner();
  }

  function onBattleEnded(e: BattleEnded): void {
    if (disposed) return;
    if (state.battleId === null) {
      setState({
        ...state,
        battleId: e.battleId,
        mode: e.report.mode,
        contentId: e.report.contentId,
        runId: e.report.runId,
        report: e.report,
        inFlight: false,
      });
      return;
    }
    if (e.battleId !== state.battleId) return;
    patch({ report: e.report, inFlight: false });
  }

  function onProfileUpdated(p: ProfileView): void {
    if (disposed) return;
    if (p.activeBattleId == null && state.battleId !== null && state.report === null && state.view?.phase !== 'ended') {
      reset();
    }
  }

  // ── Hành động ──
  function failureToast(code: ClientErrorCode, run: () => void): void {
    toasts.push({
      kind: 'error',
      message: t('error.' + code),
      sticky: true,
      action: { label: t('common.retry'), run },
    });
  }

  async function sendAction(kind: ActionKind): Promise<boolean> {
    if (state.locked || state.battleId === null) return false;
    const battleId = state.battleId;
    const seq = state.seq;
    const token = ++actionToken;
    sentSeq = seq;
    if (kind.auto) autoSentSeq = seq;
    patch({ inFlight: true, rejection: null });
    const body: BattleActionRequest = kind.auto
      ? { expectedSeq: seq, auto: true }
      : { expectedSeq: seq, skillId: kind.skillId, targetSlot: kind.targetSlot };
    try {
      await transport.battleAction(battleId, body);
    } catch (error) {
      if (token !== actionToken || state.battleId !== battleId) return false;
      const failure = toFailure(error);
      const code = failure.code;
      patch({ inFlight: false });
      if (code === 'staleSeq') {
        void quietSync();
      } else if (code === 'battleOver' || code === 'notFound') {
        void quietSync();
      } else if (code === 'actionRejected') {
        patch({ rejection: { code, lockReason: failure.error?.lockReason ?? null } });
      } else if (RETRYABLE_CODES.includes(code)) {
        // Auto thất bại: hiện lỗi ở dòng trạng thái thay vì "Auto đang chơi hộ".
        if (kind.auto) patch({ rejection: { code, lockReason: null } });
        failureToast(code, () => {
          if (kind.auto) {
            autoSentSeq = -1;
            maybeAuto();
          } else if (state.battleId === battleId && state.seq === seq && !state.locked) {
            void sendAction(kind);
          }
        });
      } else if (code !== 'unauthorized') {
        patch({ rejection: { code, lockReason: null } });
      }
      return false;
    }
    if (token === actionToken && state.battleId === battleId && state.inFlight && state.seq <= seq) {
      void watchdog(token, battleId, seq);
    }
    return true;
  }

  async function watchdog(token: number, battleId: string, seq: number): Promise<void> {
    const stillWaiting = () =>
      !disposed && token === actionToken && state.battleId === battleId && state.inFlight && state.seq <= seq;
    await scheduler.wait(WATCHDOG_MS);
    if (!stillWaiting()) return;
    await quietSync();
    await scheduler.wait(WATCHDOG_SYNC_MS);
    if (!stillWaiting()) return;
    // Gửi lại an toàn (server chặn bằng expectedSeq): bỏ dấu đã gửi để Auto không kẹt.
    autoSentSeq = -1;
    patch({ inFlight: false });
    maybeAuto();
  }

  function act(skillId: string, targetSlot: Slot | null): Promise<boolean> {
    return sendAction({ auto: false, skillId, targetSlot });
  }

  function actAuto(): Promise<boolean> {
    return sendAction({ auto: true });
  }

  async function forfeit(): Promise<CommandResult> {
    const battleId = state.battleId;
    if (battleId === null) return { ok: false, code: 'notFound', error: null };
    try {
      await transport.forfeit(battleId);
      return { ok: true };
    } catch (error) {
      const failure = toFailure(error);
      if (RETRYABLE_CODES.includes(failure.code)) {
        failureToast(failure.code, () => {
          if (state.battleId === battleId) void forfeit();
        });
      } else if (failure.code === 'battleOver') {
        void quietSync();
      }
      return { ok: false, code: failure.code, error: failure.error };
    }
  }

  function setAttached(value: boolean, opts?: { autoAllowed?: boolean }): void {
    if (!value) {
      if (!attached || detachPending) return;
      detachPending = true;
      const token = ++detachToken;
      void scheduler.wait(0).then(() => {
        if (disposed || !detachPending || token !== detachToken) return;
        detachPending = false;
        attached = false;
        if (state.playing) skipPlayback();
      });
      return;
    }
    detachPending = false;
    detachToken++;
    const wasAttached = attached;
    attached = true;
    autoAllowed = opts?.autoAllowed ?? true;
    if (wasAttached) {
      maybeAuto();
      return;
    }
    const intro = pendingIntro;
    pendingIntro = null;
    if (
      intro &&
      intro.battleId === state.battleId &&
      intro.seq === state.seq &&
      state.report === null &&
      !state.playing
    ) {
      replayIntro(intro.update);
      return;
    }
    maybeAuto();
  }

  /** Bỏ phần đã snap rồi phát lại cập nhật mở màn qua đường phát thường. */
  function replayIntro(u: BattleUpdate): void {
    cancelPlayback();
    queue.push(u);
    setState({
      ...state,
      view: u.view,
      scene: null,
      step: null,
      log: [],
      directory: {},
      playing: true,
    });
    startRunner();
  }

  function reset(): void {
    pendingIntro = null;
    cancelPlayback();
    actionToken++;
    autoSentSeq = -1;
    sentSeq = 0;
    setState(emptyState());
  }

  function clearRejection(): void {
    if (state.rejection !== null) patch({ rejection: null });
  }

  function clearFinished(): void {
    if (state.report !== null) reset();
  }

  // ── Đăng ký ──
  let lastAuto = prefs.get().settings.autoBattle;
  const unsubs: Array<() => void> = [
    transport.on('battleUpdated', onBattleUpdated),
    transport.on('battleEnded', onBattleEnded),
    transport.on('profileUpdated', onProfileUpdated),
    prefs.subscribe(() => {
      const auto = prefs.get().settings.autoBattle;
      const turnedOn = auto && !lastAuto;
      lastAuto = auto;
      if (turnedOn) {
        autoSentSeq = -1;
        maybeAuto();
      }
    }),
  ];

  function dispose(): void {
    disposed = true;
    cancelPlayback();
    actionToken++;
    for (const off of unsubs) off();
    listeners.clear();
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    act,
    actAuto,
    forfeit,
    setAttached,
    skipPlayback,
    clearRejection,
    clearFinished,
    reset,
    dispose,
  };
}
