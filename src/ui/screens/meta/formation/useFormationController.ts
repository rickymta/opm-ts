/**
 * Bộ điều khiển DUY NHẤT của màn Bố trí đội: chọn/đặt/đổi/gỡ, hàng đợi tự lưu, Lệnh Thuyền Trưởng,
 * xuất kích + chờ trận, bỏ cuộc trận dở, lỗi máy chủ, chú giải đe doạ… Cả màn cũ (`FormationScreen`,
 * điện thoại/dọc) lẫn cảnh sân khấu (`FormationScene`, ngang) dùng chung hook này; hai bên chỉ khác
 * phần VẼ. Luật đặt quân nằm ở `logic.ts` — hook không tự quyết luật.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { PolicyId, Slot } from '../../../../contracts/battle';
import type { FormationErrorCode } from '../../../../contracts/profile';
import {
  audio,
  navigate,
  t,
  useBattle,
  useContentIndex,
  useGame,
  usePending,
  useProfileView,
  useRoute,
} from '../_shared/platform';
import type { ClientErrorCode, CommandResult, Route, SlotCellState } from '../_shared/platform';
import { colOf, isSlot, rowOf } from '../_shared/grid';
import { rememberPreBattle } from '../_shared/preBattle';
import { arenaLockText, lockReasonText, lockTargetStage, requirementLockReason, stageLockReason } from '../_shared/unlock';
import type { LockReason } from '../_shared/unlock';
import {
  errorText,
  isRetryable,
  policyName,
  rowName,
  slotPositionText,
  stageCode,
  unitName,
} from '../_shared/text';
import {
  allyCellKind,
  applyTap,
  autoArrange,
  battleArrived,
  battleFinishedEarly,
  countUnits,
  coveredSlots,
  createLatestQueue,
  emptySlots,
  removeAt,
  resolveContext,
  sanitize,
  slotOfHero,
  threatKinds,
  threatSlots,
  toFormationSlots,
} from './logic';
import { shouldAdoptStored } from './sync';
import type { AllyCellKind, BattleSnapshotPrev, EnemyUnit, FormationContext, Selection, TapMessage, TapMessageCode, Team, ThreatKind } from './logic';

type MessageCode = TapMessageCode | 'removed' | 'auto' | 'cleared';
interface StatusMessage {
  code: MessageCode;
  heroId?: string;
  otherHeroId?: string;
  slot?: Slot;
  limit?: number;
}

export type ServerError =
  | { kind: 'formation'; codes: FormationErrorCode[]; focus: boolean }
  | { kind: 'locked' }
  | { kind: 'timeout' }
  | { kind: 'code'; code: ClientErrorCode };

export const POLICIES: readonly PolicyId[] = ['reserve', 'fortify'];
export const THREAT_ICON: Record<ThreatKind, 'column' | 'row' | 'pierce' | 'all'> = {
  column: 'column',
  row: 'row',
  rowPierce: 'row',
  pierce: 'pierce',
  all: 'all',
};
export const START_REASON_ID = 'mt-formation-reason';
export const KEYBOARD_HINT_ID = 'mt-formation-kbd';

/** Ngữ cảnh đội hình theo route hiện tại; `null` nếu route không hợp lệ / nội dung không tồn tại. */
export function useFormationContext(): FormationContext | null {
  const route = useRoute();
  const content = useContentIndex();
  const view = useProfileView();
  return route.name === 'formation' ? resolveContext(route.mode, route.contentId, content, view) : null;
}

