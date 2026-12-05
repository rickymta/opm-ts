import { describe, expect, it } from 'vitest';
import type { SkillOptionView, TargetOptionView } from '../../../contracts/api';
import type { Side, Slot } from '../../../contracts/battle';
import {
  IDLE,
  reduceSelection,
  sanitizeSelection,
  selectedTarget,
  targetIndexForCell,
  type SelectionAction,
  type SelectionState,
} from './selection';

function mkTarget(anchor: Slot | null, side: Side, slots: Slot[]): TargetOptionView {
  return {
    anchor,
    side,
    slots,
    uids: slots.map((s) => `${side[0]}${s}`),
    preview: { ok: true, lockReason: null, entries: [], energyAfter: 3 },
  };
}

function mkOption(skillId: string, targets: TargetOptionView[], usable = true): SkillOptionView {
  return {
    skillId,
    usable,
    lockReason: usable ? null : 'notEnoughEnergy',
    cooldownRemaining: 0,
    energyShort: usable ? 0 : 1,
    targets,
  };
}

const single = mkOption('basic', [mkTarget(0, 'enemy', [0]), mkTarget(1, 'enemy', [1]), mkTarget(3, 'enemy', [3])]);
const column = mkOption('col', [mkTarget(0, 'enemy', [0, 3]), mkTarget(1, 'enemy', [1]), mkTarget(2, 'enemy', [5])]);
const row = mkOption('row', [mkTarget(0, 'enemy', [0, 1, 2]), mkTarget(3, 'enemy', [3, 4])]);
const all = mkOption('all', [mkTarget(null, 'enemy', [0, 1, 3])]);
const self = mkOption('self', [mkTarget(null, 'ally', [4])]);
const oneTarget = mkOption('one', [mkTarget(2, 'enemy', [2])]);
const locked = mkOption('locked', [mkTarget(0, 'enemy', [0])], false);
const options = [single, column, row, all, self, oneTarget, locked];

function run(state: SelectionState, ...actions: SelectionAction[]): { state: SelectionState; sends: Array<{ skillId: string; anchor: Slot | null }> } {
  const sends: Array<{ skillId: string; anchor: Slot | null }> = [];
  let s = state;
  for (const a of actions) {
    const r = reduceSelection(s, a, options);
    s = r.state;
    if (r.send) sends.push(r.send);
  }
  return { state: s, sends };
}

describe('selection: luồng chọn kỹ năng → đích → xác nhận', () => {
  it('chọn kỹ năng nhiều đích → targeting', () => {
    const { state } = run(IDLE, { type: 'selectSkill', skillId: 'basic' });
    expect(state).toEqual({ phase: 'targeting', skillId: 'basic' });
  });

  it('chọn đích → pending → kích hoạt lại cùng đích → gửi đúng neo', () => {
    const r = run(
      IDLE,
      { type: 'selectSkill', skillId: 'basic' },
      { type: 'activateCell', side: 'enemy', slot: 1 },
    );
    expect(r.state).toEqual({ phase: 'pending', skillId: 'basic', target: 1, direct: false });
    expect(r.sends).toEqual([]);
    const r2 = run(r.state, { type: 'activateCell', side: 'enemy', slot: 1 });
    expect(r2.sends).toEqual([{ skillId: 'basic', anchor: 1 }]);
    expect(r2.state).toEqual(IDLE);
  });

  it('Confirm gửi đúng payload; gửi lần hai (đã idle) không gửi nữa', () => {
    const r = run(
      IDLE,
      { type: 'selectSkill', skillId: 'basic' },
      { type: 'activateCell', side: 'enemy', slot: 3 },
      { type: 'confirm' },
      { type: 'confirm' },
    );
    expect(r.sends).toEqual([{ skillId: 'basic', anchor: 3 }]);
  });

  it('đổi sang đích khác khi đang pending', () => {
    const r = run(
      IDLE,
      { type: 'selectSkill', skillId: 'basic' },
      { type: 'activateCell', side: 'enemy', slot: 0 },
      { type: 'activateCell', side: 'enemy', slot: 3 },
    );
    expect(r.state).toEqual({ phase: 'pending', skillId: 'basic', target: 2, direct: false });
    expect(r.sends).toEqual([]);
  });

  it('ô không thuộc đích hợp lệ (sai phe / không có trong slots) bị bỏ qua', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'basic' }, { type: 'activateCell', side: 'ally', slot: 0 }, { type: 'activateCell', side: 'enemy', slot: 5 });
    expect(r.state).toEqual({ phase: 'targeting', skillId: 'basic' });
  });

  it('kỹ năng all/self và kỹ năng đúng một đích nhảy thẳng tới pending', () => {
    for (const id of ['all', 'self', 'one']) {
      const { state } = run(IDLE, { type: 'selectSkill', skillId: id });
      expect(state).toEqual({ phase: 'pending', skillId: id, target: 0, direct: true });
    }
    const r = run(IDLE, { type: 'selectSkill', skillId: 'all' }, { type: 'confirm' });
    expect(r.sends).toEqual([{ skillId: 'all', anchor: null }]);
    const r2 = run(IDLE, { type: 'selectSkill', skillId: 'one' }, { type: 'confirm' });
    expect(r2.sends).toEqual([{ skillId: 'one', anchor: 2 }]);
  });

  it('bấm lại kỹ năng đang pending không gửi (chống bấm đúp)', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'all' }, { type: 'selectSkill', skillId: 'all' });
    expect(r.sends).toEqual([]);
    expect(r.state.phase).toBe('pending');
  });

  it('bấm lại kỹ năng ở bước chọn đích → bỏ chọn', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'basic' }, { type: 'selectSkill', skillId: 'basic' });
    expect(r.state).toEqual(IDLE);
  });

  it('Hủy lùi từng bước: pending → targeting → idle', () => {
    let r = run(IDLE, { type: 'selectSkill', skillId: 'basic' }, { type: 'activateCell', side: 'enemy', slot: 0 });
    r = run(r.state, { type: 'cancel' });
    expect(r.state).toEqual({ phase: 'targeting', skillId: 'basic' });
    r = run(r.state, { type: 'cancel' });
    expect(r.state).toEqual(IDLE);
    r = run(r.state, { type: 'cancel' });
    expect(r.state).toEqual(IDLE);
  });

  it('pending nhảy thẳng: Hủy → idle', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'self' }, { type: 'cancel' });
    expect(r.state).toEqual(IDLE);
  });

  it('kỹ năng bị khoá hoặc không tồn tại không chọn được', () => {
    expect(run(IDLE, { type: 'selectSkill', skillId: 'locked' }).state).toEqual(IDLE);
    expect(run(IDLE, { type: 'selectSkill', skillId: 'nope' }).state).toEqual(IDLE);
  });

  it('idle: kích hoạt ô hay xác nhận đều không làm gì', () => {
    const r = run(IDLE, { type: 'activateCell', side: 'enemy', slot: 0 }, { type: 'confirm' });
    expect(r.state).toEqual(IDLE);
    expect(r.sends).toEqual([]);
  });

  it('reset (đổi seq / lượt / khoá) đưa về idle', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'basic' }, { type: 'activateCell', side: 'enemy', slot: 0 }, { type: 'reset' });
    expect(r.state).toEqual(IDLE);
  });

  it('chọn kỹ năng khác khi đang pending → chuyển kỹ năng', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'basic' }, { type: 'activateCell', side: 'enemy', slot: 0 }, { type: 'selectSkill', skillId: 'col' });
    expect(r.state).toEqual({ phase: 'targeting', skillId: 'col' });
  });
});

