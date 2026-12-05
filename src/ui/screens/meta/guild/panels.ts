/**
 * Bảng tab → panel (khớp `GuildTab` của hợp đồng). Khung `GuildScene` / `GuildScreen` chỉ tra bảng này;
 * mỗi tab nằm trong thư mục RIÊNG với panel cảnh + panel màn đáp ứng + controller (không nhận props).
 */
import type { ComponentType } from 'react';
import type { GuildTab } from '../../../../contracts/guild';
import { BossScenePanel, BossScreenPanel } from './boss/BossPanel';
import { HallScenePanel, HallScreenPanel } from './hall/HallPanel';
import { LogScenePanel, LogScreenPanel } from './log/LogPanel';
import { MembersScenePanel, MembersScreenPanel } from './members/MembersPanel';
import { QuestsScenePanel, QuestsScreenPanel } from './quests/QuestsPanel';
import { ShopScenePanel, ShopScreenPanel } from './shop/ShopPanel';

export interface GuildTabPanels {
  Scene: ComponentType;
  Screen: ComponentType;
}

export const GUILD_TAB_PANELS: Record<GuildTab, GuildTabPanels> = {
  hall: { Scene: HallScenePanel, Screen: HallScreenPanel },
  members: { Scene: MembersScenePanel, Screen: MembersScreenPanel },
  quests: { Scene: QuestsScenePanel, Screen: QuestsScreenPanel },
  boss: { Scene: BossScenePanel, Screen: BossScreenPanel },
  shop: { Scene: ShopScenePanel, Screen: ShopScreenPanel },
  log: { Scene: LogScenePanel, Screen: LogScreenPanel },
};
