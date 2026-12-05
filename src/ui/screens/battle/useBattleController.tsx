/**
 * Bộ điều khiển màn trận — MỘT nguồn logic cho cả màn cũ (`BattleScreen`, điện thoại/dọc) và
 * cảnh sân khấu (`BattleScene`, ngang): vòng đời, đồng bộ, reducer chọn kỹ năng/đích, `doSend`,
 * phím tắt 1–4/Esc/Enter, quản lý focus, huấn luyện viên, hộp thoại (nhật ký, thông tin, bỏ cuộc).
 * Hai nơi chỉ khác cách DÀN bố cục; mọi quy tắc tương tác nằm ở đây.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { navigate } from '../../../app/router';
import { useShellSubtitle } from '../../../app/shellSubtitle';
import type { PreviewEntry, Side, Slot } from '../../../contracts/battle';
import { t } from '../../../i18n';
import { mentorIdFor } from '../../../state/mentor';
import { useBattle, useConnection, useContentIndex, useGame, usePending, usePrefs, useProfileView } from '../../../state/hooks';
import type { BattleScene as SceneState, SceneUnit } from '../../../state/types';
import type { BattleView, TargetOptionView } from '../../../contracts/api';
import type { IconName } from '../../art/Icon';
import { useBattleSfx } from '../../vfx';
import { cellKey } from './Board';
import type { CoachHighlight } from './coach';
import { LogPanel } from './LogPanel';
import {
  IDLE,
  findOption,
  reduceSelection,
  sanitizeSelection,
  selectedSkillId,
  selectedTarget,
  targetIndexForCell,
  type SelectionAction,
  type SelectionState,
  type SendPayload,
} from './selection';
import { UnitInspector } from './UnitInspector';
import { useCoach } from './useCoach';
import { useMediaQuery } from './useMediaQuery';

export type BattleLayout = 'legacy' | 'stage';

const EMPTY_MAP: ReadonlyMap<string, PreviewEntry> = new Map();
/** Sau bấy nhiêu ms mà chưa nhận được trận → hiện lối thoát. */
const SYNC_SLOW_MS = 8000;
/** Giữ màn kết thúc trận trước khi sang màn kết quả (ms). */
const END_HOLD_MS = 1500;
const END_HOLD_FAST_MS = 800;

type Services = {
  game: ReturnType<typeof useGame>;
  battle: ReturnType<typeof useBattle>;
  content: ReturnType<typeof useContentIndex>;
  prefs: ReturnType<typeof usePrefs>;
  offline: boolean;
  /** Chế độ bố cục: `stage` luôn là "ngang, không cột phải". */
  desktop: boolean;
  wide: boolean;
  boardRef: React.RefObject<HTMLDivElement | null>;
  /** Tiêu đề ẩn `<h1>`. */
  title: string;
  battleName: string;
  syncSlow: boolean;
  syncPending: boolean;
  retrySync: () => void;
};

export interface WaitingController extends Services {
  ready: false;
}