describe('selection: ánh xạ ô → lựa chọn đích', () => {
  it('cột: mọi slot trong vùng (cả hai tuyến) thuộc cùng một lựa chọn, neo = tuyến trước', () => {
    expect(targetIndexForCell(column, 'enemy', 0)).toBe(0);
    expect(targetIndexForCell(column, 'enemy', 3)).toBe(0);
    expect(targetIndexForCell(column, 'enemy', 1)).toBe(1);
    expect(targetIndexForCell(column, 'enemy', 5)).toBe(2);
    expect(targetIndexForCell(column, 'enemy', 4)).toBe(-1);
    expect(targetIndexForCell(column, 'ally', 0)).toBe(-1);
    const r = run(IDLE, { type: 'selectSkill', skillId: 'col' }, { type: 'activateCell', side: 'enemy', slot: 3 }, { type: 'activateCell', side: 'enemy', slot: 0 });
    expect(r.sends).toEqual([{ skillId: 'col', anchor: 0 }]);
  });

  it('hàng: ô bất kỳ trong hàng chọn cả hàng, neo 0 hoặc 3', () => {
    expect(targetIndexForCell(row, 'enemy', 2)).toBe(0);
    expect(targetIndexForCell(row, 'enemy', 4)).toBe(1);
    expect(targetIndexForCell(row, 'enemy', 5)).toBe(-1);
    const r = run(IDLE, { type: 'selectSkill', skillId: 'row' }, { type: 'activateCell', side: 'enemy', slot: 4 }, { type: 'confirm' });
    expect(r.sends).toEqual([{ skillId: 'row', anchor: 3 }]);
  });

  it('selectedTarget trả đích đang pending', () => {
    const r = run(IDLE, { type: 'selectSkill', skillId: 'row' }, { type: 'activateCell', side: 'enemy', slot: 1 });
    expect(selectedTarget(r.state, options)?.slots).toEqual([0, 1, 2]);
    expect(selectedTarget(IDLE, options)).toBeNull();
  });
});

describe('selection: sanitize', () => {
  it('kỹ năng không còn dùng được → idle; còn hợp lệ → giữ', () => {
    const st: SelectionState = { phase: 'targeting', skillId: 'basic' };
    expect(sanitizeSelection(st, options)).toBe(st);
    expect(sanitizeSelection(st, [mkOption('basic', [mkTarget(0, 'enemy', [0])], false)])).toEqual(IDLE);
    expect(sanitizeSelection(st, [])).toEqual(IDLE);
    const p: SelectionState = { phase: 'pending', skillId: 'basic', target: 2, direct: false };
    expect(sanitizeSelection(p, [mkOption('basic', [mkTarget(0, 'enemy', [0])])])).toEqual(IDLE);
  });
});
