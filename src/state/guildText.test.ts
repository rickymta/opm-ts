import { describe, expect, it } from 'vitest';
import { guildNameKey, guildSearchKey, normalizeGuildName, normalizeMotto, normalizeNotice } from './guildText';

describe('normalizeGuildName (docs/DAC-TA-BANG-HOI.md 2.2)', () => {
  it('cắt, gộp khoảng trắng và tạo khoá bỏ dấu', () => {
    expect(normalizeGuildName('  Hải   Âu  ')).toEqual({ ok: true, name: 'Hải Âu', key: 'haiau' });
  });

  it('HAI AU trùng khoá với Hải Âu', () => {
    const a = normalizeGuildName('Hải Âu');
    const b = normalizeGuildName('HAI AU');
    expect(a.ok && b.ok && a.key === b.key).toBe(true);
    expect(guildNameKey('Đèn Biển Xa')).toBe('denbienxa');
  });

  it('chữ tổ hợp (NFD) bằng chữ dựng sẵn (NFC)', () => {
    const decomposed = 'Hải Âu'; // "Hải Âu" với dấu hỏi tổ hợp
    expect(normalizeGuildName(decomposed)).toEqual({ ok: true, name: 'Hải Âu', key: 'haiau' });
  });

  it('độ dài 3–16 (UTF-16 sau NFC)', () => {
    expect(normalizeGuildName('Ab')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'length' });
    expect(normalizeGuildName('A B')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'length' });
    expect(normalizeGuildName('a'.repeat(16)).ok).toBe(true);
    expect(normalizeGuildName('a'.repeat(17))).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'length' });
  });

  it('bảng ký tự trắng: ký hiệu bị từ chối, ký tự rộng 0 bị xoá', () => {
    expect(normalizeGuildName('Bão☠')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'chars' });
    expect(normalizeGuildName('Hải​Âu')).toEqual({ ok: true, name: 'HảiÂu', key: 'haiau' });
    expect(normalizeGuildName('Hải‮Âu')).toMatchObject({ ok: true, name: 'HảiÂu' });
  });

  it('từ dành riêng: chứa hoặc tách từ', () => {
    expect(normalizeGuildName('Đội GM')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'reserved' });
    expect(normalizeGuildName('Admin Club')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'reserved' });
    expect(normalizeGuildName('Quản Trị')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'reserved' });
    // từ ngắn nằm TRONG từ dài hơn thì không bị chặn
    expect(normalizeGuildName('Badminton').ok).toBe(true);
    expect(normalizeGuildName('Admins Club').ok).toBe(true);
    expect(normalizeGuildName('Bigman').ok).toBe(true);
  });

  it('null → validation name; blocklist tuỳ chọn', () => {
    expect(normalizeGuildName(null)).toEqual({ ok: false, code: 'validation', detail: 'name' });
    expect(normalizeGuildName('Bang Xau', ['xau'])).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'blocked' });
  });
});

describe('guildSearchKey', () => {
  it('chỉ a–z0–9, không dấu, không khoảng trắng', () => {
    expect(guildSearchKey(' Hải Âu! ')).toBe('haiau');
    expect(guildSearchKey('%_')).toBe('');
  });
});

describe('normalizeMotto / normalizeNotice', () => {
  it('khẩu hiệu một dòng, tối đa 60', () => {
    expect(normalizeMotto('Cùng\nra  khơi')).toEqual({ ok: true, text: 'Cùng ra khơi' });
    expect(normalizeMotto('x'.repeat(60)).ok).toBe(true);
    expect(normalizeMotto('x'.repeat(61))).toEqual({ ok: false, detail: 'motto:length' });
    expect(normalizeMotto('')).toEqual({ ok: true, text: '' });
  });

  it('độ dài bảo thủ: đếm bản dài hơn (thô hoặc NFC) với khẩu hiệu và bảng tin', () => {
    // "e" + dấu hỏi móc tổ hợp ngoài tiếng Việt (vd. a + U+0308 → ä): NFC ngắn hơn thô
    const decomposed = 'a\u0308'.repeat(31); // thô 62, NFC 31
    expect(normalizeMotto(decomposed)).toEqual({ ok: false, detail: 'motto:length' });
    expect(normalizeNotice('a\u0308'.repeat(151))).toEqual({ ok: false, detail: 'notice:length' });
    expect(normalizeMotto('a\u0308'.repeat(30)).ok).toBe(true);
  });

  it('bảng tin: \\r\\n → \\n, bỏ dòng trống cuối, ≤ 300 ký tự và ≤ 6 dòng', () => {
    expect(normalizeNotice('a  \r\nb\r\n\r\n')).toEqual({ ok: true, text: 'a\nb' });
    expect(normalizeNotice('<b>x</b>')).toEqual({ ok: true, text: '<b>x</b>' });
    expect(normalizeNotice('1\n2\n3\n4\n5\n6').ok).toBe(true);
    expect(normalizeNotice('1\n2\n3\n4\n5\n6\n7')).toEqual({ ok: false, detail: 'notice:lines' });
    expect(normalizeNotice('x'.repeat(300)).ok).toBe(true);
    expect(normalizeNotice('x'.repeat(301))).toEqual({ ok: false, detail: 'notice:length' });
    expect(normalizeNotice('a‮b')).toEqual({ ok: true, text: 'ab' });
    expect(normalizeNotice('')).toEqual({ ok: true, text: '' });
  });
});

describe('khớp luật server (khoảng trắng, từ dành riêng)', () => {
  it('tab/xuống dòng/NEL thành dấu cách trước khi xoá ký tự điều khiển', () => {
    expect(normalizeGuildName('Hải\tÂu')).toEqual(expect.objectContaining({ ok: true, name: 'Hải Âu' }));
    expect(normalizeGuildName('Hải\u0085Âu')).toEqual(expect.objectContaining({ ok: true, name: 'Hải Âu' }));
    expect(normalizeMotto('a\tb\u0085c')).toEqual({ ok: true, text: 'a b c' });
  });
  it('khoá nguyên bằng từ dành riêng bị chặn; emoji bị từ chối ở tên, cho phép ở khẩu hiệu', () => {
    expect(normalizeGuildName('Máy Chủ')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'reserved' });
    expect(normalizeGuildName('Bão😀')).toEqual({ ok: false, code: 'guildNameInvalid', detail: 'chars' });
    expect(normalizeMotto('Sóng 🌊').ok).toBe(true);
  });
});
