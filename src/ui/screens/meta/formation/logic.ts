/**
 * Logic THUẦN của màn Bố trí đội (không React, không DOM). Client không quyết định luật:
 * giới hạn người / ô bị chặn ở đây chỉ để dẫn dắt thao tác — server vẫn kiểm (`formationInvalid`).
 * Mọi hàm KHÔNG sửa mảng đầu vào, luôn trả bản mới.
 */
import type { PolicyId, SkillDef, Slot } from '../../../../contracts/battle';
import type { ArenaBotDef, ChallengeDef, StageDef } from '../../../../contracts/content';
import { HERO_IDS } from '../../../../contracts/content';
import type { BattleMode, FormationSlots } from '../../../../contracts/profile';
import type { FormationKind } from '../../../../api/transport';
import type { Route } from '../../../../app/route';
import { ALL_SLOTS, BACK_SLOTS, FRONT_SLOTS } from '../_shared/grid';

/** Loại nội dung hiển thị của một ô phe ta. */
export type AllyCellKind = 'blocked' | 'hero' | 'full' | 'empty';

/**
 * Ô phe ta đang ở trạng thái nào: bị vật cần giữ chiếm (`blocked`), có người (`hero`),
 * trống nhưng đội đã đủ người (`full`) hoặc trống bình thường (`empty`).
 */
export function allyCellKind(
  slots: readonly (string | null)[],
  slot: Slot,
  rules: Rules,
  hasDevice: boolean,
): AllyCellKind {
  if (rules.blocked === slot && hasDevice) return 'blocked';
  if ((slots[slot] ?? null) !== null) return 'hero';
  return countUnits(slots) >= rules.limit ? 'full' : 'empty';
}

// ── Hình dạng cơ bản ────────────────────────────────────────────────────────────────
/** Đội hình theo slot (id là chuỗi bất kỳ; `toFormationSlots` ép về `HeroId` khi gửi đi). */
export type Team = [
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
];

/** Ép về kiểu hợp đồng: id không phải `HeroId` hợp lệ → null. */
export function toFormationSlots(team: readonly (string | null)[]): FormationSlots {
  const pick = (i: number): FormationSlots[number] => {
    const id = team[i] ?? null;
    return HERO_IDS.find((h) => h === id) ?? null;
  };
  return [pick(0), pick(1), pick(2), pick(3), pick(4), pick(5)];
}

export interface Rules {
  /** Số nhân vật tối đa được đưa vào lưới (không tính thiết bị). */
  limit: number;
  /** Ô bị thiết bị chiếm sẵn (thử thách bảo vệ), hoặc null. */
  blocked: Slot | null;
}

export function emptySlots(): Team {
  return [null, null, null, null, null, null];
}

function copySlots(slots: readonly (string | null)[]): Team {
  return [
    slots[0] ?? null,
    slots[1] ?? null,
    slots[2] ?? null,
    slots[3] ?? null,
    slots[4] ?? null,
    slots[5] ?? null,
  ];
}

export function countUnits(slots: readonly (string | null)[]): number {
  let n = 0;
  for (const slot of ALL_SLOTS) if (slots[slot] != null) n += 1;
  return n;
}

export function slotOfHero(slots: readonly (string | null)[], heroId: string): Slot | null {
  for (const slot of ALL_SLOTS) if (slots[slot] === heroId) return slot;
  return null;
}

// ── Đặt / đổi chỗ / gỡ ──────────────────────────────────────────────────────────────
export type PlaceResult =
  | { slots: Team; ok: true }
  | { slots: Team; ok: false; reason: 'limit' | 'blocked' };

/**
 * Đặt `heroId` vào `slot`. Nhân vật đang ở ô khác → chuyển/đổi chỗ với người ở ô đích
 * (không bao giờ trùng nhân vật). Người MỚI vào ô trống khi đã đủ giới hạn → `limit`
 * (thay người ở ô đang có người thì vẫn được).
 */
