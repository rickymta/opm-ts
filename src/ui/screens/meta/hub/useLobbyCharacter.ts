import { useSyncExternalStore } from 'react';
import { useProfileView } from '../_shared/platform';
import { characterById } from './lobbyCharacters';
import type { LobbyCharacter } from './lobbyCharacters';
import { lobbyCharacterStore } from './lobbyCharacterStore';

/** Nhân vật sảnh của tài khoản hiện tại (đã lưu theo thiết bị) + hàm đổi. Dùng chung cho sảnh cảnh và sảnh web cũ. */
export function useLobbyCharacter(): { character: LobbyCharacter; choose: (id: string) => boolean } {
  const userId = useProfileView().user.id;
  const id = useSyncExternalStore(
    lobbyCharacterStore.subscribe,
    () => lobbyCharacterStore.get(userId),
    () => lobbyCharacterStore.get(userId),
  );
  return { character: characterById(id), choose: (next) => lobbyCharacterStore.set(userId, next) };
}
