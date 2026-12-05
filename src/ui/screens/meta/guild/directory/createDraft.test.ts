import { describe, expect, it } from 'vitest';
import {
  EMPTY_CREATE_DRAFT, checkMotto, checkName, createCreateDraftStore, isMottoServerError, missingMaterials, serverNameIssue, submitBlock,
} from './createDraft';
import { gridKeyTarget, listKeyTarget } from './directoryLogic';

describe('createDraft store', () => {
  it('giữ bản nháp qua lần dựng lại và xoá khi reset', () => {
    const store = createCreateDraftStore();
    store.set({ name: 'Hải Âu', emblemId: 'buom', motto: 'Ra khơi' });
    let seen = 0;
    const off = store.subscribe(() => { seen += 1; });
    store.set({ motto: 'Gió thuận' });
    expect(seen).toBe(1);
    off();
    expect(store.get()).toEqual({ name: 'Hải Âu', emblemId: 'buom', motto: 'Gió thuận' });
    store.reset();
    expect(store.get()).toEqual(EMPTY_CREATE_DRAFT);
    expect(EMPTY_CREATE_DRAFT.emblemId).toBe('neo');
  });
});

describe('checkName (cùng luật 2.2)', () => {
  it('hợp lệ: chuẩn hoá khoảng trắng', () => {
    expect(checkName('  Hải   Âu  ')).toEqual({ ok: true, name: 'Hải Âu' });
    expect(checkName('Bigman')).toEqual({ ok: true, name: 'Bigman' });
  });
  it('quá ngắn / quá dài / khoá quá ngắn', () => {
    expect(checkName('Ab')).toEqual({ ok: false, issue: 'length' });
    expect(checkName('A B')).toEqual({ ok: false, issue: 'length' });
    expect(checkName('')).toEqual({ ok: false, issue: 'length' });
    expect(checkName('a'.repeat(17))).toEqual({ ok: false, issue: 'length' });
  });
  it('ký tự không cho phép', () => {
    expect(checkName('Bão☠')).toEqual({ ok: false, issue: 'chars' });
    expect(checkName('Bang<b>')).toEqual({ ok: false, issue: 'chars' });
  });
  it('từ dành riêng', () => {
    expect(checkName('Đội GM')).toEqual({ ok: false, issue: 'reserved' });
    expect(checkName('Admin Club')).toEqual({ ok: false, issue: 'reserved' });
    expect(checkName('Badminton').ok).toBe(true); // từ ngắn nằm trong từ dài hơn không bị chặn
  });
  it('xoá ký tự rộng 0 trước khi kiểm', () => {
    expect(checkName('Hải​Âu')).toEqual({ ok: true, name: 'HảiÂu' });
  });
});

describe('checkMotto', () => {
  it('cho phép rỗng, gộp xuống dòng, chặn > 60', () => {
    expect(checkMotto('')).toEqual({ ok: true, text: '' });
    expect(checkMotto('a\nb')).toEqual({ ok: true, text: 'a b' });
    expect(checkMotto('x'.repeat(61))).toEqual({ ok: false, issue: 'length' });
    expect(checkMotto('x'.repeat(60)).ok).toBe(true);
  });
});

describe('lỗi server', () => {
  it('đổi mã lỗi thành lỗi cạnh ô tên', () => {
    expect(serverNameIssue('guildNameTaken', null)).toBe('taken');
    expect(serverNameIssue('guildNameInvalid', 'reserved')).toBe('reserved');
    expect(serverNameIssue('guildNameInvalid', 'chars')).toBe('chars');
    expect(serverNameIssue('guildNameInvalid', 'zzz')).toBe('length');
    expect(serverNameIssue('rateLimited', null)).toBeNull();
    expect(serverNameIssue(null, null)).toBeNull();
  });
  it('lỗi khẩu hiệu', () => {
    expect(isMottoServerError('guildTextInvalid', 'motto:length')).toBe(true);
    expect(isMottoServerError('guildTextInvalid', 'notice:length')).toBe(false);
    expect(isMottoServerError('guildNameInvalid', 'motto:length')).toBe(false);
  });
});

describe('phí và nút gửi', () => {
  it('missingMaterials', () => {
    expect(missingMaterials(120, 500)).toBe(380);
    expect(missingMaterials(500, 500)).toBe(0);
    expect(missingMaterials(900, 500)).toBe(0);
  });
  const ok = { nameOk: true, mottoOk: true, cooldownMs: 0, materials: 800, cost: 500, busy: false };
  it('thứ tự lý do khoá', () => {
    expect(submitBlock(ok)).toBeNull();
    expect(submitBlock({ ...ok, busy: true, nameOk: false })).toBe('busy');
    expect(submitBlock({ ...ok, nameOk: false, materials: 0 })).toBe('name');
    expect(submitBlock({ ...ok, mottoOk: false })).toBe('motto');
    expect(submitBlock({ ...ok, cooldownMs: 5000, materials: 0 })).toBe('cooldown');
    expect(submitBlock({ ...ok, materials: 499 })).toBe('short');
  });
});

describe('bàn phím', () => {
  it('danh sách: lên/xuống không vòng, Home/End', () => {
    expect(listKeyTarget('ArrowDown', 0, 3)).toBe(1);
    expect(listKeyTarget('ArrowDown', 2, 3)).toBe(2);
    expect(listKeyTarget('ArrowUp', 0, 3)).toBe(0);
    expect(listKeyTarget('ArrowUp', 2, 3)).toBe(1);
    expect(listKeyTarget('Home', 2, 3)).toBe(0);
    expect(listKeyTarget('End', 0, 3)).toBe(2);
    expect(listKeyTarget('a', 0, 3)).toBeNull();
    expect(listKeyTarget('ArrowDown', 0, 0)).toBeNull();
  });
  it('lưới huy hiệu 6 cột: trái/phải vòng, lên/xuống nhảy hàng', () => {
    expect(gridKeyTarget('ArrowRight', 11, 12, 6)).toBe(0);
    expect(gridKeyTarget('ArrowLeft', 0, 12, 6)).toBe(11);
    expect(gridKeyTarget('ArrowDown', 2, 12, 6)).toBe(8);
    expect(gridKeyTarget('ArrowDown', 8, 12, 6)).toBe(8);
    expect(gridKeyTarget('ArrowUp', 8, 12, 6)).toBe(2);
    expect(gridKeyTarget('ArrowUp', 2, 12, 6)).toBe(2);
    expect(gridKeyTarget('End', 0, 12, 6)).toBe(11);
    expect(gridKeyTarget('x', 0, 12, 6)).toBeNull();
  });
});