export function placeHero(
  slots: readonly (string | null)[],
  heroId: string,
  slot: Slot,
  rules: Rules,
): PlaceResult {
  const current = copySlots(slots);
  if (rules.blocked === slot) return { slots: current, ok: false, reason: 'blocked' };
  const from = slotOfHero(current, heroId);
  if (from === slot) return { slots: current, ok: true };
  const next = copySlots(current);
  if (from !== null) {
    next[slot] = heroId;
    next[from] = current[slot];
    return { slots: next, ok: true };
  }
  if (current[slot] === null && countUnits(current) >= rules.limit) {
    return { slots: current, ok: false, reason: 'limit' };
  }
  next[slot] = heroId;
  return { slots: next, ok: true };
}

/** Đổi chỗ hai ô (hoặc chuyển sang ô trống). Ô bị chặn → giữ nguyên. */
export function moveSlot(
  slots: readonly (string | null)[],
  from: Slot,
  to: Slot,
  opts: { blocked: Slot | null },
): Team {
  const next = copySlots(slots);
  if (from === to || opts.blocked === from || opts.blocked === to) return next;
  next[from] = slots[to] ?? null;
  next[to] = slots[from] ?? null;
  return next;
}

export function removeAt(slots: readonly (string | null)[], slot: Slot): Team {
  const next = copySlots(slots);
  next[slot] = null;
  return next;
}

export function removeHero(slots: readonly (string | null)[], heroId: string): Team {
  const next = copySlots(slots);
  for (const slot of ALL_SLOTS) if (next[slot] === heroId) next[slot] = null;
  return next;
}

/**
 * Làm sạch đội hình: bỏ nhân vật chưa sở hữu, bỏ trùng (giữ lần đầu), bỏ người ở ô bị chặn,
 * rồi cắt bớt cho ≤ giới hạn — giữ tuyến trước trước, slot nhỏ trước.
 */
export function sanitize(
  slots: readonly (string | null)[],
  ownedIds: Iterable<string>,
  rules: Rules,
): Team {
  const owned = new Set(ownedIds);
  const next = emptySlots();
  const seen = new Set<string>();
  let kept = 0;
  for (const slot of ALL_SLOTS) {
    const id = slots[slot] ?? null;
    if (id === null || slot === rules.blocked || !owned.has(id) || seen.has(id)) continue;
    if (kept >= rules.limit) continue;
    seen.add(id);
    next[slot] = id;
    kept += 1;
  }
  return next;
}

// ── Tự xếp ──────────────────────────────────────────────────────────────────────────
export interface ArrangeCandidate {
  id: string;
  level: number;
  recommendedRow: 'front' | 'back';
}

const FRONT_ORDER: readonly Slot[] = [1, 0, 2];
const BACK_ORDER: readonly Slot[] = [4, 3, 5];

/**
 * Tự xếp theo `recommendedRow`. Chọn người: đang trên lưới trước, rồi cấp cao trước, rồi thứ tự
 * danh sách (sắp ổn định); lấy tối đa `limit` và số ô trống có thể dùng. `front` vào tuyến trước
 * theo cột giữa-trái-phải, `back` vào tuyến sau theo cột giữa-trái-phải; hàng đầy thì tràn sang
 * hàng kia; bỏ qua ô bị chặn.
 */
export function autoArrange(
  candidates: readonly ArrangeCandidate[],
  current: readonly (string | null)[],
  rules: Rules,
): Team {
  const onGrid = new Set<string>();
  for (const slot of ALL_SLOTS) {
    const id = current[slot];
    if (id != null) onGrid.add(id);
  }
  const unique: ArrangeCandidate[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    unique.push(c);
  }
  const ranked = unique
    .map((c, index) => ({ c, index }))
    .sort((a, b) => {
      const ga = onGrid.has(a.c.id) ? 0 : 1;
      const gb = onGrid.has(b.c.id) ? 0 : 1;
      if (ga !== gb) return ga - gb;
      if (a.c.level !== b.c.level) return b.c.level - a.c.level;
      return a.index - b.index;
    })
    .map((x) => x.c);

  const free = (order: readonly Slot[]): Slot[] => order.filter((s) => s !== rules.blocked);
  const frontFree = free(FRONT_ORDER);
  const backFree = free(BACK_ORDER);
  const capacity = Math.min(rules.limit, frontFree.length + backFree.length);

  const next = emptySlots();
  for (const c of ranked.slice(0, Math.max(0, capacity))) {
    const primary = c.recommendedRow === 'front' ? frontFree : backFree;
    const overflow = c.recommendedRow === 'front' ? backFree : frontFree;
    const target = primary.length > 0 ? primary.shift() : overflow.shift();
    if (target !== undefined) next[target] = c.id;
  }
  return next;
}

