/**
 * Cảnh BANG HỘI trên "cửa sổ game" (sân khấu 1600 × 900–1000), đăng ký `SCENES.guild` (cùng khoá cho mọi tab nên đổi tab không dựng lại cảnh).
 * KHUNG: `SceneFrame name="guild"` + chọn chế độ theo `useGuildController` (khoá / đang tải / lỗi / thư mục / sảnh); sảnh có dải tab
 * (kit `StageTabs`, tablist) và một thân tab (`guild-hall` > `guild-panel-<tab>`) lấy panel từ `panels.ts`. Mỗi tab có tệp riêng
 * (xem tiêu đề từng tệp: việc phải làm theo đặc tả). Logic không nằm ở đây — cảnh không gọi `game.commands`.
 * Thân tab là lớp `position: absolute; inset: 0` (toạ độ trong đặc tả 6.3/6.4 tính theo sân khấu: top 190 …); dải tab nằm TRÊN lớp đó.
 */
import type { ReactElement } from 'react';
import { Icon, t } from '../_shared/platform';
import type { IconName } from '../_shared/platform';
import type { GuildTab } from '../../../../contracts/guild';
import { SceneFrame, StageCta, StageTabPanel, StageTabs } from '../../../stage';
import { GuildDirectoryScenePanel } from './directory/GuildDirectoryPanel';
import { GuildLocked } from './GuildLocked';
import { GUILD_TAB_PANELS } from './panels';
import { useGuildController } from './useGuildController';
import type { GuildFrameController } from './useGuildController';
import './GuildScene.css';

const TAB_ICON: Record<GuildTab, IconName> = {
  hall: 'guild', members: 'user', quests: 'quest', boss: 'boss', shop: 'materials', log: 'book',
};
const TAB_BASE = 'guild';

function HallFrame({ c }: { c: GuildFrameController }): ReactElement {
  const { Scene } = GUILD_TAB_PANELS[c.tab];
  return (
    <>
      <div className="gd-tabs">
        <StageTabs
          idBase={TAB_BASE}
          label={t('guild.tabs.label')}
          testId="guild-tabs"
          value={c.tab}
          onChange={(id) => c.selectTab(id as GuildTab)}
          tabs={c.tabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            icon: TAB_ICON[tab.id],
            badge: tab.dot ? '!' : undefined,
            testId: `guild-tab-${tab.id}`,
          }))}
        />
      </div>
      <div className="gd-hall" data-testid="guild-hall">
        <StageTabPanel idBase={TAB_BASE} id={c.tab} value={c.tab} className="gd-panel" testId={`guild-panel-${c.tab}`}>
          <Scene />
        </StageTabPanel>
      </div>
    </>
  );
}

export function GuildScene(): ReactElement {
  const c = useGuildController();
  const subtitle = c.walletText ? (
    <span className="st-chip st-chip--brass" data-testid="guild-wallet-chip" data-wallet={c.wallet ?? undefined}>
      <Icon name="guild" size={18} />
      {c.walletText}
    </span>
  ) : undefined;
  const hall = c.mode === 'hall';
  return (
    <SceneFrame name="guild" title={t('guild.title')} subtitle={subtitle} backdrop={hall ? 'cabin' : 'sea'} tone={hall ? 'day' : 'dusk'}>
      {c.mode === 'locked' ? <GuildLocked layout="stage" lock={c.lock} /> : null}
      {c.mode === 'loading' ? (
        <div className="st-window gd-state" role="status" data-testid="guild-loading">
          <p className="gd-state__text"><Icon name="hourglass" size={30} />{t('guild.loading')}</p>
        </div>
      ) : null}
      {c.mode === 'error' ? (
        <div className="st-window gd-state" role="alert" data-testid="guild-error">
          <p className="gd-state__text"><Icon name="warning" size={30} />{t('guild.frame.error')}</p>
          <p className="gd-state__hint">{t('guild.frame.errorHint')}</p>
          <StageCta size="sm" icon="retry" className="btn--primary" busy={c.retrying} onClick={() => void c.retry()} testId="guild-retry">
            {t('common.retry')}
          </StageCta>
        </div>
      ) : null}
      {c.mode === 'directory' ? <GuildDirectoryScenePanel /> : null}
      {hall ? <HallFrame c={c} /> : null}
    </SceneFrame>
  );
}
