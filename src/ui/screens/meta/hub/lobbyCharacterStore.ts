/**
 * Lưu lựa chọn nhân vật sảnh theo TỪNG tài khoản trong localStorage của thiết bị (cài đặt phía server không có trường này
 * và task này không đổi server). Cửa hàng nhỏ có đăng ký lắng nghe để sảnh cảnh, thẻ người chơi và sảnh web cũ cập nhật ngay.
 */
import { DEFAULT_CHARACTER_ID, isSelectable } from './lobbyCharacters';

export const CHARACTER_KEY_PREFIX = 'bsb.lobby.character.';

type CharacterStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function characterStorageKey(userId: string): string {
  return `${CHARACTER_KEY_PREFIX}${userId}`;
}

/** Đọc id đã lưu; thiếu / lỗi / không còn chọn được → mặc định. */
export function readCharacterId(storage: CharacterStorage | undefined, userId: string): string {
  try {
    const raw = storage?.getItem(characterStorageKey(userId));
    return raw && isSelectable(raw) ? raw : DEFAULT_CHARACTER_ID;
  } catch {
    return DEFAULT_CHARACTER_ID;
  }
}

export interface LobbyCharacterStore {
  get(userId: string): string;
  /** `false` khi id không chọn được (không ghi gì). */
  set(userId: string, id: string): boolean;
  subscribe(listener: () => void): () => void;
}

function defaultStorage(): CharacterStorage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function createLobbyCharacterStore(storage: CharacterStorage | undefined = defaultStorage()): LobbyCharacterStore {
  const listeners = new Set<() => void>();
  // Bộ nhớ trong để vẫn đổi được khi localStorage bị chặn (chỉ mất việc nhớ sau khi tải lại).
  const memory = new Map<string, string>();
  return {
    get(userId) {
      return memory.get(userId) ?? readCharacterId(storage, userId);
    },
    set(userId, id) {
      if (!isSelectable(id)) return false;
      memory.set(userId, id);
      try {
        storage?.setItem(characterStorageKey(userId), id);
      } catch {
        /* localStorage bị chặn / đầy: giữ trong bộ nhớ */
      }
      for (const listener of [...listeners]) listener();
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const lobbyCharacterStore = createLobbyCharacterStore();
