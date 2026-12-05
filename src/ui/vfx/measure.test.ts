import { describe, expect, it } from 'vitest';
import type { Side } from '../../contracts/battle';
import { centerOf, inflate, pathSlots, relBox, skillGeometry, travelBetween, unionBoxes, visualScale } from './measure';
import type { Box } from './measure';

describe('measure', () => {
  it('relBox / unionBoxes / centerOf / inflate', () => {
    const b = relBox({ left: 110, top: 220, width: 40, height: 30 }, { left: 100, top: 200, width: 500, height: 400 });
    expect(b).toEqual({ x: 10, y: 20, w: 40, h: 30 });
    expect(unionBoxes([])).toBeNull();
    expect(unionBoxes([b, { x: 100, y: 0, w: 10, h: 10 }])).toEqual({ x: 10, y: 0, w: 100, h: 50 });
    expect(centerOf(b)).toEqual({ x: 30, y: 35 });
    expect(inflate(b, 2)).toEqual({ x: 8, y: 18, w: 44, h: 34 });
  });
  it('visualScale: 1 khi không có transform hoặc không đo được', () => {
    expect(visualScale(800, 800)).toBe(1);
    expect(visualScale(0, 800)).toBe(1);
    expect(visualScale(800, 0)).toBe(1);
    expect(visualScale(Number.NaN, 800)).toBe(1);
    expect(visualScale(640, 1600)).toBeCloseTo(0.4, 6);
  });
  it('relBox chia cho hệ số co giãn (bàn trong sân khấu scale 0.5)', () => {
    // bàn thật rộng 1000px cục bộ, hiện ra 500px; phần tử đo ở (110,220) cỡ 20×10 trong viewport
    const origin = { left: 100, top: 200, width: 500, height: 400 };
    const k = visualScale(origin.width, 1000);
    expect(k).toBe(0.5);
    expect(relBox({ left: 110, top: 220, width: 20, height: 10 }, origin, k)).toEqual({ x: 20, y: 40, w: 40, h: 20 });
    // k = 1 giữ nguyên hành vi cũ
    expect(relBox({ left: 110, top: 220, width: 20, height: 10 }, origin, 1)).toEqual({ x: 10, y: 20, w: 20, h: 10 });
  });
  it('travelBetween', () => {
    expect(travelBetween({ x: 0, y: 0 }, { x: 10, y: 0 })).toMatchObject({ dx: 10, len: 10, rotDeg: 0, gradDeg: 90 });
    const down = travelBetween({ x: 0, y: 0 }, { x: 0, y: 5 });
    expect(down.rotDeg).toBe(90);
    expect(Math.abs(down.gradDeg)).toBe(180);
    expect(travelBetween({ x: 1, y: 1 }, { x: 1, y: 1 }).len).toBe(0);
  });
  it('pathSlots theo shape', () => {
    expect(pathSlots('single', 4, [4])).toEqual([4]);
    expect(pathSlots('column', 2, [2, 5])).toEqual([2, 5]);
    expect(pathSlots('column', 4, [4])).toEqual([1, 4]);
    expect(pathSlots('row', 0, [0, 1])).toEqual([0, 1, 2]);
    expect(pathSlots('row', 3, [3])).toEqual([3, 4, 5]);
    expect(pathSlots('all', null, [])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pathSlots('self', null, [])).toEqual([]);
  });
  it('skillGeometry: cột đi từ tuyến trước ra sau; affected chỉ là slots thật', () => {
    const cellBox = (slot: number): Box => ({ x: (slot % 3) * 50, y: Math.floor(slot / 3) * 50, w: 40, h: 40 });
    const r = {
      cell: (_s: Side, slot: number) => cellBox(slot),
      unit: () => ({ x: 300, y: 10, w: 40, h: 40 }),
    };
    const g = skillGeometry({ actorUid: 'a1', shape: 'column', targetSide: 'enemy', targetSlot: 1, slots: [4] }, r);
    expect(g.path).toHaveLength(2);
    expect(g.affected.map((a) => a.slot)).toEqual([4]);
    expect(g.from).toEqual(centerOf(cellBox(1)));
    expect(g.to).toEqual(centerOf(cellBox(4)));
    expect(g.region).toEqual({ x: 50, y: 0, w: 40, h: 90 });
    const s = skillGeometry({ actorUid: 'a1', shape: 'single', targetSide: 'enemy', targetSlot: 2, slots: [2] }, r);
    expect(s.from).toEqual({ x: 320, y: 30 });
    expect(s.to).toEqual(centerOf(cellBox(2)));
    const all = skillGeometry({ actorUid: 'a1', shape: 'all', targetSide: 'enemy', targetSlot: null, slots: [0, 5] }, r);
    expect(all.region).toEqual({ x: 0, y: 0, w: 140, h: 90 });
    const self = skillGeometry({ actorUid: 'a1', shape: 'self', targetSide: 'ally', targetSlot: null, slots: [] }, r);
    expect(self.from).toEqual(self.to);
  });
});
