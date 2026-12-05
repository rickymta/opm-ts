import { describe, expect, it } from 'vitest';
import { allKeys, hasKey, registerFallbackStrings, t } from './index';

describe('i18n', () => {
  it('missing key returns the key', () => {
    expect(t('does.not.exist')).toBe('does.not.exist');
  });

  it('interpolates params and leaves unknown params', () => {
    registerFallbackStrings({ 'test.hello': 'Chào {name}, bạn có {n} điểm, {x}' });
    expect(t('test.hello', { name: 'An', n: 3 })).toBe('Chào An, bạn có 3 điểm, {x}');
    expect(t('test.hello')).toBe('Chào {name}, bạn có {n} điểm, {x}');
  });

  it('registerFallbackStrings never overrides existing keys', () => {
    registerFallbackStrings({ 'test.keep': 'one' });
    registerFallbackStrings({ 'test.keep': 'two', 'test.new': 'three' });
    expect(t('test.keep')).toBe('one');
    expect(t('test.new')).toBe('three');
    expect(hasKey('test.new')).toBe(true);
    expect(allKeys()).toContain('test.keep');
    const existing = allKeys().find((k) => !k.startsWith('test.'));
    if (existing) {
      const before = t(existing);
      registerFallbackStrings({ [existing]: 'OVERRIDE' });
      expect(t(existing)).toBe(before);
    }
  });
});