export function useFormationController(ctx: FormationContext) {
  const content = useContentIndex();
  const view = useProfileView();
  const game = useGame();
  const { commands } = game;
  const startPending = usePending('startBattle');
  const battle = useBattle();
  // Lệnh xuất kích trả 202 TRƯỚC khi `battleUpdated` về qua hub. Màn trận sẽ tự quay về trạm
  // nếu vào lúc chưa có trận, nên chỉ điều hướng khi thấy trận MỚI (khác trận lúc bấm Xuất kích).
  const [launching, setLaunching] = useState(false);
  const launchPrev = useRef<BattleSnapshotPrev | null>(null);
  const arrivedRef = useRef(false);
  const everStarted = useRef(false);
  const activeId = view.activeBattleId ?? null;
  const prevActive = useRef<string | null>(activeId);
  const hasReport = battle.report !== null;
  const [serverError, setServerError] = useState<ServerError | null>(null);

  useEffect(() => {
    const prev = launchPrev.current;
    if (!launching || prev === null) return;
    const now = { battleId: battle.battleId, hasReport, activeId };
    if (battleFinishedEarly(prev, now)) {
      arrivedRef.current = true;
      navigate({ name: 'result' });
    } else if (battleArrived(prev, now)) {
      arrivedRef.current = true;
      navigate({ name: 'battle' });
    }
  }, [launching, battle.battleId, hasReport, activeId]);

  // Chưa thấy trận: xin server đẩy lại trạng thái (4s, 8s); sau ~12s thì thôi chờ và báo lỗi.
  useEffect(() => {
    if (!launching) return undefined;
    const timers = [
      window.setTimeout(() => void commands.sync(), 4000),
      window.setTimeout(() => void commands.sync(), 8000),
      window.setTimeout(() => {
        if (arrivedRef.current) return;
        startInFlight.current = false;
        setLaunching(false);
        setServerError({ kind: 'timeout' });
      }, 12000),
    ];
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [launching, commands]);

  // Người chơi bấm "Thử lại" trên toast của nền tảng → trận được tạo muộn: hồ sơ chuyển null → có trận.
  useEffect(() => {
    const was = prevActive.current;
    prevActive.current = activeId;
    if (everStarted.current && !launching && was === null && activeId !== null) {
      navigate({ name: 'battle' });
    }
  }, [activeId, launching]);
  const startInFlight = useRef(false);
  const startBusy = startPending || launching;
  const profile = view.profile;
  const rules = useMemo(() => ({ limit: ctx.limit, blocked: ctx.blocked }), [ctx.limit, ctx.blocked]);

  const benchHeroes = content.catalog.heroes.filter((h) => profile.roster[h.id] != null);
  const roster: Record<string, { level: number } | undefined> = profile.roster;
  const levelOf = (id: string): number => roster[id]?.level ?? 1;
  const nameOf = (id: string): string => unitName(content, id);

  // ── Trạng thái cục bộ: khởi tạo MỘT lần cho mỗi mode/contentId ───────────────────────
  const [slots, setSlots] = useState<Team>(() =>
    sanitize(
      ctx.mode === 'arena' ? profile.formations.arena : profile.formations.campaign,
      Object.keys(profile.roster),
      rules,
    ),
  );
  const [policy, setPolicyState] = useState<PolicyId>(() =>
    ctx.mode === 'arena' ? profile.policies.arena : profile.policies.campaign,
  );
  const [selection, setSelection] = useState<Selection>(null);
  const [status, setStatus] = useState<string>(() => t('formation.hint.idle'));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [forfeiting, setForfeiting] = useState(false);
  const [afterForfeit, setAfterForfeit] = useState(false);
  const [forfeitedId, setForfeitedId] = useState<string | null>(null);
  const [statusSeq, setStatusSeq] = useState(0);
  const [threatOn, setThreatOn] = useState<ThreatKind[]>([]);
  const [savedOnce, setSavedOnce] = useState(false);
  const savePending = usePending('setFormation');
  const policyPending = usePending('setPolicy');
  const dirtyFormation = useRef(false);
  const dirtyPolicy = useRef(false);

  // Hồ sơ đổi đội hình/lệnh đã lưu (vd. sau khi remount lúc lệnh lưu còn bay) mà ta không có sửa đổi
  // dở dang → nhận giá trị mới, tránh hiện đội cũ rồi lần chạm kế tiếp ghi đè bản mới hơn.
  const storedTeam = ctx.kind === 'arena' ? profile.formations.arena : ctx.kind === 'campaign' ? profile.formations.campaign : null;
  const storedTeamKey = storedTeam ? storedTeam.join('|') : null;
  const lastTeamKey = useRef(storedTeamKey);
  useEffect(() => {
    if (storedTeam === null || storedTeamKey === lastTeamKey.current) return;
    const previous = lastTeamKey.current;
    lastTeamKey.current = storedTeamKey;
    const next = sanitize(storedTeam, Object.keys(profile.roster), rules);
    if (
      shouldAdoptStored<string>({
        stored: next.join('|'),
        lastSeen: previous ?? '',
        local: slots.join('|'),
        dirty: dirtyFormation.current,
        saving: savePending,
      })
    ) {
      setSlots(next);
      setSelection(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedTeamKey]);

  const storedPolicy: PolicyId | null =
    ctx.kind === 'arena' ? profile.policies.arena : ctx.kind === 'campaign' ? profile.policies.campaign : null;
  const lastPolicy = useRef(storedPolicy);
  useEffect(() => {
    if (storedPolicy === null || storedPolicy === lastPolicy.current) return;
    const previous = lastPolicy.current;
    lastPolicy.current = storedPolicy;
    if (
      shouldAdoptStored<PolicyId>({
        stored: storedPolicy,
        lastSeen: previous ?? storedPolicy,
        local: policy,
        dirty: dirtyPolicy.current,
        saving: policyPending,
      })
    ) {
      setPolicyState(storedPolicy);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedPolicy]);

  const rootRef = useRef<HTMLDivElement>(null);
  const errorsRef = useRef<HTMLDivElement>(null);
  const radioRefs = useRef<Partial<Record<PolicyId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    // Chỉ dời focus khi lỗi đến từ thao tác Xuất kích; lỗi lưu ngầm chỉ hiện (role="alert").
    if (serverError?.kind === 'formation' && serverError.focus) errorsRef.current?.focus();
  }, [serverError]);

  // Báo cáo của trận vừa bỏ cuộc về → dọn khỏi store để không giữ trận cũ đã xong.
  useEffect(() => {
    if (forfeitedId !== null && battle.battleId === forfeitedId && hasReport) {
      setForfeitedId(null);
      game.battle.clearFinished();
    }
  }, [forfeitedId, battle.battleId, hasReport, game]);

  const say = (text: string): void => {
    setStatus(text);
    setStatusSeq((n) => n + 1);
  };
  const joinList = (items: readonly string[]): string => items.join(t('formation.sep.list'));

  /** Đưa focus về lưới của ta sau khi nút vừa bấm biến mất/bị khoá. */
  const focusCells = (target: readonly Slot[]): void => {
    window.requestAnimationFrame(() => {
      const grid = rootRef.current?.querySelector('[data-testid="formation-grid"]');
      if (!grid) return;
      const candidates = [
        ...target.map((s) => grid.querySelector(`[data-testid="cell-ally-${s}"]`)),
        grid.querySelector('[tabindex="0"]'),
      ];
      for (const el of candidates) {
        if (el instanceof HTMLElement) {
          el.focus();
          if (document.activeElement === el) return;
        }
      }
    });
  };

  // ── Văn bản ──────────────────────────────────────────────────────────────────────────
  const messageText = (m: StatusMessage): string =>
    t(`formation.msg.${m.code}`, {
      name: m.heroId ? nameOf(m.heroId) : '',
      other: m.otherHeroId ? nameOf(m.otherHeroId) : '',
      position: m.slot !== undefined ? slotPositionText(m.slot) : '',
      limit: m.limit ?? rules.limit,
    });

  // ── Lưu & thao tác ───────────────────────────────────────────────────────────────────
  // Mỗi lần chỉ một lệnh lưu bay; trong lúc đó chỉ nhớ bản mới nhất. Kết quả của bản cũ bị bỏ.
  const [formationQueue] = useState(() =>
    createLatestQueue<Team, CommandResult>(
      (team) =>
        ctx.kind === null
          ? Promise.resolve<CommandResult>({ ok: true })
          : commands.setFormation(ctx.kind, toFormationSlots(team)),
      (r) => {
        setSavedOnce(r.ok);
        if (r.ok) dirtyFormation.current = false;
        if (!r.ok && r.code === 'formationInvalid') {
          setServerError({ kind: 'formation', codes: r.error?.formationCodes ?? [], focus: false });
        }
      },
      (a, b) => a.every((id, i) => id === b[i]),
    ),
  );
  const [policyQueue] = useState(() =>
    createLatestQueue<PolicyId, CommandResult>(
      (p) => (ctx.kind === null ? Promise.resolve<CommandResult>({ ok: true }) : commands.setPolicy(ctx.kind, p)),
      (r) => {
        setSavedOnce(r.ok);
        if (r.ok) dirtyPolicy.current = false;
      },
    ),
  );

  const commit = (next: Team): void => {
    setSlots(next);
    setServerError(null);
    if (ctx.kind !== null) dirtyFormation.current = true;
    if (ctx.kind !== null && countUnits(next) >= 1) formationQueue.push(next);
  };

  const tap = (target: { type: 'slot'; slot: Slot } | { type: 'bench'; heroId: string }): void => {
    const res = applyTap({ slots, selection }, target, rules);
    setSelection(res.selection);
    if (res.message) {
      const m: TapMessage = res.message;
      say(messageText(m));
      if (m.rejected) audio.play('error');
    }
    if (res.changed) commit(res.slots);
  };

  const removeSlot = (slot: Slot): void => {
    const id = slots[slot];
    if (id == null) return;
    setSelection(null);
    say(messageText({ code: 'removed', heroId: id }));
    commit(removeAt(slots, slot));
    focusCells([slot]);
  };

  const arrange = (): void => {
    const next = autoArrange(
      benchHeroes.map((h) => ({ id: h.id, level: levelOf(h.id), recommendedRow: h.recommendedRow })),
      slots,
      rules,
    );
    setSelection(null);
    say(messageText({ code: 'auto' }));
    commit(next);
  };

  const clearAll = (): void => {
    setSelection(null);
    say(messageText({ code: 'cleared' }));
    commit(emptySlots());
    focusCells([1]);
  };

  const changePolicy = (next: PolicyId): void => {
    if (next === policy) return;
    setPolicyState(next);
    if (ctx.kind !== null) {
      dirtyPolicy.current = true;
      policyQueue.push(next);
    }
  };

  const onPolicyKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const at = POLICIES.indexOf(policy);
    const next = POLICIES[(at + dir + POLICIES.length) % POLICIES.length];
    if (next === undefined) return;
    changePolicy(next);
    radioRefs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      if (selection !== null) {
        setSelection(null);
        say(messageText({ code: 'deselected' }));
      }
      return;
    }
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    const benchEl = e.target instanceof Element ? e.target.closest('[data-hero][data-placed="true"]') : null;
    if (benchEl) {
      const heroId = benchEl.getAttribute('data-hero');
      const at = heroId ? slotOfHero(slots, heroId) : null;
      if (at !== null) {
        e.preventDefault();
        removeSlot(at);
      }
      return;
    }
    const cell = e.target instanceof Element ? e.target.closest('[data-cell^="ally-"]') : null;
    const raw = cell?.getAttribute('data-slot');
    if (raw === null || raw === undefined) return;
    const n = Number(raw);
    if (!isSlot(n) || slots[n] == null) return;
    e.preventDefault();
    removeSlot(n);
  };

  // ── Xuất kích ────────────────────────────────────────────────────────────────────────
  const start = async (): Promise<void> => {
    // Cờ đồng bộ (ref): chặn gọi đúp cùng tick, kể cả khi state `launching` chưa kịp render.
    if (launching || startInFlight.current) return;
    startInFlight.current = true;
    let launched = false;
    try {
      setServerError(null);
      setAfterForfeit(false);
      everStarted.current = true;
      // Chụp trận hiện có TRƯỚC khi gọi: trận cũ (store/hồ sơ) không được tính là trận mới.
      const prev: BattleSnapshotPrev = { battleId: battle.battleId, activeId: view.activeBattleId ?? null };
      rememberPreBattle(view, ctx.mode, ctx.contentId);
      const r = await commands.startBattle({ mode: ctx.mode, contentId: ctx.contentId, slots: toFormationSlots(slots), policy });
      if (r.ok) {
        launched = true; // giữ cờ tới khi điều hướng hoặc hết hạn chờ (timeout) đặt lại
        launchPrev.current = prev;
        arrivedRef.current = false;
        setLaunching(true);
        return;
      }
      if (r.code === 'formationInvalid') {
        setServerError({ kind: 'formation', codes: r.error?.formationCodes ?? [], focus: true });
      } else if (r.code === 'locked') {
        setServerError({ kind: 'locked' });
      } else if (r.code === 'battleInProgress') {
        setDialogError(null);
        setDialogOpen(true);
      } else if (!isRetryable(r.code)) {
        setServerError({ kind: 'code', code: r.code });
      }
    } finally {
      if (!launched) startInFlight.current = false;
    }
  };

  const forfeit = async (): Promise<void> => {
    setForfeiting(true);
    setDialogError(null);
    // Hồ sơ báo có trận dở mà store chưa có trận: xin đồng bộ rồi chờ ngắn (≤ ~3s) cho store có trận.
    if (game.battle.get().battleId === null) {
      await commands.sync();
      for (let i = 0; i < 30 && game.battle.get().battleId === null; i += 1) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
      }
    }
    const battleId = game.battle.get().battleId;
    const r = await game.battle.forfeit();
    setForfeiting(false);
    // `battleOver` = trận đã kết thúc rồi: coi như thành công.
    if (r.ok || r.code === 'battleOver') {
      setDialogOpen(false);
      setAfterForfeit(true);
      setForfeitedId(battleId);
    } else if (!isRetryable(r.code)) {
      setDialogError(errorText(r.code));
    }
  };

  /** Bật/tắt làm nổi một loại đe doạ trên lưới. */
  const toggleThreat = (kind: ThreatKind): void => {
    const on = threatOn.includes(kind);
    setThreatOn((cur) => (cur.includes(kind) ? cur.filter((k) => k !== kind) : [...cur, kind]));
    if (!on && kind === 'column' && threatSlots('column', slots, ctx.blocked).length === 0) {
      say(t('formation.threat.noStack'));
    }
  };

  // ── Dữ liệu hiển thị ─────────────────────────────────────────────────────────────────
  const count = countUnits(slots);
  const covered = coveredSlots(slots, ctx.blocked);
  const enemyBySlot = new Map<Slot, EnemyUnit>();
  for (const unit of ctx.enemyUnits) enemyBySlot.set(unit.slot, unit);

  const threats = threatKinds(
    [...new Set(ctx.enemyUnits.map((u) => u.defId))].map((id) => ({
      id,
      skills: content.unitDef(id)?.skills ?? [],
    })),
  );
  const dangerSlots = new Set<Slot>();
  for (const kind of threatOn) {
    if (threats.some((x) => x.kind === kind)) {
      for (const s of threatSlots(kind, slots, ctx.blocked)) dangerSlots.add(s);
    }
  }

  const newcomers =
    profile.tutorial === 'recruit' && ctx.mode === 'stage'
      ? benchHeroes.filter((h) => h.unlock.type !== 'starter' && slotOfHero(slots, h.id) === null)
      : [];
  const newcomerIds = new Set(newcomers.map((h) => h.id));

  const slotLabel = (slot: Slot, unit: string): string =>
    t('a11y.cell', { unit, row: rowName(rowOf(slot)), col: colOf(slot) + 1 });
  const emptyLabel = (slot: Slot): string => t('a11y.cellEmpty', { row: rowName(rowOf(slot)), col: colOf(slot) + 1 });

  const allyKind = (slot: Slot): AllyCellKind => allyCellKind(slots, slot, rules, ctx.device !== null);

  const allyCell = (slot: Slot): SlotCellState => {
    const heroId = slots[slot];
    const kind = allyKind(slot);
    const isBlocked = kind === 'blocked';
    const isSelected = selection?.type === 'slot' && selection.slot === slot;
    const isCovered = covered.includes(slot);
    const isDanger = dangerSlots.has(slot);
    const base = isBlocked && ctx.device
      ? slotLabel(slot, nameOf(ctx.device.enemyId))
      : heroId != null
        ? slotLabel(slot, nameOf(heroId))
        : emptyLabel(slot);
    const parts = [base];
    if (isCovered) parts.push(t('a11y.cellCovered'));
    if (isBlocked) parts.push(t('a11y.cellBlocked'));
    if (kind === 'full') parts.push(t('formation.cellFull', { limit: rules.limit }));
    if (ctx.locked) parts.push(t('formation.cellLocked'));
    if (isSelected) parts.push(t('a11y.cellSelected'));
    if (isDanger) parts.push(t('formation.cellDanger'));
    return {
      label: joinList(parts),
      selected: isSelected,
      covered: isCovered,
      blocked: isBlocked,
      danger: isDanger,
      empty: heroId == null && !isBlocked,
      disabled: ctx.locked,
    };
  };

  const enemyCell = (slot: Slot): SlotCellState => {
    const unit = enemyBySlot.get(slot);
    return {
      label: unit ? slotLabel(slot, nameOf(unit.defId)) : emptyLabel(slot),
      empty: !unit,
      disabled: true,
    };
  };

  const selectedSlot = selection?.type === 'slot' ? selection.slot : null;
  const canRemove = selectedSlot !== null && slots[selectedSlot] != null;
  const stageDef = ctx.stage;
  const subtitle = stageDef
    ? t('formation.subtitle', { code: stageCode(content, stageDef), name: t(ctx.nameKey) })
    : t(ctx.nameKey);
  const backLabel =
    ctx.mode === 'stage' ? t('nav.campaign') : ctx.mode === 'challenge' ? t('nav.contracts') : t('nav.arena');
  const startDisabled = ctx.locked || count === 0;
  const unknownThreat =
    ctx.enemyUnits.length === 0 || ctx.enemyUnits.some((u) => content.unitDef(u.defId) == null);
  let lockText = t('formation.locked');
  let lockLinkTo: Route = ctx.back;
  let lockGoText = t('formation.lock.go');
  if (ctx.locked) {
    let reason: LockReason | null = null;
    if (ctx.mode === 'stage') {
      reason = stageLockReason(ctx.contentId, content, view);
    } else if (ctx.mode === 'challenge') {
      reason = requirementLockReason(content.challenges[ctx.contentId]?.requiresStageId, view);
    }
    if (ctx.mode === 'arena') {
      lockText = arenaLockText(content, view);
    } else if (reason) {
      lockText = lockReasonText(reason, content);
    }
    const target = reason ? lockTargetStage(reason, view) : view.derived.nextStageId;
    lockLinkTo = target ? { name: 'campaign', stageId: target } : { name: 'campaign' };
    const targetDef = target ? content.stages[target] : undefined;
    if (targetDef) lockGoText = t('formation.lock.goTo', { code: stageCode(content, targetDef) });
  }
  const saveStatus: 'saving' | 'saved' | null =
    ctx.kind === null ? null : savePending || policyPending ? 'saving' : savedOnce ? 'saved' : null;
  const startReason = ctx.locked
    ? t('formation.startDisabled.locked', { reason: lockText })
    : count === 0
      ? t('formation.startDisabled.empty')
      : null;
  const enemySummary = ctx.enemyPolicy
    ? t('formation.enemy.summary', { count: ctx.enemyUnits.length, policy: policyName(ctx.enemyPolicy) })
    : t('formation.enemy.summaryNoPolicy', { count: ctx.enemyUnits.length });

  /** Bấm "Ra khơi" (bỏ qua khi đang khoá/không có ai). */
  const onStart = (): void => {
    if (startDisabled) return;
    void start();
  };

  return {
    ctx,
    content,
    view,
    profile,
    rules,
    // dữ liệu
    benchHeroes,
    levelOf,
    nameOf,
    slots,
    policy,
    selection,
    selectedSlot,
    canRemove,
    status,
    statusSeq,
    threatOn,
    threats,
    unknownThreat,
    dangerSlots,
    covered,
    count,
    enemyBySlot,
    newcomers,
    newcomerIds,
    // văn bản
    subtitle,
    backLabel,
    lockText,
    lockLinkTo,
    lockGoText,
    startReason,
    enemySummary,
    saveStatus,
    joinList,
    // trạng thái nút
    startDisabled,
    startBusy,
    serverError,
    afterForfeit,
    // hộp thoại trận dở
    dialogOpen,
    setDialogOpen,
    dialogError,
    forfeiting,
    forfeit,
    // ref
    rootRef,
    errorsRef,
    radioRefs,
    // thao tác
    tap,
    removeSlot,
    arrange,
    clearAll,
    changePolicy,
    onPolicyKey,
    onKeyDown,
    toggleThreat,
    onStart,
    // ô lưới
    allyKind,
    allyCell,
    enemyCell,
    slotLabel,
    emptyLabel,
  };
}

export type FormationController = ReturnType<typeof useFormationController>;
