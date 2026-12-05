import { describe, expect, it } from 'vitest';
import type { SkillDef, Slot } from '../../../../contracts/battle';
import type { ArenaBotDef, ChallengeDef, StageDef } from '../../../../contracts/content';
import {
  allyCellKind,
  applyTap,
  battleArrived,
  battleFinishedEarly,
  createLatestQueue,
  autoArrange,
  countUnits,
  coveredSlots,
  emptySlots,
  moveSlot,
  placeHero,
  removeAt,
  removeHero,
  resolveContext,
  sanitize,
  slotOfHero,
  threatKinds,
  threatSlots,
  toFormationSlots,
} from './logic';
import type { ContextContent, ContextView, Rules, Selection, Team } from './logic';

const slotsOf = (entries: Record<number, string>): Team => {
  const s = emptySlots();
  for (const [k, v] of Object.entries(entries)) s[Number(k) as Slot] = v;
  return s;
};
const R6: Rules = { limit: 6, blocked: null };

describe('placeHero / moveSlot / remove', () => {
  it('đặt vào ô trống, không sửa đầu vào', () => {
    const input = emptySlots();
    const r = placeHero(input, 'a', 1, R6);
    expect(r.ok).toBe(true);
    expect(r.slots[1]).toBe('a');
    expect(input).toEqual(emptySlots());
  });

  it('thay người ở ô đích (người cũ rời lưới)', () => {
    const r = placeHero(slotsOf({ 0: 'a' }), 'b', 0, R6);
    expect(r.ok).toBe(true);
    expect(r.slots[0]).toBe('b');
    expect(slotOfHero(r.slots, 'a')).toBeNull();
  });

  it('nhân vật đã ở ô khác → chuyển, không trùng', () => {
    const r = placeHero(slotsOf({ 0: 'a' }), 'a', 4, R6);
    expect(r.slots).toEqual(slotsOf({ 4: 'a' }));
  });

  it('nhân vật đã ở lưới vào ô có người → đổi chỗ', () => {
    const r = placeHero(slotsOf({ 0: 'a', 3: 'b' }), 'a', 3, R6);
    expect(r.slots).toEqual(slotsOf({ 0: 'b', 3: 'a' }));
  });

  it('đặt vào chính ô đang đứng → không đổi', () => {
    const r = placeHero(slotsOf({ 2: 'a' }), 'a', 2, R6);
    expect(r.ok).toBe(true);
    expect(r.slots).toEqual(slotsOf({ 2: 'a' }));
  });

  it('giới hạn 3: người mới vào ô trống bị từ chối, thay người vẫn được', () => {
    const full = slotsOf({ 0: 'a', 1: 'b', 2: 'c' });
    const rules: Rules = { limit: 3, blocked: null };
    const denied = placeHero(full, 'd', 4, rules);
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.reason).toBe('limit');
    expect(denied.slots).toEqual(full);
    const replaced = placeHero(full, 'd', 1, rules);
    expect(replaced.ok).toBe(true);
    expect(replaced.slots[1]).toBe('d');
    // đang ở lưới thì chuyển sang ô trống vẫn được dù đã đủ
    const moved = placeHero(full, 'a', 5, rules);
    expect(moved.ok).toBe(true);
    expect(countUnits(moved.slots)).toBe(3);
  });

  it('giới hạn 6 và giới hạn tuỳ ý (maxAllyUnits = 2)', () => {
    let s = emptySlots();
    for (const [i, id] of ['a', 'b', 'c', 'd', 'e', 'f'].entries()) {
      const r = placeHero(s, id, i as Slot, R6);
      expect(r.ok).toBe(true);
      s = r.slots;
    }
    expect(countUnits(s)).toBe(6);
    const r2 = placeHero(slotsOf({ 0: 'a', 1: 'b' }), 'c', 2, { limit: 2, blocked: null });
    expect(r2.ok).toBe(false);
  });

  it('ô bị chặn: không đặt được, không chuyển/đổi vào được', () => {
    const rules: Rules = { limit: 3, blocked: 4 };
    const r = placeHero(slotsOf({ 0: 'a' }), 'b', 4, rules);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('blocked');
    const r2 = placeHero(slotsOf({ 0: 'a' }), 'a', 4, rules);
    expect(r2.ok).toBe(false);
    expect(moveSlot(slotsOf({ 0: 'a' }), 0, 4, { blocked: 4 })).toEqual(slotsOf({ 0: 'a' }));
    expect(moveSlot(slotsOf({ 0: 'a' }), 4, 0, { blocked: 4 })).toEqual(slotsOf({ 0: 'a' }));
  });

  it('moveSlot đổi chỗ / chuyển sang ô trống / cùng ô', () => {
    const base = slotsOf({ 0: 'a', 1: 'b' });
    expect(moveSlot(base, 0, 1, { blocked: null })).toEqual(slotsOf({ 0: 'b', 1: 'a' }));
    expect(moveSlot(base, 0, 5, { blocked: null })).toEqual(slotsOf({ 1: 'b', 5: 'a' }));
    expect(moveSlot(base, 2, 0, { blocked: null })).toEqual(slotsOf({ 2: 'a', 1: 'b' }));
    expect(moveSlot(base, 0, 0, { blocked: null })).toEqual(base);
    expect(base).toEqual(slotsOf({ 0: 'a', 1: 'b' }));
  });

  it('removeAt / removeHero không sửa đầu vào', () => {
    const base = slotsOf({ 0: 'a', 3: 'b' });
    expect(removeAt(base, 0)).toEqual(slotsOf({ 3: 'b' }));
    expect(removeHero(base, 'b')).toEqual(slotsOf({ 0: 'a' }));
    expect(removeHero(base, 'zzz')).toEqual(base);
    expect(base).toEqual(slotsOf({ 0: 'a', 3: 'b' }));
  });
});