// ── Che chắn & vùng chịu đòn ───────────────────────────────────────────────────────
function occupied(slots: readonly (string | null)[], slot: Slot, blocked: Slot | null): boolean {
  return slots[slot] != null || slot === blocked;
}

/** Ô tuyến sau CÓ người mà ô tuyến trước cùng cột có người (nhân vật hoặc thiết bị). */
export function coveredSlots(slots: readonly (string | null)[], blocked: Slot | null): Slot[] {
  return BACK_SLOTS.filter(
    (slot) => slots[slot] != null && occupied(slots, (slot - 3) as Slot, blocked),
  );
}

export type ThreatKind = 'column' | 'row' | 'rowPierce' | 'pierce' | 'all';
export const THREAT_KINDS: readonly ThreatKind[] = ['column', 'row', 'rowPierce', 'pierce', 'all'];

export function threatKindOf(skill: Pick<SkillDef, 'kind' | 'targeting'>): ThreatKind | null {
  if (skill.kind === 'passive') return null;
  const targeting = skill.targeting;
  if (!targeting || targeting.side !== 'enemy') return null;
  switch (targeting.shape) {
    case 'column':
      return 'column';
    case 'row':
      return targeting.pierce ? 'rowPierce' : 'row';
    case 'single':
      return targeting.pierce ? 'pierce' : null;
    case 'all':
      return 'all';
    default:
      return null;
  }
}

export interface ThreatInfo {
  kind: ThreatKind;
  /** defId của các đơn vị địch có đòn thuộc loại này (theo thứ tự đầu vào, không trùng). */
  unitIds: string[];
}

/** Các loại đòn nhắm phe ta mà đội địch có; thứ tự cố định theo `THREAT_KINDS`. */
export function threatKinds(
  units: readonly { id: string; skills: readonly Pick<SkillDef, 'kind' | 'targeting'>[] }[],
): ThreatInfo[] {
  const byKind = new Map<ThreatKind, string[]>();
  for (const unit of units) {
    for (const skill of unit.skills) {
      const kind = threatKindOf(skill);
      if (kind === null) continue;
      const ids = byKind.get(kind) ?? [];
      if (!ids.includes(unit.id)) ids.push(unit.id);
      byKind.set(kind, ids);
    }
  }
  return THREAT_KINDS.filter((k) => byKind.has(k)).map((kind) => ({
    kind,
    unitIds: byKind.get(kind) ?? [],
  }));
}

/**
 * Các ô để SOI trên lưới cho loại đòn này (thiết bị ở ô bị chặn cũng tính là "có người").
 * Lưu ý `column`: theo luật, đòn cột trúng MỌI đơn vị của cột được chọn (cả người đứng một mình);
 * hàm này chỉ tô những cột đứng CHỒNG (có người ở cả hai tuyến) — nơi một đòn trúng hai người.
 */
export function threatSlots(
  kind: ThreatKind,
  slots: readonly (string | null)[],
  blocked: Slot | null,
): Slot[] {
  const occ = (slot: Slot): boolean => occupied(slots, slot, blocked);
  switch (kind) {
    case 'column': // chỉ các cột đứng chồng, xem chú thích trên
      return ALL_SLOTS.filter((slot) => {
        const col = (slot % 3) as Slot;
        return occ(slot) && occ(col) && occ((col + 3) as Slot);
      });
    case 'row': {
      const front = FRONT_SLOTS.filter(occ);
      return front.length > 0 ? front : BACK_SLOTS.filter(occ);
    }
    case 'rowPierce':
    case 'all':
      return ALL_SLOTS.filter(occ);
    case 'pierce':
      return coveredSlots(slots, blocked);
  }
}

