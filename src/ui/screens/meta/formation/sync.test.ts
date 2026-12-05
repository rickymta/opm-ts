import { describe, expect, it } from 'vitest';
import { shouldAdoptStored } from './sync';

const eq = (a: readonly (string | null)[], b: readonly (string | null)[]): boolean => a.every((x, i) => x === b[i]);
const A = ['a', null, null, null, null, null];
const B = ['a', 'b', null, null, null, null];

describe('shouldAdoptStored', () => {
  it('nhận khi giá trị lưu đổi, không dirty, không đang lưu', () => {
    expect(shouldAdoptStored({ stored: B, lastSeen: A, local: A, dirty: false, saving: false, equals: eq })).toBe(true);
  });
  it('không nhận khi giá trị lưu không đổi', () => {
    expect(shouldAdoptStored({ stored: A, lastSeen: A, local: B, dirty: false, saving: false, equals: eq })).toBe(false);
  });
  it('không đè sửa đổi cục bộ chưa lưu hoặc lệnh đang bay', () => {
    expect(shouldAdoptStored({ stored: B, lastSeen: A, local: A, dirty: true, saving: false, equals: eq })).toBe(false);
    expect(shouldAdoptStored({ stored: B, lastSeen: A, local: A, dirty: false, saving: true, equals: eq })).toBe(false);
  });
  it('không nhận khi đã khớp bản cục bộ', () => {
    expect(shouldAdoptStored({ stored: B, lastSeen: A, local: B, dirty: false, saving: false, equals: eq })).toBe(false);
  });
  it('dùng được với giá trị nguyên thuỷ (lệnh)', () => {
    expect(shouldAdoptStored({ stored: 'fortify', lastSeen: 'reserve', local: 'reserve', dirty: false, saving: false })).toBe(true);
  });
});