describe('toFormationSlots', () => {
  it('giữ HeroId hợp lệ, id lạ → null', () => {
    expect(toFormationSlots(['de_chan', 'zzz', null, 'tia_noi', null, null])).toEqual([
      'de_chan',
      null,
      null,
      'tia_noi',
      null,
      null,
    ]);
  });
});

describe('sanitize', () => {
  it('bỏ nhân vật chưa sở hữu và trùng', () => {
    const r = sanitize(slotsOf({ 0: 'a', 1: 'x', 2: 'a', 3: 'b' }), ['a', 'b'], R6);
    expect(r).toEqual(slotsOf({ 0: 'a', 3: 'b' }));
  });

  it('bỏ người ở ô bị chặn', () => {
    const r = sanitize(slotsOf({ 0: 'a', 4: 'b' }), ['a', 'b'], { limit: 3, blocked: 4 });
    expect(r).toEqual(slotsOf({ 0: 'a' }));
  });

  it('cắt cho ≤ giới hạn: tuyến trước trước, slot nhỏ trước', () => {
    const r = sanitize(slotsOf({ 0: 'a', 2: 'c', 3: 'd', 4: 'e', 5: 'f' }), ['a', 'c', 'd', 'e', 'f'], {
      limit: 3,
      blocked: null,
    });
    expect(r).toEqual(slotsOf({ 0: 'a', 2: 'c', 3: 'd' }));
  });

  it('không sửa đầu vào', () => {
    const input = slotsOf({ 0: 'x' });
    sanitize(input, [], R6);
    expect(input).toEqual(slotsOf({ 0: 'x' }));
  });
});