// ── Ngữ cảnh theo route ─────────────────────────────────────────────────────────────
export interface ContextContent {
  catalog: { balance: { campaign: { maxAllyUnits: number }; arena: { maxAllyUnits: number } } };
  stages: Record<string, StageDef | undefined>;
  challenges: Record<string, ChallengeDef | undefined>;
  bots: Record<string, ArenaBotDef | undefined>;
}

export interface ContextView {
  derived: {
    unlockedStageIds: readonly string[];
    unlockedChallengeIds: readonly string[];
    arenaUnlocked: boolean;
  };
}

export interface EnemyUnit {
  /** enemyId (stage/challenge) hoặc heroId (arena). */
  defId: string;
  slot: Slot;
  level: number;
}

export interface FormationContext {
  mode: BattleMode;
  contentId: string;
  /** Loại đội hình để lưu; null = chỉ giữ cục bộ (thử thách). */
  kind: FormationKind | null;
  limit: number;
  nameKey: string;
  /** Chỉ có ở mode `stage`. */
  stage: StageDef | null;
  waves: number;
  enemyUnits: EnemyUnit[];
  enemyPolicy: PolicyId | null;
  recommendedLevel: number | null;
  locked: boolean;
  /** Thiết bị phe ta chiếm sẵn một ô (thử thách bảo vệ). */
  device: { enemyId: string; slot: Slot; level: number } | null;
  blocked: Slot | null;
  back: Route;
}

export function resolveContext(
  mode: BattleMode,
  contentId: string,
  content: ContextContent,
  view: ContextView,
): FormationContext | null {
  if (mode === 'stage') {
    const stage = content.stages[contentId];
    if (!stage) return null;
    return {
      mode,
      contentId,
      kind: 'campaign',
      limit: content.catalog.balance.campaign.maxAllyUnits,
      nameKey: stage.nameKey,
      stage,
      waves: stage.waves.length,
      enemyUnits: (stage.waves[0] ?? []).map((p) => ({ defId: p.enemyId, slot: p.slot, level: p.level })),
      enemyPolicy: stage.enemyPolicy ?? null,
      recommendedLevel: stage.recommendedLevel,
      locked: !view.derived.unlockedStageIds.includes(contentId),
      device: null,
      blocked: null,
      back: { name: 'campaign', stageId: contentId },
    };
  }
  if (mode === 'challenge') {
    const challenge = content.challenges[contentId];
    if (!challenge) return null;
    const device =
      challenge.device && challenge.device.enemyId
        ? { enemyId: challenge.device.enemyId, slot: challenge.device.slot, level: challenge.device.level }
        : null;
    return {
      mode,
      contentId,
      kind: null,
      limit: challenge.maxAllyUnits,
      nameKey: challenge.nameKey,
      stage: null,
      waves: challenge.waves.length,
      enemyUnits: (challenge.waves[0] ?? []).map((p) => ({ defId: p.enemyId, slot: p.slot, level: p.level })),
      enemyPolicy: challenge.enemyPolicy ?? null,
      recommendedLevel: challenge.recommendedLevel,
      locked: !view.derived.unlockedChallengeIds.includes(contentId),
      device,
      blocked: device ? device.slot : null,
      back: { name: 'contracts' },
    };
  }
  const bot = content.bots[contentId];
  if (!bot) return null;
  return {
    mode,
    contentId,
    kind: 'arena',
    limit: content.catalog.balance.arena.maxAllyUnits,
    nameKey: bot.nameKey,
    stage: null,
    waves: 1,
    enemyUnits: bot.team.map((m) => ({ defId: m.heroId, slot: m.slot, level: m.level })),
    enemyPolicy: bot.policy,
    recommendedLevel: null,
    locked: !view.derived.arenaUnlocked,
    device: null,
    blocked: null,
    back: { name: 'arena' },
  };
}

