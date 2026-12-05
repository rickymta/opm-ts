/**
 * Nhân vật có thể chọn làm đại diện ở sảnh: bộ ảnh hoạt hoạ (đứng thở / chạy / đánh thường / kỹ năng) của từng nhân vật.
 * Dữ liệu thuần (không React) để cửa hộp chọn, sảnh cảnh, sảnh web cũ và test dùng chung một nguồn.
 */
import type { CSSProperties } from 'react';

export const ART = `${import.meta.env.BASE_URL}art/`;

export const PRACTICE_ACTIONS = [
  { id: 'attack', icon: 'attack' },
  { id: 'skill', icon: 'energy' },
] as const;
export type PracticeAction = (typeof PRACTICE_ACTIONS)[number]['id'];
export const ACTIONS_LIST: readonly PracticeAction[] = PRACTICE_ACTIONS.map((entry) => entry.id);

export interface LobbyCharacter {
  id: string;
  name: string;
  idle: string;
  /** Tư thế đội hình (xem thử ở hộp chọn); chỉ có ở nhân vật mà tệp ảnh đã tồn tại. */
  formation?: string;
  run?: string;
  actions?: Record<PracticeAction, string>;
  fullRun?: boolean;
  spriteStyle?: CSSProperties;
}

export const DEFAULT_CHARACTER_ID = 'coby';

const COBY: LobbyCharacter = {
  id: DEFAULT_CHARACTER_ID,
  name: 'Coby',
  idle: 'coby-young-idle.webp',
  formation: 'coby-young-formation.webp',
  run: 'coby-young-run.png',
  actions: {
    attack: 'coby-young-attack.webp',
    skill: 'coby-young-skill.webp',
  },
};

function animated(id: string, name: string, spriteStyle?: CSSProperties, sheet: string = id): LobbyCharacter {
  return {
    id,
    name,
    idle: `${sheet}-idle.webp`,
    formation: `${sheet}-formation.webp`,
    run: `${sheet}-run.webp`,
    actions: { attack: `${sheet}-attack.webp`, skill: `${sheet}-skill.webp` },
    fullRun: true,
    spriteStyle,
  };
}

/** Thứ tự hiển thị trong hộp chọn. Nhân vật thiếu bộ chạy/đòn (không có hiện nay) sẽ hiện "Chưa có hoạt ảnh" và không chọn được. */
export const LOBBY_CHARACTERS: readonly LobbyCharacter[] = [
  COBY,
  animated('akainu', 'Akainu', undefined, 'akainu-v2'),
  {
    id: 'shirohige',
    name: 'Shirohige',
    idle: 'shirohige-idle.webp',
    formation: 'shirohige-formation.webp',
    run: 'shirohige-run.webp',
    actions: { attack: 'shirohige-attack.webp', skill: 'shirohige-skill.webp' },
  },
  animated('mihawk', 'Mihawk'),
  animated('crocodile', 'Crocodile'),
  animated('jinbe', 'Jinbe'),
  animated('moria', 'Gecko Moria'),
  animated('kuma', 'Bartholomew Kuma'),
  animated('hancock', 'Boa Hancock'),
  animated('doflamingo', 'Doflamingo', { scale: 1.15, transformOrigin: '50% 89%' }),
];

/** Có đủ bộ chạy và đòn đánh để hiện hợp lý ở sảnh. */
export function hasAnimations(character: LobbyCharacter): boolean {
  return Boolean(character.run && character.actions);
}

export function isSelectable(id: string): boolean {
  const found = LOBBY_CHARACTERS.find((entry) => entry.id === id);
  return found !== undefined && hasAnimations(found);
}

/** Id lạ / đã bị gỡ → nhân vật mặc định (Coby). */
export function characterById(id: string | null | undefined): LobbyCharacter {
  return LOBBY_CHARACTERS.find((entry) => entry.id === id) ?? LOBBY_CHARACTERS[0]!;
}