describe('autoArrange', () => {
  const c = (id: string, level: number, row: 'front' | 'back') => ({ id, level, recommendedRow: row });

  it('front vào tuyến trước theo cột giữa-trái-phải, back vào tuyến sau [4,3,5]', () => {
    const r = autoArrange(
      [c('f1', 5, 'front'), c('f2', 4, 'front'), c('f3', 3, 'front'), c('b1', 2, 'back'), c('b2', 1, 'back')],
      emptySlots(),
      R6,
    );
    expect(r).toEqual(slotsOf({ 1: 'f1', 0: 'f2', 2: 'f3', 4: 'b1', 3: 'b2' }));
  });

  it('hàng đầy thì tràn sang hàng kia', () => {
    const r = autoArrange(
      [c('f1', 9, 'front'), c('f2', 8, 'front'), c('f3', 7, 'front'), c('f4', 6, 'front')],
      emptySlots(),
      R6,
    );
    expect(r).toEqual(slotsOf({ 1: 'f1', 0: 'f2', 2: 'f3', 4: 'f4' }));
    const r2 = autoArrange(
      [c('b1', 9, 'back'), c('b2', 8, 'back'), c('b3', 7, 'back'), c('b4', 6, 'back')],
      emptySlots(),
      R6,
    );
    expect(r2).toEqual(slotsOf({ 4: 'b1', 3: 'b2', 5: 'b3', 1: 'b4' }));
  });

  it('ưu tiên giữ người đang trên lưới, rồi cấp cao, rồi thứ tự danh sách (giới hạn 3)', () => {
    const cands = [c('a', 9, 'front'), c('b', 8, 'front'), c('cc', 1, 'back'), c('d', 1, 'back')];
    const r = autoArrange(cands, slotsOf({ 5: 'cc' }), { limit: 3, blocked: null });
    expect(slotOfHero(r, 'cc')).not.toBeNull();
    expect(slotOfHero(r, 'a')).not.toBeNull();
    expect(slotOfHero(r, 'b')).not.toBeNull();
    expect(slotOfHero(r, 'd')).toBeNull();
    expect(countUnits(r)).toBe(3);
    // cùng cấp, không trên lưới → theo thứ tự danh sách
    const r2 = autoArrange([c('x', 1, 'front'), c('y', 1, 'front'), c('z', 1, 'front')], emptySlots(), {
      limit: 2,
      blocked: null,
    });
    expect(r2).toEqual(slotsOf({ 1: 'x', 0: 'y' }));
  });

  it('bỏ qua ô bị chặn', () => {
    const r = autoArrange([c('a', 3, 'back'), c('b', 2, 'back'), c('d', 1, 'back')], emptySlots(), {
      limit: 3,
      blocked: 4,
    });
    expect(r[4]).toBeNull();
    expect(r).toEqual(slotsOf({ 3: 'a', 5: 'b', 1: 'd' }));
  });

  it('không quá số ô khả dụng; không trùng; không sửa đầu vào', () => {
    const cands = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => c(id, 10 - i, 'front'));
    const current = slotsOf({ 0: 'a' });
    const r = autoArrange([...cands, c('a', 1, 'back')], current, { limit: 6, blocked: 1 });
    expect(countUnits(r)).toBe(5);
    expect(new Set(r.filter((x) => x !== null)).size).toBe(5);
    expect(current).toEqual(slotsOf({ 0: 'a' }));
  });

  it('không có ứng viên → đội trống', () => {
    expect(autoArrange([], slotsOf({ 0: 'a' }), R6)).toEqual(emptySlots());
  });
});

describe('coveredSlots', () => {
  it('ô sau có người và ô trước cùng cột có người', () => {
    expect(coveredSlots(slotsOf({ 0: 'a', 3: 'b', 4: 'c' }), null)).toEqual([3]);
  });
  it('thiết bị ở ô trước (bị chặn) cũng che', () => {
    expect(coveredSlots(slotsOf({ 3: 'b', 5: 'c' }), 0)).toEqual([3]);
  });
  it('thiết bị ở tuyến sau không tự là "được che"; ô sau trống không tính', () => {
    expect(coveredSlots(slotsOf({ 0: 'a' }), 3)).toEqual([]);
    expect(coveredSlots(slotsOf({ 0: 'a' }), null)).toEqual([]);
  });
});

