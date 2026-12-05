import { describe, expect, it } from 'vitest';
import { PROFILE_VERSION } from '../contracts/profile';
import { checkCompat, hasPath } from './compat';

const catalog = { guild: { unlockStageId: 'z1s4' }, balance: { supply: { x: 1 } } };
const view = (version = PROFILE_VERSION) => ({
  profile: { version, supply: { collectCount: 0 } },
  derived: { supply: { unlocked: false } },
  serverNow: '2026-01-01T00:00:00.000Z',
});

describe('checkCompat', () => {
  it('đủ khối + đúng phiên bản → ok', () => {
    expect(checkCompat({ catalog, view: view() })).toEqual({ status: 'ok' });
  });

  it('chưa có gì để kiểm → ok (chưa đủ dữ liệu thì không báo lỗi)', () => {
    expect(checkCompat({})).toEqual({ status: 'ok' });
    expect(checkCompat({ catalog: null, view: null })).toEqual({ status: 'ok' });
  });

  it('chỉ nội dung: thiếu guild / balance.supply → incomplete kèm danh sách', () => {
    const r = checkCompat({ catalog: { balance: {} } });
    expect(r).toMatchObject({ status: 'incomplete', serverVersion: null, clientVersion: PROFILE_VERSION });
    if (r.status !== 'ok') expect(r.missing).toEqual(['catalog.guild', 'catalog.balance.supply']);
  });

  it('máy chủ cũ: version nhỏ hơn + thiếu khối → serverOlder, vẫn liệt kê khối thiếu', () => {
    const old = { profile: { version: PROFILE_VERSION - 1 }, derived: {} };
    const r = checkCompat({ catalog: { balance: {} }, view: old });
    expect(r.status).toBe('serverOlder');
    if (r.status !== 'ok') {
      expect(r.serverVersion).toBe(PROFILE_VERSION - 1);
      expect(r.missing).toEqual(expect.arrayContaining(['catalog.guild', 'view.derived.supply', 'view.serverNow', 'view.profile.supply']));
    }
  });

  it('máy chủ mới hơn → serverNewer (kể cả khi đủ khối)', () => {
    expect(checkCompat({ catalog, view: view(PROFILE_VERSION + 1) }).status).toBe('serverNewer');
  });

  it('đúng phiên bản nhưng thiếu khối → incomplete', () => {
    const v = view();
    delete (v as { serverNow?: string }).serverNow;
    const r = checkCompat({ catalog, view: v });
    expect(r.status).toBe('incomplete');
    if (r.status !== 'ok') expect(r.missing).toEqual(['view.serverNow']);
  });

  it('khối là null cũng tính là thiếu', () => {
    const r = checkCompat({ catalog: { guild: null, balance: { supply: {} } } });
    expect(r.status).toBe('incomplete');
  });
});

describe('hasPath', () => {
  it('đi qua đối tượng; dừng an toàn ở giá trị nguyên thuỷ/undefined', () => {
    expect(hasPath({ a: { b: 0 } }, 'a.b')).toBe(true);
    expect(hasPath({ a: 3 }, 'a.b')).toBe(false);
    expect(hasPath(undefined, 'a')).toBe(false);
  });
});