// ── Máy trạng thái chạm-chọn ────────────────────────────────────────────────────────
export type Selection = { type: 'slot'; slot: Slot } | { type: 'bench'; heroId: string } | null;
export type TapTarget = { type: 'slot'; slot: Slot } | { type: 'bench'; heroId: string };

export interface TapState {
  slots: Team;
  selection: Selection;
}

export type TapMessageCode =
  | 'selectedHero'
  | 'selectedSlot'
  | 'selectedEmpty'
  | 'deselected'
  | 'placed'
  | 'replaced'
  | 'moved'
  | 'swapped'
  | 'limit'
  | 'blocked';

export interface TapMessage {
  code: TapMessageCode;
  heroId?: string;
  otherHeroId?: string;
  slot?: Slot;
  limit?: number;
  /** true với `limit` / `blocked`: thao tác bị từ chối. */
  rejected?: boolean;
}

export interface TapResult extends TapState {
  changed: boolean;
  message: TapMessage | null;
}

function result(state: TapState, slots: Team, selection: Selection, message: TapMessage): TapResult {
  let changed = false;
  for (const slot of ALL_SLOTS) if (slots[slot] !== state.slots[slot]) changed = true;
  return { slots, selection, changed, message };
}

/**
 * Chạm-chọn-rồi-chạm-ô. Nhân vật dự bị ĐANG ở trên lưới = chạm vào ô của họ. Bị từ chối
 * (`limit`, `blocked`) → đội hình và lựa chọn giữ nguyên.
 */
export function applyTap(state: TapState, target: TapTarget, rules: Rules): TapResult {
  const { slots, selection } = state;

  if (target.type === 'bench') {
    const at = slotOfHero(slots, target.heroId);
    if (at !== null) {
      // Đang cầm một dự bị chưa xếp mà chạm thẻ người đã ở lưới: chỉ CHUYỂN lựa chọn sang ô của
      // người đó (muốn thay thì chạm ô trên lưới), tránh thay nhầm.
      if (selection?.type === 'bench') {
        return result(state, slots, { type: 'slot', slot: at }, {
          code: 'selectedSlot',
          heroId: target.heroId,
          slot: at,
        });
      }
      return applyTap(state, { type: 'slot', slot: at }, rules);
    }
    if (selection?.type === 'bench' && selection.heroId === target.heroId) {
      return result(state, slots, null, { code: 'deselected' });
    }
    if (selection?.type === 'slot') {
      // Đang chọn một ô: đặt nhân vật dự bị vào đó (ô trống → đặt; có người → thay).
      return placeInto(state, target.heroId, selection.slot, rules);
    }
    return result(state, slots, { type: 'bench', heroId: target.heroId }, {
      code: 'selectedHero',
      heroId: target.heroId,
    });
  }

  const slot = target.slot;
  if (rules.blocked === slot) {
    return result(state, slots, selection, { code: 'blocked', slot, rejected: true });
  }
  const here = slots[slot];

  if (selection === null) {
    const next: Selection = { type: 'slot', slot };
    return result(
      state,
      slots,
      next,
      here != null ? { code: 'selectedSlot', heroId: here, slot } : { code: 'selectedEmpty', slot },
    );
  }

  if (selection.type === 'bench') return placeInto(state, selection.heroId, slot, rules);

  // selection.type === 'slot'
  if (selection.slot === slot) return result(state, slots, null, { code: 'deselected' });
  const from = selection.slot;
  const mover = slots[from];
  if (mover != null) {
    const moved = moveSlot(slots, from, slot, { blocked: rules.blocked });
    return result(
      state,
      moved,
      null,
      here != null
        ? { code: 'swapped', heroId: mover, otherHeroId: here, slot }
        : { code: 'moved', heroId: mover, slot },
    );
  }
  // Đang chọn ô trống.
  if (here != null) {
    const moved = moveSlot(slots, slot, from, { blocked: rules.blocked });
    return result(state, moved, null, { code: 'moved', heroId: here, slot: from });
  }
  return result(state, slots, { type: 'slot', slot }, { code: 'selectedEmpty', slot });
}