describe('threatKinds / threatSlots', () => {
  const skill = (
    kind: SkillDef['kind'],
    side: 'enemy' | 'ally' | 'self',
    shape: 'single' | 'column' | 'row' | 'all' | 'self',
    pierce = false,
  ): Pick<SkillDef, 'kind' | 'targeting'> => ({ kind, targeting: { side, shape, pierce } });

  it('phân loại từng kiểu, bỏ nội tại / nhắm phe mình / đơn không xuyên', () => {
    const r = threatKinds([
      { id: 'u1', skills: [skill('basic', 'enemy', 'single'), skill('active', 'enemy', 'column')] },
      { id: 'u2', skills: [skill('active', 'enemy', 'row'), skill('scripted', 'enemy', 'row', true)] },
      { id: 'u3', skills: [skill('active', 'enemy', 'single', true), skill('active', 'ally', 'all')] },
      { id: 'u4', skills: [skill('passive', 'enemy', 'all'), skill('active', 'enemy', 'all')] },
      { id: 'u5', skills: [{ kind: 'passive', targeting: null }, skill('active', 'self', 'self')] },
    ]);
    expect(r).toEqual([
      { kind: 'column', unitIds: ['u1'] },
      { kind: 'row', unitIds: ['u2'] },
      { kind: 'rowPierce', unitIds: ['u2'] },
      { kind: 'pierce', unitIds: ['u3'] },
      { kind: 'all', unitIds: ['u4'] },
    ]);
  });

  it('chỉ đòn đơn → không có loại nào', () => {
    expect(threatKinds([{ id: 'u', skills: [skill('basic', 'enemy', 'single')] }])).toEqual([]);
    expect(threatKinds([])).toEqual([]);
  });

  it('không trùng tên địch khi nhiều kỹ năng cùng loại', () => {
    const r = threatKinds([
      { id: 'u', skills: [skill('active', 'enemy', 'column'), skill('scripted', 'enemy', 'column')] },
    ]);
    expect(r).toEqual([{ kind: 'column', unitIds: ['u'] }]);
  });

  const team = slotsOf({ 0: 'a', 1: 'b', 3: 'c', 5: 'd' });

  it('column: ô có người thuộc cột có người ở cả hai tuyến', () => {
    expect(threatSlots('column', team, null)).toEqual([0, 3]);
    expect(threatSlots('column', slotsOf({ 0: 'a', 1: 'b' }), null)).toEqual([]);
  });

  it('column: thiết bị ở ô bị chặn tính là có người', () => {
    expect(threatSlots('column', slotsOf({ 3: 'c' }), 0)).toEqual([0, 3]);
  });

  it('row: tuyến trước; trống thì tuyến sau', () => {
    expect(threatSlots('row', team, null)).toEqual([0, 1]);
    expect(threatSlots('row', slotsOf({ 3: 'c', 5: 'd' }), null)).toEqual([3, 5]);
    expect(threatSlots('row', emptySlots(), null)).toEqual([]);
  });

  it('row: thiết bị ở tuyến trước được tính', () => {
    expect(threatSlots('row', slotsOf({ 3: 'c' }), 1)).toEqual([1]);
  });

  it('rowPierce / all: mọi ô có người (kể cả thiết bị)', () => {
    expect(threatSlots('rowPierce', team, null)).toEqual([0, 1, 3, 5]);
    expect(threatSlots('all', team, 2)).toEqual([0, 1, 2, 3, 5]);
  });

  it('pierce: ô sau có người đang được che', () => {
    expect(threatSlots('pierce', team, null)).toEqual([3]);
    expect(threatSlots('pierce', slotsOf({ 3: 'c' }), null)).toEqual([]);
  });

  it('không sửa đầu vào', () => {
    const copy = [...team];
    threatSlots('all', team, null);
    expect([...team]).toEqual(copy);
  });
});

