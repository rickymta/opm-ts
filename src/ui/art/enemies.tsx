/**
 * Chân dung kẻ địch (và vật cần giữ Đèn Hiệu) — gộp theo ID từ ba tệp khu.
 * Hình vẽ nằm ở `enemiesHarbor.tsx` (khu 1), `enemiesReef.tsx` (khu 2), `enemiesStorm.tsx` (khu 3).
 */
import { harborPortraits } from './enemiesHarbor';
import { reefPortraits } from './enemiesReef';
import { stormPortraits } from './enemiesStorm';
import type { EnemyPortraits } from './types';

export const enemyPortraits: EnemyPortraits = {
  ...harborPortraits,
  ...reefPortraits,
  ...stormPortraits,
};
