import { describe, expect, it } from 'vitest';
import {
  ACTION_MS, IMPACT_HOLD_MS, MAX, MIN, START, actionTimeout, cameraScroll, clampPosition, drillState, facingFor, stepToward,
} from './logic';

describe('clampPosition', () => {
  it('kẹp trong biên và bỏ giá trị hỏng', () => {
    expect(clampPosition(-10)).toBe(MIN);
    expect(clampPosition(500)).toBe(MAX);
    expect(clampPosition(40)).toBe(40);
    expect(clampPosition(Number.NaN)).toBe(START);
  });
});

describe('facingFor', () => {
  it('đổi hướng theo đích, giữ hướng cũ khi đứng yên', () => {
    expect(facingFor(50, 20, 'right')).toBe('left');
    expect(facingFor(50, 80, 'left')).toBe('right');
    expect(facingFor(50, 50, 'left')).toBe('left');
  });
});

describe('drillState', () => {
  it('đòn thắng chạy, chạy thắng đứng yên', () => {
    expect(drillState(false, null)).toBe('idle');
    expect(drillState(true, null)).toBe('run');
    expect(drillState(true, 'skill')).toBe('skill');
    expect(drillState(false, 'attack')).toBe('attack');
  });
});

describe('actionTimeout', () => {
  it('lớn hơn thời lượng clip; giảm chuyển động chỉ giữ khung impact', () => {
    expect(actionTimeout('skill', false)).toBeGreaterThan(ACTION_MS.skill);
    expect(actionTimeout('attack', false)).toBeGreaterThan(ACTION_MS.attack);
    expect(actionTimeout('skill', true)).toBeGreaterThan(IMPACT_HOLD_MS);
    expect(actionTimeout('skill', true)).toBeLessThan(actionTimeout('attack', false));
  });
});

describe('cameraScroll', () => {
  it('bám nhân vật nhưng không vượt biên thế giới', () => {
    expect(cameraScroll(900, 360, 50)).toBe(270);
    expect(cameraScroll(900, 360, 6)).toBe(0);
    expect(cameraScroll(900, 360, 94)).toBe(540);
    expect(cameraScroll(300, 360, 50)).toBe(0);
  });
});

describe('stepToward', () => {
  it('tiến theo thời gian và dừng đúng đích', () => {
    expect(stepToward(30, 60, 50)).toBeGreaterThan(30);
    expect(stepToward(30, 60, 50)).toBeLessThan(60);
    expect(stepToward(30, 30.1, 50)).toBe(30.1);
    expect(stepToward(60, 30, 50)).toBeLessThan(60);
  });
});