describe('applyTap', () => {
  const st = (slots: Team, selection: Selection = null) => ({ slots, selection });
  const rules: Rules = { limit: 3, blocked: null };

  it('chọn dự bị rồi chạm ô trống → đặt', () => {
    const a = applyTap(st(emptySlots()), { type: 'bench', heroId: 'a' }, rules);
    expect(a.selection).toEqual({ type: 'bench', heroId: 'a' });
    expect(a.changed).toBe(false);
    expect(a.message?.code).toBe('selectedHero');
    const b = applyTap(a, { type: 'slot', slot: 4 }, rules);
    expect(b.slots).toEqual(slotsOf({ 4: 'a' }));
    expect(b.selection).toBeNull();
    expect(b.changed).toBe(true);
    expect(b.message?.code).toBe('placed');
  });

  it('chọn dự bị rồi chạm ô có người → thay (người cũ về dự bị)', () => {
    const a = applyTap(st(slotsOf({ 0: 'x' })), { type: 'bench', heroId: 'a' }, rules);
    const b = applyTap(a, { type: 'slot', slot: 0 }, rules);
    expect(b.slots).toEqual(slotsOf({ 0: 'a' }));
    expect(b.message).toMatchObject({ code: 'replaced', heroId: 'a', otherHeroId: 'x' });
  });

  it('đang chọn dự bị X (chưa xếp), chạm thẻ dự bị Y đang ở lưới → chỉ chuyển lựa chọn sang ô của Y', () => {
    const base = st(slotsOf({ 0: 'y' }), { type: 'bench', heroId: 'x' });
    const r = applyTap(base, { type: 'bench', heroId: 'y' }, rules);
    expect(r.slots).toEqual(slotsOf({ 0: 'y' }));
    expect(r.changed).toBe(false);
    expect(r.selection).toEqual({ type: 'slot', slot: 0 });
    expect(r.message?.code).toBe('selectedSlot');
  });

  it('chọn dự bị rồi chạm ô bị chặn → từ chối, giữ lựa chọn', () => {
    const r: Rules = { limit: 3, blocked: 2 };
    const a = applyTap(st(emptySlots()), { type: 'bench', heroId: 'a' }, r);
    const b = applyTap(a, { type: 'slot', slot: 2 }, r);
    expect(b.changed).toBe(false);
    expect(b.message).toMatchObject({ code: 'blocked', rejected: true });
    expect(b.selection).toEqual({ type: 'bench', heroId: 'a' });
  });

  it('chạm ô bị chặn khi chưa chọn gì → từ chối, không chọn', () => {
    const r: Rules = { limit: 3, blocked: 2 };
    const b = applyTap(st(emptySlots()), { type: 'slot', slot: 2 }, r);
    expect(b.selection).toBeNull();
    expect(b.message?.code).toBe('blocked');
  });

  it('đủ giới hạn: người mới vào ô trống bị từ chối; thay người vẫn được', () => {
    const full = slotsOf({ 0: 'a', 1: 'b', 2: 'c' });
    const sel = applyTap(st(full), { type: 'bench', heroId: 'd' }, rules);
    const denied = applyTap(sel, { type: 'slot', slot: 4 }, rules);
    expect(denied.changed).toBe(false);
    expect(denied.message).toMatchObject({ code: 'limit', limit: 3, rejected: true });
    expect(denied.selection).toEqual({ type: 'bench', heroId: 'd' });
    const ok = applyTap(sel, { type: 'slot', slot: 1 }, rules);
    expect(ok.slots[1]).toBe('d');
    expect(ok.changed).toBe(true);
  });

  it('chạm dự bị đang ở trên lưới → chọn ô của họ', () => {
    const a = applyTap(st(slotsOf({ 3: 'a' })), { type: 'bench', heroId: 'a' }, rules);
    expect(a.selection).toEqual({ type: 'slot', slot: 3 });
    expect(a.message).toMatchObject({ code: 'selectedSlot', heroId: 'a' });
  });

  it('chọn ô có người, chạm ô khác có người → đổi chỗ', () => {
    const a = applyTap(st(slotsOf({ 0: 'a', 4: 'b' })), { type: 'slot', slot: 0 }, rules);
    expect(a.selection).toEqual({ type: 'slot', slot: 0 });
    const b = applyTap(a, { type: 'slot', slot: 4 }, rules);
    expect(b.slots).toEqual(slotsOf({ 0: 'b', 4: 'a' }));
    expect(b.message?.code).toBe('swapped');
    expect(b.selection).toBeNull();
  });

  it('chọn ô có người, chạm ô trống → chuyển', () => {
    const a = applyTap(st(slotsOf({ 0: 'a' })), { type: 'slot', slot: 0 }, rules);
    const b = applyTap(a, { type: 'slot', slot: 5 }, rules);
    expect(b.slots).toEqual(slotsOf({ 5: 'a' }));
    expect(b.message?.code).toBe('moved');
  });

  it('chạm lại chính ô đó → bỏ chọn', () => {
    const a = applyTap(st(slotsOf({ 0: 'a' })), { type: 'slot', slot: 0 }, rules);
    const b = applyTap(a, { type: 'slot', slot: 0 }, rules);
    expect(b.selection).toBeNull();
    expect(b.changed).toBe(false);
    expect(b.message?.code).toBe('deselected');
  });

  it('chọn ô trống rồi chạm dự bị → đặt vào ô đó (kể cả khi có người → thay)', () => {
    const a = applyTap(st(emptySlots()), { type: 'slot', slot: 3 }, rules);
    expect(a.message?.code).toBe('selectedEmpty');
    const b = applyTap(a, { type: 'bench', heroId: 'z' }, rules);
    expect(b.slots).toEqual(slotsOf({ 3: 'z' }));
    expect(b.selection).toBeNull();
    const c = applyTap(st(slotsOf({ 3: 'y' })), { type: 'slot', slot: 3 }, rules);
    const d = applyTap(c, { type: 'bench', heroId: 'z' }, rules);
    expect(d.slots).toEqual(slotsOf({ 3: 'z' }));
    expect(d.message?.code).toBe('replaced');
  });

  it('chọn ô trống rồi chạm dự bị khi đủ giới hạn → từ chối', () => {
    const full = slotsOf({ 0: 'a', 1: 'b', 2: 'c' });
    const a = applyTap(st(full), { type: 'slot', slot: 4 }, rules);
    const b = applyTap(a, { type: 'bench', heroId: 'z' }, rules);
    expect(b.message?.code).toBe('limit');
    expect(b.changed).toBe(false);
  });

  it('chọn ô trống rồi chạm ô có người → người đó chuyển sang ô trống; ô trống khác → đổi chọn', () => {
    const a = applyTap(st(slotsOf({ 0: 'a' })), { type: 'slot', slot: 4 }, rules);
    const b = applyTap(a, { type: 'slot', slot: 0 }, rules);
    expect(b.slots).toEqual(slotsOf({ 4: 'a' }));
    const c = applyTap(a, { type: 'slot', slot: 5 }, rules);
    expect(c.selection).toEqual({ type: 'slot', slot: 5 });
    expect(c.changed).toBe(false);
  });

  it('chọn dự bị A rồi chạm dự bị B (chưa xếp) → đổi chọn; chạm lại A → bỏ chọn', () => {
    const a = applyTap(st(emptySlots()), { type: 'bench', heroId: 'a' }, rules);
    const b = applyTap(a, { type: 'bench', heroId: 'b' }, rules);
    expect(b.selection).toEqual({ type: 'bench', heroId: 'b' });
    const c = applyTap(b, { type: 'bench', heroId: 'b' }, rules);
    expect(c.selection).toBeNull();
  });

  it('không sửa trạng thái đầu vào', () => {
    const start = st(slotsOf({ 0: 'a' }), { type: 'slot', slot: 0 });
    const copy = [...start.slots];
    applyTap(start, { type: 'slot', slot: 4 }, rules);
    expect([...start.slots]).toEqual(copy);
  });
});