export interface ReadyController extends Services {
  ready: true;
  view: BattleView;
  scene: SceneState;
  options: BattleView['options'];
  locked: boolean;
  busy: boolean;
  selection: SelectionState;
  dispatch: (action: SelectionAction) => void;
  coach: ReturnType<typeof useCoach>;
  coachHl: CoachHighlight | null;
  ended: boolean;
  endText: string;
  endIcon: IconName;
  outcome: string;
  panelH: number;
  setPanelH: (px: number) => void;
  // dẫn xuất cho bàn
  previewTarget: TargetOptionView | null;
  pendingTarget: TargetOptionView | null;
  targetable: ReadonlySet<string>;
  area: ReadonlySet<string>;
  selectedCells: ReadonlySet<string>;
  danger: ReadonlySet<string>;
  emphasis: ReadonlySet<string>;
  tether: ReadonlySet<string>;
  coachCells: ReadonlySet<string>;
  deltas: ReadonlyMap<string, PreviewEntry>;
  boardBusy: boolean;
  setIntentFocus: (uids: readonly string[] | null) => void;
  onActivate: (side: Side, slot: Slot, unit: { uid: string } | null) => void;
  onHover: (side: Side, slot: Slot | null, unit: { uid: string } | null) => void;
  onSelectSkill: (skillId: string, viaKeyboard: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  // nhật ký / thông tin / bỏ cuộc
  logOpen: boolean;
  toggleLog: () => void;
  closePhoneLog: () => void;
  logDialogOpen: boolean;
  logPanel: (variant: 'dock' | 'rail' | 'dialog') => ReactElement;
  inspected: SceneUnit | null;
  inspectorBody: ReactElement | null;
  closeInspector: () => void;
  forfeitOpen: boolean;
  forfeiting: boolean;
  openForfeit: () => void;
  closeForfeit: () => void;
  confirmForfeit: () => Promise<void>;
}

export type BattleController = WaitingController | ReadyController;

export function useBattleController(layout: BattleLayout): BattleController {
  const game = useGame();
  const battle = useBattle();
  const content = useContentIndex();
  const profile = useProfileView();
  const prefs = usePrefs();
  const conn = useConnection();
  const syncPending = usePending('sync');
  const offline = conn.everConnected && conn.state !== 'connected';
  // desktop = ≥ 768 (chiến trường ngang); wide = ≥ 1200 (có cột phải). Sân khấu: ngang, không cột phải.
  const mqDesktop = useMediaQuery('(min-width: 768px)');
  const mqWide = useMediaQuery('(min-width: 1200px)');
  const desktop = layout === 'stage' ? true : mqDesktop;
  const wide = layout === 'stage' ? false : mqWide;
  const boardRef = useRef<HTMLDivElement>(null);

  const [sel, setSel] = useState<SelectionState>(IDLE);
  const [hover, setHover] = useState<{ side: Side; slot: Slot } | null>(null);
  const [hoverUid, setHoverUid] = useState<string | null>(null);
  const [inspectUid, setInspectUid] = useState<string | null>(null);
  const [intentFocus, setIntentFocus] = useState<readonly string[] | null>(null);
  // < 1200: nhật ký luôn khởi đầu đóng mỗi lần vào (ngăn kéo ở điện thoại, Dialog ở khổ trung gian; không ghi pref)
  const [phoneLogOpen, setPhoneLogOpen] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [forfeiting, setForfeiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panelH, setPanelH] = useState(0);
  const [syncSlow, setSyncSlow] = useState(false);
  const [syncTry, setSyncTry] = useState(0);
  const sendingRef = useRef(false);
  const syncAsked = useRef(false);

  useBattleSfx(battle.step);

  // ── vòng đời ──
  useEffect(() => {
    // đang mất kết nối: store không tự gửi Auto; nối lại → khôi phục
    game.battle.setAttached(true, { autoAllowed: !offline });
    return () => game.battle.setAttached(false);
  }, [game, offline]);

  const hasBattle = battle.battleId !== null && battle.view !== null && battle.scene !== null;
  const activeBattleId = profile.activeBattleId;
  useEffect(() => {
    if (battle.battleId !== null) return;
    if (activeBattleId) {
      if (!syncAsked.current) {
        syncAsked.current = true;
        void game.commands.sync();
      }
      const timer = window.setTimeout(() => setSyncSlow(true), SYNC_SLOW_MS);
      return () => window.clearTimeout(timer);
    }
    navigate({ name: 'hub' }, { replace: true });
    return undefined;
  }, [battle.battleId, activeBattleId, game, syncTry]);

  // kết thúc trận: giữ lớp phủ rồi mới sang màn kết quả (huỷ khi rời màn; nút bấm đi ngay)
  const holdMs = prefs.settings.battleSpeed === 'fast' ? END_HOLD_FAST_MS : END_HOLD_MS;
  const ended = battle.finished && battle.report !== null;
  useEffect(() => {
    if (!ended) return;
    const timer = window.setTimeout(() => navigate({ name: 'result' }, { replace: true }), hasBattle ? holdMs : 0);
    return () => window.clearTimeout(timer);
  }, [ended, holdMs, hasBattle]);
  useEffect(() => {
    if (ended && hasBattle) document.querySelector<HTMLElement>('[data-testid="battle-end-continue"]')?.focus();
  }, [ended, hasBattle]);

  const view = battle.view;
  const scene = battle.scene;
  const options = useMemo(() => view?.options ?? [], [view]);
  const locked = battle.locked || busy || offline;

  // chọn → về idle khi seq / lượt đổi hoặc khi khoá
  useEffect(() => {
    setSel(IDLE);
    setHover(null);
  }, [battle.seq, view?.activeUid, battle.locked]);

  const selection = useMemo(() => sanitizeSelection(sel, options), [sel, options]);
  const mentorId = mentorIdFor(profile.profile);
  const coach = useCoach({ battle, view, scene, content, tutorial: profile.profile.tutorial, mentorId, auto: prefs.settings.autoBattle, locked, selection });
  const coachHl = coach.step?.highlight ?? null;

  const doSend = useCallback(
    (p: SendPayload): void => {
      if (sendingRef.current) return;
      sendingRef.current = true;
      setBusy(true);
      void game.battle.act(p.skillId, p.anchor).finally(() => {
        sendingRef.current = false;
        setBusy(false);
      });
    },
    [game],
  );

  const dispatch = (action: SelectionAction): void => {
    if (battle.rejection) game.battle.clearRejection();
    if (locked && action.type !== 'reset' && action.type !== 'cancel') return;
    const r = reduceSelection(selection, action, options);
    setSel(r.state);
    if (r.send) doSend(r.send);
  };

  // ── phím tắt: 1–4 chọn kỹ năng, Enter xác nhận, Esc lùi ──
  const logDialogOpen = desktop && !wide && phoneLogOpen;
  // hộp thông tin chỉ mở khi đơn vị được xem còn trong cảnh (nếu không, nó không hiển thị mà vẫn khoá phím tắt)
  const inspectAlive = inspectUid !== null && !!scene?.units.some((u) => u.uid === inspectUid);
  useEffect(() => {
    if (inspectUid !== null && !inspectAlive) setInspectUid(null);
  }, [inspectUid, inspectAlive]);
  const dialogOpen = forfeitOpen || (!wide && inspectAlive) || logDialogOpen;
  const focusIntent = useRef(false);
  const restoreSkill = useRef<string | null>(null);
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || dialogOpen) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target?.closest('input, textarea, select, [role="dialog"]')) return;
    if (e.key >= '1' && e.key <= '4') {
      const opt = options[Number(e.key) - 1];
      if (opt) {
        e.preventDefault();
        // Chỉ ghi ý định chuyển focus khi lựa chọn thật sự sẽ được nhận (không khoá).
        if (!locked) focusIntent.current = true;
        dispatch({ type: 'selectSkill', skillId: opt.skillId });
      }
      return;
    }
    if (e.key === 'Escape') {
      if (selection.phase !== 'idle') {
        e.preventDefault();
        // Chỉ trả focus về nút kỹ năng khi lần lùi này đưa về idle (pending → targeting thì giữ focus).
        const next = reduceSelection(selection, { type: 'cancel' }, options).state;
        if (next.phase === 'idle') restoreSkill.current = selectedSkillId(selection);
        dispatch({ type: 'cancel' });
      }
      return;
    }
    if (e.key === 'Enter' && selection.phase === 'pending') {
      // phím Enter trên ô/nút khác đã có hành vi riêng (kích hoạt lại ô = xác nhận)
      if (!target || target === document.body || target.closest('[data-skill-btn]')) {
        e.preventDefault();
        dispatch({ type: 'confirm' });
      }
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent): void => keyHandler.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // ── bàn phím: chọn kỹ năng → focus vào đích đầu tiên / nút Xác nhận; Esc về idle → trả focus nút kỹ năng ──
  // Lưu ý: cập nhật từ `keydown` gốc được React gom lại và có thể commit SAU một lần render đồng bộ
  // khác (store đổi) vẫn mang lựa chọn cũ. Vì vậy cờ ý định chỉ được tiêu khi pha THẬT SỰ đổi,
  // không xoá ở các lần chạy effect "trung gian" — nếu không focus sẽ bị mất (lỗi E2E "A2").
  const prevPhase = useRef(selection.phase);
  useEffect(() => {
    const was = prevPhase.current;
    prevPhase.current = selection.phase;
    if (selection.phase === 'idle') {
      if (was === 'idle') return; // render trung gian: giữ nguyên các cờ đang chờ
      const id = restoreSkill.current;
      restoreSkill.current = null;
      focusIntent.current = false;
      if (id) document.querySelector<HTMLElement>(`[data-testid="skill-${CSS.escape(id)}"]`)?.focus();
      return;
    }
    if (!focusIntent.current) return;
    focusIntent.current = false;
    if (selection.phase === 'pending') {
      document.querySelector<HTMLElement>('[data-testid="confirm-action"]')?.focus();
      return;
    }
    const opt = findOption(options, selection.skillId);
    const side = opt?.targets[0]?.side;
    if (!opt || !side) return;
    const slots = opt.targets.filter((tg) => tg.side === side).flatMap((tg) => tg.slots);
    if (slots.length === 0) return;
    boardRef.current?.querySelector<HTMLElement>(`[data-cell="${side}-${Math.min(...slots)}"]`)?.focus();
  }, [selection, options]);

  // ── sau khi gửi hành động: nếu focus đang ở bàn/bảng mà phần tử biến mất → về nút kỹ năng đầu tiên dùng được ──
  const focusWasInside = useRef(false);
  useEffect(() => {
    const on = (e: FocusEvent): void => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      focusWasInside.current = !!el?.closest('.bt-board, [data-testid="command-panel"]');
    };
    document.addEventListener('focusin', on);
    return () => document.removeEventListener('focusin', on);
  }, []);
  useEffect(() => {
    if (locked || !focusWasInside.current) return;
    const ae = document.activeElement;
    if (ae && ae !== document.body && ae.tagName !== 'MAIN' && ae.isConnected) return;
    document.querySelector<HTMLElement>('[data-skill-btn][data-usable="true"]')?.focus();
  }, [locked, view?.activeUid, battle.seq]);

  // ── điện thoại: giữ lưới đang nhắm / ô của đơn vị tới lượt nằm trên bảng ghim ──
  const scrollBehavior: ScrollBehavior = prefs.motionReduced ? 'auto' : 'smooth';
  const targetingSide: Side | null = (() => {
    if (selection.phase !== 'targeting') return null;
    const id = selectedSkillId(selection);
    const opt = id ? findOption(options, id) : undefined;
    return opt?.targets[0]?.side ?? null;
  })();
  useEffect(() => {
    if (desktop || !targetingSide) return;
    const el = boardRef.current?.querySelector<HTMLElement>(`.bt-side[data-side="${targetingSide}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior });
  }, [desktop, targetingSide, scrollBehavior]);

  const activeAllySlot =
    !battle.locked && view?.activeUid
      ? scene?.units.find((u) => u.uid === view.activeUid && u.side === 'ally')?.slot ?? null
      : null;
  useEffect(() => {
    if (desktop || activeAllySlot === null) return;
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-cell="ally-${activeAllySlot}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior });
  }, [desktop, activeAllySlot, view?.activeUid, battle.seq, scrollBehavior]);

  // ── tiêu đề ẩn: tên màn / thử thách / bot ──
  const contentId = battle.contentId ?? '';
  const nameKey =
    battle.mode === 'stage'
      ? content.stages[contentId]?.nameKey
      : battle.mode === 'challenge'
        ? content.challenges[contentId]?.nameKey
        : battle.mode === 'arena'
          ? content.bots[contentId]?.nameKey
          : undefined;
  const battleName = nameKey ? (battle.mode === 'arena' ? t('battle.vsBot', { name: t(nameKey) }) : t(nameKey)) : '';
  useShellSubtitle(battleName || null);

  const retrySync = (): void => {
    setSyncSlow(false);
    setSyncTry((n) => n + 1);
    void game.commands.sync();
  };

  const base: Services = {
    game,
    battle,
    content,
    prefs,
    offline,
    desktop,
    wide,
    boardRef,
    title: t('battle.title', { name: hasBattle ? (nameKey ? t(nameKey) : '') : t('battle.syncing') }),
    battleName,
    syncSlow,
    syncPending,
    retrySync,
  };

  // ── chưa có trận: đang đồng bộ ──
  if (!hasBattle || !view || !scene) return { ...base, ready: false };

  const report = battle.report;
  const endText = report
    ? report.forfeited
      ? t('battle.end.forfeit')
      : report.result.outcome === 'victory'
        ? t('battle.end.victory')
        : report.result.outcome === 'defeat'
          ? t('battle.end.defeat')
          : t('battle.end.draw')
    : '';
  const endIcon: IconName = report && !report.forfeited ? (report.result.outcome === 'victory' ? 'check' : report.result.outcome === 'defeat' ? 'close' : 'minus') : 'minus';
  const outcome = report ? (report.forfeited ? 'forfeit' : report.result.outcome) : '';

  // ── dẫn xuất cho bảng ──
  const optionSel = (() => {
    const id = selectedSkillId(selection);
    return id ? findOption(options, id) : undefined;
  })();
  const pendingTarget = selectedTarget(selection, options);
  const hoverIdx = hover && optionSel && !locked ? targetIndexForCell(optionSel, hover.side, hover.slot) : -1;
  const hoverTarget = hoverIdx >= 0 && optionSel ? optionSel.targets[hoverIdx] : null;
  const previewTarget = pendingTarget ?? (selection.phase === 'targeting' ? hoverTarget : null);

  const targetable = new Set<string>();
  const area = new Set<string>();
  const selectedCells = new Set<string>();
  if (optionSel && !locked) {
    for (const tg of optionSel.targets) for (const s of tg.slots) targetable.add(cellKey(tg.side, s));
    if (hoverTarget) for (const s of hoverTarget.slots) area.add(cellKey(hoverTarget.side, s));
    if (pendingTarget) {
      for (const s of pendingTarget.slots) {
        area.add(cellKey(pendingTarget.side, s));
        selectedCells.add(cellKey(pendingTarget.side, s));
      }
    }
  }

  const danger = new Set<string>();
  const emphasis = new Set<string>();
  const tether = new Set<string>();
  for (const u of scene.units) {
    if (!u.alive || !u.intent) continue;
    for (const s of u.intent.affectedSlots) {
      danger.add(cellKey(u.intent.targetSide, s));
      if (intentFocus?.includes(u.uid)) emphasis.add(cellKey(u.intent.targetSide, s));
    }
    if (u.intent.linkUid) tether.add(u.intent.linkUid);
  }

  const coachCells = new Set<string>();
  if (coachHl) {
    for (const s of coachHl.enemyCells) coachCells.add(cellKey('enemy', s));
    for (const s of coachHl.allyCells) coachCells.add(cellKey('ally', s));
  }

  const deltas = previewTarget ? new Map(previewTarget.preview.entries.map((e) => [e.uid, e])) : EMPTY_MAP;

  // desktop rộng: mở trừ khi pref logCollapsed; nút bật/tắt ghi pref. Còn lại: state cục bộ, không ghi pref.
  const logOpen = wide ? !prefs.settings.logCollapsed : phoneLogOpen;
  const toggleLog = (): void => {
    if (wide) game.prefs.set({ logCollapsed: !prefs.settings.logCollapsed });
    else setPhoneLogOpen((v) => !v);
  };

  // ── thông tin đơn vị ──
  const inspectTarget = wide ? hoverUid ?? inspectUid ?? scene.activeUid : inspectUid;
  const inspected = inspectTarget ? scene.units.find((u) => u.uid === inspectTarget) ?? null : null;
  const inspectorBody = inspected ? (
    <UnitInspector unit={inspected} uv={view.units.find((u) => u.uid === inspected.uid)} content={content} directory={battle.directory} units={scene.units} />
  ) : null;

  const logPanel = (variant: 'dock' | 'rail' | 'dialog'): ReactElement => (
    <LogPanel
      entries={battle.log}
      directory={battle.directory}
      content={content}
      scene={scene}
      collapsed={!logOpen}
      variant={variant}
      onClose={variant === 'dock' ? () => setPhoneLogOpen(false) : undefined}
      onToggle={variant === 'rail' ? toggleLog : undefined}
    />
  );

  const onActivate = (side: Side, slot: Slot, unit: { uid: string } | null): void => {
    if (battle.rejection) game.battle.clearRejection();
    if (selection.phase !== 'idle' && !locked && targetIndexForCell(optionSel, side, slot) >= 0) {
      dispatch({ type: 'activateCell', side, slot });
      return;
    }
    if (unit && (wide || selection.phase === 'idle')) setInspectUid(unit.uid);
  };

  const onHover = (side: Side, slot: Slot | null, unit: { uid: string } | null): void => {
    setHover(slot === null ? null : { side, slot });
    if (wide) setHoverUid(unit?.uid ?? null);
  };

  const confirmForfeit = async (): Promise<void> => {
    setForfeiting(true);
    await game.battle.forfeit();
    setForfeiting(false);
    setForfeitOpen(false);
  };

  return {
    ...base,
    ready: true,
    view,
    scene,
    options,
    locked,
    busy,
    selection,
    dispatch,
    coach,
    coachHl,
    ended,
    endText,
    endIcon,
    outcome,
    panelH,
    setPanelH,
    previewTarget,
    pendingTarget,
    targetable,
    area,
    selectedCells,
    danger,
    emphasis,
    tether,
    coachCells,
    deltas,
    boardBusy: battle.inFlight || battle.playing || busy,
    setIntentFocus,
    onActivate,
    onHover,
    onSelectSkill: (skillId, viaKeyboard) => {
      focusIntent.current = viaKeyboard;
      dispatch({ type: 'selectSkill', skillId });
    },
    onConfirm: () => dispatch({ type: 'confirm' }),
    onCancel: () => dispatch({ type: 'cancel' }),
    logOpen,
    toggleLog,
    closePhoneLog: () => setPhoneLogOpen(false),
    logDialogOpen,
    logPanel,
    inspected,
    inspectorBody,
    closeInspector: () => setInspectUid(null),
    forfeitOpen,
    forfeiting,
    openForfeit: () => setForfeitOpen(true),
    closeForfeit: () => setForfeitOpen(false),
    confirmForfeit,
  };
}
