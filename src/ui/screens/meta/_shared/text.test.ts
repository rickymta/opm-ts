import { describe, expect, it } from 'vitest';
import { hasKey, registerFallbackStrings } from '../../../../i18n';
import type { ClientErrorCode } from '../../../../api/transport';
import type { TargetShape, TargetSide, TargetingDef } from '../../../../contracts/battle';
import { errorText, isRetryable, rangeKey, storyParagraphs } from './text';

const SIDES: TargetSide[] = ['enemy', 'ally', 'self'];
const SHAPES: TargetShape[] = ['single', 'column', 'row', 'all', 'self'];

describe('rangeKey', () => {
  const combos: TargetingDef[] = [];
  for (const side of SIDES) for (const shape of SHAPES) for (const pierce of [false, true]) combos.push({ side, shape, pierce });

  it('null/undefined → none', () => {
    expect(rangeKey(null)).toBe('meta.range.none');
    expect(rangeKey(undefined)).toBe('meta.range.none');
  });
  it('self (theo side hoặc shape) → self, bất kể pierce', () => {
    for (const c of combos) {
      if (c.side === 'self' || c.shape === 'self') expect(rangeKey(c)).toBe('meta.range.self');
    }
  });
  it('pierce chỉ áp cho enemy single/row; ally không bao giờ .pierce', () => {
    for (const c of combos) {
      if (c.side === 'self' || c.shape === 'self') continue;
      const key = rangeKey(c);
      const expected = c.side === 'enemy' && c.pierce && (c.shape === 'single' || c.shape === 'row');
      expect(key.endsWith('.pierce')).toBe(expected);
      if (c.side === 'ally') expect(key.endsWith('.pierce')).toBe(false);
    }
  });
  it('mọi khoá trả về đều có trong bản địa hoá', () => {
    for (const c of combos) expect(hasKey(rangeKey(c)), rangeKey(c)).toBe(true);
    expect(hasKey(rangeKey(null))).toBe(true);
  });
});

describe('storyParagraphs', () => {
  it('ưu tiên .body, tách dòng, bỏ dòng trống', () => {
    registerFallbackStrings({
      'zztest.a.body': 'Một\n\n  Hai  \nBa',
      'zztest.a.p1': 'bị bỏ qua',
    });
    expect(storyParagraphs('zztest.a')).toEqual(['Một', 'Hai', 'Ba']);
  });
  it('không có .body → gom .p1, .p2, .p10 theo thứ tự số, bỏ .title', () => {
    registerFallbackStrings({
      'zztest.b.title': 'Tiêu đề',
      'zztest.b.p10': 'mười',
      'zztest.b.p2': 'hai',
      'zztest.b.p1': 'một',
    });
    expect(storyParagraphs('zztest.b')).toEqual(['một', 'hai', 'mười']);
  });
  it('rỗng khi không có khoá', () => {
    expect(storyParagraphs('zztest.none')).toEqual([]);
  });
});

describe('errorText + isRetryable', () => {
  it('mã lạ → câu chung', () => {
    expect(errorText('zzz-khong-co' as ClientErrorCode)).toBe(errorText('zzz-khac' as ClientErrorCode));
    expect(errorText('zzz-khong-co' as ClientErrorCode)).not.toBe('error.zzz-khong-co');
  });
  it('mã có khoá → chữ riêng', () => {
    expect(errorText('network')).not.toBe(errorText('zzz' as ClientErrorCode));
  });
  it('isRetryable', () => {
    for (const c of ['network', 'saveFailed', 'internal'] as ClientErrorCode[]) expect(isRetryable(c)).toBe(true);
    expect(isRetryable('invalidCredentials' as ClientErrorCode)).toBe(false);
  });
});