describe('resolveContext', () => {
  const stage = {
    id: 's1',
    nameKey: 'stage.s1',
    waves: [[{ enemyId: 'e1', slot: 1, level: 2 }], [{ enemyId: 'e2', slot: 0, level: 3 }]],
    enemyPolicy: 'fortify',
    recommendedLevel: 4,
  } as unknown as StageDef;
  const challenge = {
    id: 'c1',
    nameKey: 'ch.c1',
    waves: [[{ enemyId: 'e3', slot: 2, level: 1 }]],
    device: { enemyId: 'may_phat', slot: 4, level: 1 },
    maxAllyUnits: 3,
    enemyPolicy: null,
    recommendedLevel: 5,
  } as unknown as ChallengeDef;
  const survival = {
    id: 'c2',
    nameKey: 'ch.c2',
    waves: [[{ enemyId: 'e3', slot: 2, level: 1 }]],
    device: { enemyId: null, slot: 4, level: 1 },
    maxAllyUnits: 4,
    enemyPolicy: 'reserve',
    recommendedLevel: 5,
  } as unknown as ChallengeDef;
  const bot = {
    id: 'b1',
    nameKey: 'bot.b1',
    team: [
      { heroId: 'h1', slot: 0, level: 3 },
      { heroId: 'h2', slot: 4, level: 3 },
    ],
    policy: 'reserve',
  } as unknown as ArenaBotDef;
  const content: ContextContent = {
    catalog: { balance: { campaign: { maxAllyUnits: 6 }, arena: { maxAllyUnits: 3 } } },
    stages: { s1: stage },
    challenges: { c1: challenge, c2: survival },
    bots: { b1: bot },
  };
  const view = (over: Partial<ContextView['derived']> = {}): ContextView => ({
    derived: { unlockedStageIds: ['s1'], unlockedChallengeIds: ['c1', 'c2'], arenaUnlocked: true, ...over },
  });

  it('stage', () => {
    const c = resolveContext('stage', 's1', content, view());
    expect(c).not.toBeNull();
    expect(c).toMatchObject({
      kind: 'campaign',
      limit: 6,
      waves: 2,
      locked: false,
      blocked: null,
      enemyPolicy: 'fortify',
      recommendedLevel: 4,
      back: { name: 'campaign', stageId: 's1' },
    });
    expect(c?.enemyUnits).toEqual([{ defId: 'e1', slot: 1, level: 2 }]);
  });

  it('challenge bảo vệ: có thiết bị, ô bị chặn, không lưu', () => {
    const c = resolveContext('challenge', 'c1', content, view());
    expect(c).toMatchObject({
      kind: null,
      limit: 3,
      blocked: 4,
      device: { enemyId: 'may_phat', slot: 4, level: 1 },
      back: { name: 'contracts' },
      waves: 1,
    });
  });

  it('challenge sinh tồn: device.enemyId null → không có ô chặn', () => {
    const c = resolveContext('challenge', 'c2', content, view());
    expect(c).toMatchObject({ limit: 4, blocked: null, device: null, enemyPolicy: 'reserve' });
  });

  it('arena', () => {
    const c = resolveContext('arena', 'b1', content, view());
    expect(c).toMatchObject({ kind: 'arena', limit: 3, waves: 1, enemyPolicy: 'reserve', back: { name: 'arena' } });
    expect(c?.enemyUnits).toEqual([
      { defId: 'h1', slot: 0, level: 3 },
      { defId: 'h2', slot: 4, level: 3 },
    ]);
  });

  it('không tìm thấy → null', () => {
    expect(resolveContext('stage', 'nope', content, view())).toBeNull();
    expect(resolveContext('challenge', 'nope', content, view())).toBeNull();
    expect(resolveContext('arena', 'nope', content, view())).toBeNull();
  });

  it('bị khoá', () => {
    expect(resolveContext('stage', 's1', content, view({ unlockedStageIds: [] }))?.locked).toBe(true);
    expect(resolveContext('challenge', 'c1', content, view({ unlockedChallengeIds: ['c2'] }))?.locked).toBe(true);
    expect(resolveContext('arena', 'b1', content, view({ arenaUnlocked: false }))?.locked).toBe(true);
  });
});

