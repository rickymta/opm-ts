import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { characterById, DEFAULT_CHARACTER_ID, hasAnimations, isSelectable, LOBBY_CHARACTERS } from './lobbyCharacters';
import { characterStorageKey, createLobbyCharacterStore, readCharacterId } from './lobbyCharacterStore';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe('lobbyCharacters', () => {
  it('mặc định là Coby và id lạ rơi về mặc định', () => {
    expect(DEFAULT_CHARACTER_ID).toBe('coby');
    expect(characterById('coby').id).toBe('coby');
    expect(characterById('khong-co').id).toBe('coby');
    expect(characterById(null).id).toBe('coby');
  });

  it('id không trùng và mọi nhân vật chọn được đều có đủ bộ hoạt ảnh', () => {
    const ids = LOBBY_CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of LOBBY_CHARACTERS) expect(isSelectable(c.id)).toBe(hasAnimations(c));
    expect(isSelectable('coby')).toBe(true);
    expect(isSelectable('khong-co')).toBe(false);
  });
});

describe('lobbyCharacterStore', () => {
  it('chưa lưu → Coby; đọc theo từng tài khoản', () => {
    const storage = fakeStorage({ [characterStorageKey('u1')]: 'mihawk' });
    expect(readCharacterId(storage, 'u1')).toBe('mihawk');
    expect(readCharacterId(storage, 'u2')).toBe('coby');
  });

  it('id đã lưu mà không còn chọn được → Coby', () => {
    const storage = fakeStorage({ [characterStorageKey('u1')]: 'da-bi-go' });
    expect(readCharacterId(storage, 'u1')).toBe('coby');
  });

  it('set ghi vào storage, báo người nghe và từ chối id không chọn được', () => {
    const storage = fakeStorage();
    const store = createLobbyCharacterStore(storage);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    expect(store.set('u1', 'jinbe')).toBe(true);
    expect(storage.data[characterStorageKey('u1')]).toBe('jinbe');
    expect(store.get('u1')).toBe('jinbe');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.set('u1', 'khong-co')).toBe(false);
    expect(store.get('u1')).toBe('jinbe');
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    store.set('u1', 'coby');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('storage ném lỗi vẫn đổi được trong phiên', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const store = createLobbyCharacterStore(broken);
    expect(store.get('u1')).toBe('coby');
    expect(store.set('u1', 'kuma')).toBe(true);
    expect(store.get('u1')).toBe('kuma');
  });
});

describe('tài nguyên ảnh của lobbyCharacters', () => {
  it('mọi tệp ảnh được tham chiếu đều tồn tại trong public/art', () => {
    const dir = join(dirname(fileURLToPath(import.meta.url)), '../../../../../public/art');
    const files = new Set(readdirSync(dir));
    const missing: string[] = [];
    for (const c of LOBBY_CHARACTERS) {
      const refs = [c.idle, c.formation, c.run, c.actions?.attack, c.actions?.skill].filter((x): x is string => Boolean(x));
      for (const ref of refs) if (!files.has(ref)) missing.push(`${c.id}: ${ref}`);
    }
    expect(missing).toEqual([]);
  });
});
