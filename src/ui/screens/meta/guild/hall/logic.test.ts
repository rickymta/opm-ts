import { describe, expect, it } from 'vitest';
import { normalizeNotice } from '../../../../../state/guildText';
import { bossIsPrimary, checkMotto, checkNotice, donateBlock, levelFraction, shortOf } from './logic';

describe('checkNotice', () => {
  it('đếm sau chuẩn hoá: bỏ dòng trống cuối và khoảng trắng cuối dòng', () => {
    const c = checkNotice('a  \r\nb\n\n\n', '', 300, 6);
    expect(c.text).toBe('a\nb');
    expect(c.chars).toBe(3);
    expect(c.lines).toBe(2);
    expect(c.problem).toBeNull();
    expect(c.canSave).toBe(true);
  });

  it('quá 6 dòng hoặc quá 300 ký tự thì có lỗi và không lưu được', () => {
    expect(checkNotice('1\n2\n3\n4\n5\n6\n7', '', 300, 6)).toMatchObject({ problem: 'lines', canSave: false, lines: 7 });
    expect(checkNotice('x'.repeat(301), '', 300, 6)).toMatchObject({ problem: 'length', canSave: false });
    expect(checkNotice('x'.repeat(300), '', 300, 6).problem).toBeNull();
  });

  it('khớp luật server với normalizeNotice', () => {
    for (const raw of ['', 'xin chào', 'a\n\nb\n', '<b>x</b>', 'a​b', '1\n2\n3\n4\n5\n6\n7', 'y'.repeat(301)]) {
      const mine = checkNotice(raw, '', 300, 6);
      const theirs = normalizeNotice(raw);
      expect(mine.problem === null).toBe(theirs.ok);
      if (theirs.ok) expect(mine.text).toBe(theirs.text);
    }
  });

  it('không đổi so với bảng tin hiện tại thì không lưu; để trống được phép khi đang có tin', () => {
    expect(checkNotice('hi', 'hi', 300, 6).canSave).toBe(false);
    expect(checkNotice('hi\n\n', 'hi', 300, 6).changed).toBe(false);
    expect(checkNotice('', 'hi', 300, 6)).toMatchObject({ canSave: true, text: '' });
    expect(checkNotice('', '', 300, 6).canSave).toBe(false);
  });

  it('mã giống thẻ HTML được giữ nguyên chữ', () => {
    expect(checkNotice('<script>alert(1)</script>', '', 300, 6).text).toBe('<script>alert(1)</script>');
  });
});

describe('checkMotto', () => {
  it('một dòng, tối đa 60', () => {
    expect(checkMotto('a\nb', '', 60)).toMatchObject({ text: 'a b', problem: null, changed: true });
    expect(checkMotto('x'.repeat(61), '', 60).problem).toBe('length');
    expect(checkMotto('  Cùng nhau  ', 'Cùng nhau', 60).changed).toBe(false);
    expect(checkMotto('', 'abc', 60)).toMatchObject({ text: '', problem: null, changed: true });
  });
});

describe('levelFraction', () => {
  it('tỉ lệ trong cấp hiện tại, cấp tối đa = 1', () => {
    expect(levelFraction({ xp: 1500, levelXp: 1000, nextLevelXp: 2000 })).toBe(0.5);
    expect(levelFraction({ xp: 1000, levelXp: 1000, nextLevelXp: 3000 })).toBe(0);
    expect(levelFraction({ xp: 20000, levelXp: 15000, nextLevelXp: null })).toBe(1);
    expect(levelFraction({ xp: 5, levelXp: 10, nextLevelXp: 20 })).toBe(0);
  });
});

describe('quyên góp', () => {
  const small = { tier: 'small', materials: 100 };
  const large = { tier: 'large', materials: 800 };
  it('khoá theo thứ tự: đã góp → thiếu ĐV → mở', () => {
    expect(donateBlock(true, 9999, small)).toBe('done');
    expect(donateBlock(false, 99, small)).toBe('short');
    expect(donateBlock(false, 100, small)).toBeNull();
  });
  it('thiếu bao nhiêu', () => {
    expect(shortOf(250, { materials: 300 })).toBe(50);
    expect(shortOf(900, large)).toBe(0);
  });
  it('nút chính sang Boss khi đã góp và còn lượt', () => {
    expect(bossIsPrimary(true, 2)).toBe(true);
    expect(bossIsPrimary(true, 0)).toBe(false);
    expect(bossIsPrimary(false, 3)).toBe(false);
  });
});