describe('battleArrived / battleFinishedEarly', () => {
  const prev = { battleId: 'old', activeId: 'old' };
  it('trận cũ còn trong store và hồ sơ → chưa tới', () => {
    expect(battleArrived(prev, { battleId: 'old', hasReport: false, activeId: 'old' })).toBe(false);
  });
  it('trận cũ đã có báo cáo trong store → chưa tới', () => {
    expect(battleArrived(prev, { battleId: 'old', hasReport: true, activeId: null })).toBe(false);
  });
  it('store trống sau khi dọn → chưa tới', () => {
    expect(battleArrived(prev, { battleId: null, hasReport: false, activeId: null })).toBe(false);
  });
  it('trận mới về store (chưa có báo cáo) → tới', () => {
    expect(battleArrived(prev, { battleId: 'new', hasReport: false, activeId: 'old' })).toBe(true);
  });
  it('hồ sơ báo trận mới → tới', () => {
    expect(battleArrived(prev, { battleId: null, hasReport: false, activeId: 'new' })).toBe(true);
  });
  it('trước đó không có trận, hồ sơ báo trận → tới', () => {
    expect(
      battleArrived({ battleId: null, activeId: null }, { battleId: null, hasReport: false, activeId: 'n' }),
    ).toBe(true);
  });
  it('trận mới đã có báo cáo → không phải "tới", mà là kết thúc sớm', () => {
    const now = { battleId: 'new', hasReport: true, activeId: null };
    expect(battleArrived(prev, now)).toBe(false);
    expect(battleFinishedEarly(prev, now)).toBe(true);
    expect(battleFinishedEarly(prev, { battleId: 'old', hasReport: true, activeId: null })).toBe(false);
  });
});

