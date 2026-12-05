/**
 * Kiểu route của ứng dụng (router theo hash — hiện thực ở `router.ts`).
 *
 *   #/login                      login
 *   #/intro                      intro
 *   #/                           hub
 *   #/campaign[/<stageId>]       campaign (stageId = màn đang mở bảng chi tiết)
 *   #/roster                     roster
 *   #/roster/<heroId>            hero
 *   #/formation/<mode>/<id>      formation (mode: stage | challenge | arena)
 *   #/battle                     battle
 *   #/result                     result
 *   #/contracts                  contracts
 *   #/arena                      arena
 *   #/supply                     supply (Trạm Tiếp Tế)
 *   #/guild[/<tab>]              guild (Bang Hội; tab: hall | members | quests | boss | shop | log)
 *   #/settings                   settings
 *   #/ending                     ending
 *   #/drill                      drill (màn thử hoạt ảnh Akainu — Thao trường Hải quân)
 *   khác                         notFound
 */
import type { GuildTab } from '../contracts/guild';
import type { BattleMode } from '../contracts/profile';

export type Route =
  | { name: 'login' }
  | { name: 'intro' }
  | { name: 'hub' }
  | { name: 'campaign'; stageId?: string }
  | { name: 'roster' }
  | { name: 'hero'; heroId: string }
  | { name: 'formation'; mode: BattleMode; contentId: string }
  | { name: 'battle' }
  | { name: 'result' }
  | { name: 'contracts' }
  | { name: 'arena' }
  | { name: 'supply' }
  | { name: 'guild'; tab?: GuildTab }
  | { name: 'settings' }
  | { name: 'ending' }
  | { name: 'drill' }
  | { name: 'notFound'; path: string };

export type RouteName = Route['name'];
