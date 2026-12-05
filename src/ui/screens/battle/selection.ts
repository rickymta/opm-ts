/**
 * Máy trạng thái chọn hành động (thuần, không phụ thuộc React).
 * idle → targeting (đã chọn kỹ năng, chọn đích) → pending (đã chọn đích, chờ xác nhận) → gửi.
 * Mọi đích/vùng đều lấy từ `SkillOptionView.targets` do server tính; ở đây chỉ ánh xạ ô → lựa chọn.
 */
import type { SkillOptionView, TargetOptionView } from '../../../contracts/api';
import type { Side, Slot } from '../../../contracts/battle';

export type SelectionState =
  | { phase: 'idle' }
  | { phase: 'targeting'; skillId: string }
  /** `target` = chỉ số trong `option.targets`; `direct` = nhảy thẳng tới pending (không qua targeting). */
  | { phase: 'pending'; skillId: string; target: number; direct: boolean };

export const IDLE: SelectionState = { phase: 'idle' };

export type SelectionAction =
  | { type: 'selectSkill'; skillId: string }
  | { type: 'activateCell'; side: Side; slot: Slot }
  | { type: 'confirm' }
  | { type: 'cancel' }
  | { type: 'reset' };

export interface SendPayload {
  skillId: string;
  anchor: Slot | null;
}

export interface ReduceResult {
  state: SelectionState;
  /** Khác null khi cần gửi hành động. */
  send: SendPayload | null;
}

export function findOption(options: readonly SkillOptionView[], skillId: string): SkillOptionView | undefined {
  return options.find((o) => o.skillId === skillId);
}

/** Ô (side, slot) thuộc lựa chọn đích nào (bên đúng + `slots` chứa ô). -1 nếu không. */
export function targetIndexForCell(option: SkillOptionView | undefined, side: Side, slot: Slot): number {
  if (!option) return -1;
  return option.targets.findIndex((tg) => tg.side === side && tg.slots.includes(slot));
}

/** Đích đang chọn (pending), nếu có. */
export function selectedTarget(state: SelectionState, options: readonly SkillOptionView[]): TargetOptionView | null {
  if (state.phase !== 'pending') return null;
  return findOption(options, state.skillId)?.targets[state.target] ?? null;
}

/** Kỹ năng đang được chọn (targeting hoặc pending). */
export function selectedSkillId(state: SelectionState): string | null {
  return state.phase === 'idle' ? null : state.skillId;
}

/** Có nhảy thẳng tới pending không: đúng một lựa chọn đích, hoặc mọi neo đều null (all/self). */
function isDirect(option: SkillOptionView): boolean {
  return option.targets.length === 1 || (option.targets.length > 0 && option.targets.every((tg) => tg.anchor === null));
}

/** Nếu lựa chọn hiện tại không còn hợp lệ so với `options` mới → về idle. */
export function sanitizeSelection(state: SelectionState, options: readonly SkillOptionView[]): SelectionState {
  if (state.phase === 'idle') return state;
  const opt = findOption(options, state.skillId);
  if (!opt || !opt.usable) return IDLE;
  if (state.phase === 'pending' && !opt.targets[state.target]) return IDLE;
  return state;
}

export function reduceSelection(
  state: SelectionState,
  action: SelectionAction,
  options: readonly SkillOptionView[],
): ReduceResult {
  const keep: ReduceResult = { state, send: null };
  switch (action.type) {
    case 'reset':
      return { state: IDLE, send: null };

    case 'selectSkill': {
      const opt = findOption(options, action.skillId);
      if (!opt || !opt.usable || opt.targets.length === 0) return keep;
      // bấm lại đúng kỹ năng đang ở bước chọn đích → bỏ chọn; đang pending thì giữ nguyên (tránh gửi nhầm do bấm đúp)
      if (state.phase === 'targeting' && state.skillId === action.skillId) return { state: IDLE, send: null };
      if (state.phase === 'pending' && state.skillId === action.skillId) return keep;
      if (isDirect(opt)) return { state: { phase: 'pending', skillId: opt.skillId, target: 0, direct: true }, send: null };
      return { state: { phase: 'targeting', skillId: opt.skillId }, send: null };
    }

    case 'activateCell': {
      if (state.phase === 'idle') return keep;
      const opt = findOption(options, state.skillId);
      const idx = targetIndexForCell(opt, action.side, action.slot);
      if (!opt || idx < 0) return keep;
      if (state.phase === 'pending' && state.target === idx) {
        return { state: IDLE, send: { skillId: opt.skillId, anchor: opt.targets[idx].anchor } };
      }
      return { state: { phase: 'pending', skillId: opt.skillId, target: idx, direct: false }, send: null };
    }

    case 'confirm': {
      if (state.phase !== 'pending') return keep;
      const opt = findOption(options, state.skillId);
      const tg = opt?.targets[state.target];
      if (!opt || !tg) return { state: IDLE, send: null };
      return { state: IDLE, send: { skillId: opt.skillId, anchor: tg.anchor } };
    }

    case 'cancel': {
      if (state.phase === 'pending') {
        return state.direct ? { state: IDLE, send: null } : { state: { phase: 'targeting', skillId: state.skillId }, send: null };
      }
      if (state.phase === 'targeting') return { state: IDLE, send: null };
      return keep;
    }
  }
}