function placeInto(state: TapState, heroId: string, slot: Slot, rules: Rules): TapResult {
  const before = state.slots[slot];
  const placed = placeHero(state.slots, heroId, slot, rules);
  if (!placed.ok) {
    return result(state, state.slots, state.selection, {
      code: placed.reason === 'limit' ? 'limit' : 'blocked',
      slot,
      limit: rules.limit,
      rejected: true,
    });
  }
  const wasPlaced = slotOfHero(state.slots, heroId) !== null;
  let message: TapMessage;
  if (before == null) {
    message = wasPlaced ? { code: 'moved', heroId, slot } : { code: 'placed', heroId, slot };
  } else if (before === heroId) {
    message = { code: 'deselected' };
  } else {
    message = wasPlaced
      ? { code: 'swapped', heroId, otherHeroId: before, slot }
      : { code: 'replaced', heroId, otherHeroId: before, slot };
  }
  return result(state, placed.slots, null, message);
}

// ── Chờ trận sau Xuất kích ─────────────────────────────────────────────────────────
export interface BattleSnapshotPrev {
  battleId: string | null;
  activeId: string | null;
}
export interface BattleSnapshotNow {
  battleId: string | null;
  hasReport: boolean;
  activeId: string | null;
}

/**
 * Đã thấy trận MỚI (khác trận lúc bấm Xuất kích) chưa? Trận cũ còn nằm trong store/hồ sơ
 * không được tính. Trận mới nhưng đã có báo cáo → `false` (xem `battleFinishedEarly`).
 */
export function battleArrived(prev: BattleSnapshotPrev, now: BattleSnapshotNow): boolean {
  const storeNew = now.battleId !== null && now.battleId !== prev.battleId && !now.hasReport;
  const profileNew = now.activeId != null && now.activeId !== prev.activeId;
  return storeNew || profileNew;
}

/** Trận MỚI đã kết thúc trước khi màn kịp thấy (store có trận mới kèm báo cáo). */
export function battleFinishedEarly(prev: BattleSnapshotPrev, now: BattleSnapshotNow): boolean {
  return now.battleId !== null && now.battleId !== prev.battleId && now.hasReport;
}

// ── Hàng đợi "chỉ bản mới nhất" ─────────────────────────────────────────────────────
export interface LatestQueue<T> {
  /** Gửi `value`; nếu đang có lệnh bay thì chỉ nhớ bản mới nhất, gửi sau khi lệnh trước xong. */
  push(value: T): void;
}

/**
 * Một lệnh bay tại một thời điểm. Khi lệnh xong: nếu có bản mới hơn (khác bản vừa gửi) → gửi bản đó
 * và BỎ QUA kết quả của lệnh cũ; nếu không → báo kết quả qua `onResult`. `send` không được ném
 * (nếu ném, hàng đợi vẫn chạy tiếp, kết quả bị bỏ).
 */
export function createLatestQueue<T, R>(
  send: (value: T) => Promise<R>,
  onResult: (result: R, value: T) => void,
  equals: (a: T, b: T) => boolean = Object.is,
): LatestQueue<T> {
  let inFlight = false;
  let pending: { value: T } | null = null;

  const run = (value: T): void => {
    inFlight = true;
    const settle = (result: { ok: true; r: R } | { ok: false }): void => {
      const next = pending;
      pending = null;
      if (next !== null && !equals(next.value, value)) {
        run(next.value);
        return;
      }
      inFlight = false;
      if (result.ok) onResult(result.r, value);
    };
    let promise: Promise<R>;
    try {
      promise = send(value);
    } catch {
      settle({ ok: false });
      return;
    }
    void promise.then(
      (r) => settle({ ok: true, r }),
      () => settle({ ok: false }),
    );
  };

  return {
    push(value) {
      if (inFlight) {
        pending = { value };
        return;
      }
      run(value);
    },
  };
}