describe('createLatestQueue', () => {
  const controlled = () => {
    const sent: number[] = [];
    const resolvers: Array<(r: string) => void> = [];
    const send = (v: number): Promise<string> => {
      sent.push(v);
      return new Promise<string>((resolve) => resolvers.push(resolve));
    };
    return { sent, resolvers, send };
  };
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  };

  it('3 lần đẩy liên tiếp → chỉ gửi bản 1 rồi bản 3; lỗi bản cũ không được báo', async () => {
    const c = controlled();
    const results: Array<[string, number]> = [];
    const q = createLatestQueue(c.send, (r, v) => results.push([r, v]));
    q.push(1);
    q.push(2);
    q.push(3);
    expect(c.sent).toEqual([1]);
    c.resolvers[0]?.('lỗi-1');
    await flush();
    expect(c.sent).toEqual([1, 3]);
    expect(results).toEqual([]);
    c.resolvers[1]?.('ok-3');
    await flush();
    expect(results).toEqual([['ok-3', 3]]);
  });

  it('bản chờ trùng bản vừa gửi → không gửi lại, báo kết quả của bản vừa gửi', async () => {
    const c = controlled();
    const results: Array<[string, number]> = [];
    const q = createLatestQueue(c.send, (r, v) => results.push([r, v]));
    q.push(1);
    q.push(2);
    q.push(1);
    c.resolvers[0]?.('x');
    await flush();
    expect(c.sent).toEqual([1]);
    expect(results).toEqual([['x', 1]]);
  });

  it('rảnh thì gửi ngay; sau khi xong lại gửi được', async () => {
    const c = controlled();
    const q = createLatestQueue(c.send, () => undefined);
    q.push(1);
    c.resolvers[0]?.('a');
    await flush();
    q.push(2);
    expect(c.sent).toEqual([1, 2]);
  });

  it('send bị từ chối → hàng đợi vẫn chạy tiếp', async () => {
    const sent: number[] = [];
    const rejecters: Array<() => void> = [];
    const q = createLatestQueue(
      (v: number) => {
        sent.push(v);
        return new Promise<string>((_, reject) => rejecters.push(() => reject(new Error('x'))));
      },
      () => undefined,
    );
    q.push(1);
    rejecters[0]?.();
    await flush();
    q.push(2);
    expect(sent).toEqual([1, 2]);
  });
});

describe('allyCellKind', () => {
  const rules: Rules = { limit: 2, blocked: 4 };
  it('ô bị vật cần giữ chiếm', () => {
    expect(allyCellKind(emptySlots(), 4, rules, true)).toBe('blocked');
  });
  it('có thiết bị mới tính là bị chiếm', () => {
    expect(allyCellKind(emptySlots(), 4, rules, false)).toBe('empty');
  });
  it('ô có người', () => {
    expect(allyCellKind(slotsOf({ 0: 'a' }), 0, rules, true)).toBe('hero');
  });
  it('ô trống khi đội chưa đủ', () => {
    expect(allyCellKind(slotsOf({ 0: 'a' }), 1, rules, true)).toBe('empty');
  });
  it('ô trống khi đội đã đủ người', () => {
    expect(allyCellKind(slotsOf({ 0: 'a', 1: 'b' }), 2, rules, true)).toBe('full');
  });
});
