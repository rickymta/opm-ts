/**
 * Huấn luyện viên hướng dẫn trận đầu (thuần, không phụ thuộc React).
 * Chỉ ĐỌC dữ liệu server (`view.options`, cờ `covered`, `upcoming`, nhật ký); không tự tính luật.
 * Lời khuyên, không chặn thao tác: mọi bước tiến/nhảy theo cùng một phép suy ra.
 */
import type { BattleView, SkillOptionView } from '../../../contracts/api';
import type { SkillKind, Slot } from '../../../contracts/battle';
import type { TutorialStep } from '../../../contracts/profile';
import type { MentorId } from '../../../state/mentor';
import type { BattleScene, LogEntry, UnitDirectoryEntry } from '../../../state/types';
import { findOption, selectedSkillId, type SelectionState } from './selection';

export type CoachStepId = 'basic' | 'cover' | 'skill' | 'upcoming';

/** Khoá lời thoại (không gồm người hướng dẫn); khoá đầy đủ là `coach.<mentorId>.<lineKey>`. */
export const COACH_LINE_KEYS = [
  'auto',
  'basic.pick',
  'basic.target',
  'basic.confirm',
  'cover',
  'skill.ready',
  'skill.target',
  'skill.confirm',
  'skill.charge',
  'skill.keep',
  'upcoming',
] as const;
export type CoachLineKey = (typeof COACH_LINE_KEYS)[number];

export function coachLineKey(mentorId: MentorId, line: CoachLineKey): string {
  return `coach.${mentorId}.${line}`;
}

export interface CoachInput {
  /** Người hướng dẫn theo phe ĐÃ LƯU trên server (`mentorIdFor(profile)`). */
  mentorId: MentorId;
  /** `profile.tutorial`. */
  tutorial: TutorialStep;
  /** Trận hiện tại là màn hướng dẫn (stage có `tutorial === true`). */
  tutorialStage: boolean;
  /** Người chơi đã bấm "Bỏ qua hướng dẫn" cho trận này. */
  dismissed: boolean;
  /** `prefs.settings.autoBattle`. */
  auto: boolean;
  view: BattleView | null;
  scene: BattleScene | null;
  log: readonly LogEntry[];
  directory: Readonly<Record<string, UnitDirectoryEntry>>;
  /** Đang phát hoạt ảnh / chờ server / không phải quyết định của phe ta. */
  waiting: boolean;
  selection: SelectionState;
  /** Loại kỹ năng theo id (từ ContentIndex). */
  skillKind: (skillId: string) => SkillKind | undefined;
  startEnergy: number;
  coverAck: boolean;
  upcomingAck: boolean;
}

export interface CoachHighlight {
  /** Nút kỹ năng cần chỉ. */
  skillId: string | null;
  /** Ô địch cần chỉ (slot). */
  enemyCells: readonly Slot[];
  /** Ô phe ta cần chỉ (slot). */
  allyCells: readonly Slot[];
  confirm: boolean;
  energy: boolean;
  upcoming: boolean;
}

export interface CoachStep {
  /** 1..4 */
  n: 1 | 2 | 3 | 4;
  id: CoachStepId;
  /** Người hướng dẫn nói bước này. */
  mentorId: MentorId;
  /** Khoá lời thoại của người hướng dẫn đó: `coach.<mentorId>.<lineKey>`. */
  textKey: string;
  /** (params số trong `params`, tên nội dung trong `names`). */
  params: Record<string, number>;
  /** Tham số là KHOÁ nội dung (nameKey) — UI dịch bằng `t()` rồi truyền vào `textKey`. */
  names: Record<string, string>;
  needsAck: boolean;
  /** Đang chờ (hoạt ảnh/server/không tới lượt ta): giữ lời thoại, bỏ chỉ dẫn. */
  waiting: boolean;
  /** Auto đang chơi hộ: UI thu về một dòng. */
  collapsed: boolean;
  highlight: CoachHighlight;
  /** Bước `cover` không còn đơn vị bị che: UI tự ghi nhận đã hiểu. */
  autoAckCover: boolean;
}

const NO_HIGHLIGHT: CoachHighlight = { skillId: null, enemyCells: [], allyCells: [], confirm: false, energy: false, upcoming: false };
const FRONT_MAX_SLOT = 2;

function allySide(uid: string, scene: BattleScene | null, directory: CoachInput['directory']): boolean {
  const dir = directory[uid];
  if (dir) return dir.side === 'ally';
  return scene?.units.find((u) => u.uid === uid)?.side === 'ally';
}

export interface CoachProgress {
  basicDone: boolean;
  activeDone: boolean;
}

/** Tiến độ suy từ nhật ký; log rỗng sau khi tải lại → suy từ view (thận trọng). */
export function deriveProgress(input: Pick<CoachInput, 'log' | 'directory' | 'scene' | 'view' | 'startEnergy'>): CoachProgress {
  let basicDone = false;
  let activeDone = false;
  let anyAllyUse = false;
  for (const entry of input.log) {
    const ev = entry.event;
    if (ev.type !== 'skillUsed' || !allySide(ev.uid, input.scene, input.directory)) continue;
    anyAllyUse = true;
    if (ev.kind === 'basic') basicDone = true;
    if (ev.kind === 'active') activeDone = true;
  }
  if (!basicDone && !anyAllyUse && input.view) {
    const energy = input.view.energy?.ally ?? input.startEnergy;
    if (input.view.round > 1 || energy !== input.startEnergy) basicDone = true;
  }
  if (activeDone) basicDone = true;
  return { basicDone, activeDone };
}

