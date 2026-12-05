import { describe, expect, it } from 'vitest';
import { defaultOfferId, offerIcon, offerLeft, offerState } from './logic';

const offer = { requiredLevel: 3, weeklyLimit: 2, costContribution: 100 };

describe('offerState', () => {
  it('khoá cấp ưu tiên hơn hết hạn mức và thiếu điểm', () => {
    expect(offerState(offer, 5, 2, 0)).toBe('locked');
  });
  it('hết hạn mức ưu tiên hơn thiếu điểm', () => {
    expect(offerState(offer, 2, 3, 0)).toBe('soldOut');
  });
  it('thiếu điểm, rồi mua được (đủ đúng bằng giá)', () => {
    expect(offerState(offer, 0, 3, 99)).toBe('short');
    expect(offerState(offer, 1, 3, 100)).toBe('available');
  });
});

describe('offerLeft', () => {
  it('không âm', () => {
    expect(offerLeft(7, 3)).toBe(4);
    expect(offerLeft(1, 5)).toBe(0);
  });
});

describe('defaultOfferId', () => {
  it('món mua được đầu tiên, không có thì món đầu, rỗng thì null', () => {
    expect(defaultOfferId([{ id: 'a', state: 'short' }, { id: 'b', state: 'available' }, { id: 'c', state: 'available' }])).toBe('b');
    expect(defaultOfferId([{ id: 'a', state: 'locked' }, { id: 'b', state: 'soldOut' }])).toBe('a');
    expect(defaultOfferId([])).toBeNull();
  });
});

describe('offerIcon', () => {
  it('chỉ Hải Lệnh mới dùng biểu tượng thẻ', () => {
    expect(offerIcon({ materials: 0, tokens: 2 })).toBe('tokens');
    expect(offerIcon({ materials: 100, tokens: 0 })).toBe('materials');
  });
});
