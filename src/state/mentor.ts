/** Người hướng dẫn của phần tân thủ (thuần, không React). */
import type { FactionId } from '../contracts/profile';

export type MentorId = 'mentor_common' | 'mentor_marine' | 'mentor_pirate';
export const MENTOR_IDS: readonly MentorId[] = ['mentor_common', 'mentor_marine', 'mentor_pirate'];

/** Người hướng dẫn suy từ phe ĐÃ LƯU trong hồ sơ server (không từ lựa chọn đang xem trước). */
export function mentorIdFor(profile: { faction?: FactionId | null } | null | undefined): MentorId {
  switch (profile?.faction) {
    case 'marine':
      return 'mentor_marine';
    case 'pirate':
      return 'mentor_pirate';
    default:
      return 'mentor_common';
  }
}