/** Ô địch tuyến trước (slot 0–2) trong các đích hợp lệ; nếu không còn thì mọi ô đích địch. */
export function frontRowTargets(option: SkillOptionView | undefined): Slot[] {
  if (!option) return [];
  const slots = new Set<Slot>();
  const all = new Set<Slot>();
  for (const tg of option.targets) {
    if (tg.side !== 'enemy') continue;
    for (const s of tg.slots) {
      all.add(s);
      if (s <= FRONT_MAX_SLOT) slots.add(s);
    }
  }
  return [...(slots.size > 0 ? slots : all)].sort((a, b) => a - b);
}

function enemyTargetSlots(option: SkillOptionView | undefined): Slot[] {
  if (!option) return [];
  const slots = new Set<Slot>();
  for (const tg of option.targets) if (tg.side === 'enemy') for (const s of tg.slots) slots.add(s);
  return [...slots].sort((a, b) => a - b);
}

function base(n: CoachStep['n'], id: CoachStepId, line: CoachLineKey, input: CoachInput, extra: Partial<CoachStep> = {}): CoachStep {
  return {
    n,
    id,
    mentorId: input.mentorId,
    textKey: coachLineKey(input.mentorId, line),
    params: {},
    names: {},
    needsAck: false,
    waiting: input.waiting,
    collapsed: input.auto,
    highlight: NO_HIGHLIGHT,
    autoAckCover: false,
    ...extra,
  };
}

function lit(input: CoachInput, h: Partial<CoachHighlight>): CoachHighlight {
  if (input.waiting || input.auto) return NO_HIGHLIGHT;
  return { ...NO_HIGHLIGHT, ...h };
}

/** Bước 1: đòn thường vào tuyến trước. */
function basicStep(input: CoachInput, options: readonly SkillOptionView[]): CoachStep {
  const basic = options.find((o) => input.skillKind(o.skillId) === 'basic');
  const chosenId = selectedSkillId(input.selection);
  const onBasic = !!basic && chosenId === basic.skillId;
  if (onBasic && input.selection.phase === 'pending') {
    return base(1, 'basic', 'basic.confirm', input, { highlight: lit(input, { confirm: true }) });
  }
  if (onBasic && input.selection.phase === 'targeting') {
    return base(1, 'basic', 'basic.target', input, { highlight: lit(input, { enemyCells: frontRowTargets(basic) }) });
  }
  return base(1, 'basic', 'basic.pick', input, { highlight: lit(input, { skillId: basic && basic.usable ? basic.skillId : null }) });
}

/** Bước 3: dùng kỹ năng tốn điện. */
function skillStep(input: CoachInput, options: readonly SkillOptionView[]): CoachStep {
  const actives = options.filter((o) => input.skillKind(o.skillId) === 'active');
  const usable = actives.find((o) => o.usable);
  if (usable) {
    const names = { skill: usable.skillId };
    const chosenId = selectedSkillId(input.selection);
    if (chosenId === usable.skillId && input.selection.phase === 'pending') {
      return base(3, 'skill', 'skill.confirm', input, { names, highlight: lit(input, { confirm: true }) });
    }
    if (chosenId === usable.skillId && input.selection.phase === 'targeting') {
      const opt = findOption(options, usable.skillId);
      return base(3, 'skill', 'skill.target', input, { names, highlight: lit(input, { enemyCells: enemyTargetSlots(opt) }) });
    }
    return base(3, 'skill', 'skill.ready', input, { names, highlight: lit(input, { skillId: usable.skillId }) });
  }
  const short = actives.filter((o) => o.lockReason === 'notEnoughEnergy' && o.energyShort > 0);
  if (short.length > 0) {
    const best = short.reduce((a, b) => (b.energyShort < a.energyShort ? b : a));
    return base(3, 'skill', 'skill.charge', input, {
      params: { n: best.energyShort },
      names: { skill: best.skillId },
      highlight: lit(input, { energy: true }),
    });
  }
  return base(3, 'skill', 'skill.keep', input);
}

/** Chọn bước hiện tại; null = không hiện (không áp dụng, đã bỏ qua hoặc đã xong). */
export function pickCoachStep(input: CoachInput): CoachStep | null {
  if (input.tutorial !== 'battle' || !input.tutorialStage || input.dismissed) return null;
  const { view, scene } = input;
  if (!view || !scene || view.phase === 'ended') return null;
  const options = view.options ?? [];
  const progress = deriveProgress(input);

  if (!progress.basicDone) return basicStep(input, options);

  if (!progress.activeDone && !input.coverAck) {
    const covered = scene.units
      .filter((u) => u.side === 'enemy' && u.alive && u.covered)
      .sort((a, b) => a.slot - b.slot)[0];
    if (covered) {
      return base(2, 'cover', 'cover', input, {
        names: { unit: covered.nameKey },
        needsAck: true,
        highlight: lit(input, { enemyCells: [covered.slot] }),
      });
    }
    // không còn ai bị che → coi như đã hiểu và đi tiếp bước 3 (UI ghi cờ)
    const next = skillStep(input, options);
    return { ...next, autoAckCover: true };
  }

  if (!progress.activeDone) return skillStep(input, options);

  if (!input.upcomingAck) {
    return base(4, 'upcoming', 'upcoming', input, { needsAck: true, highlight: lit(input, { upcoming: true }) });
  }
  return null;
}
