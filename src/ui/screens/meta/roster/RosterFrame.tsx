import type { ReactElement, ReactNode } from 'react';
import { Icon, ResourceChip, t, useProfileView } from '../_shared/platform';
import { ScreenFrame } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { RosterList, useRosterModel } from './RosterList';
import './roster.css';

export interface RosterFrameProps {
  /** `roster` → `screen-roster`; `hero` → `screen-hero`. */
  name: 'roster' | 'hero';
  /** Thuỷ thủ đang xem (chỉ ở route hero). */
  currentHeroId?: string;
  /** Nội dung chi tiết. Không có → khối giữ chỗ (≥ 1200). */
  detail?: ReactNode;
  /** Thông báo hướng dẫn trên cùng; nhận `listEmpty` để nút chính không trùng nút "Xoá bộ lọc". */
  notices?: (listEmpty: boolean) => ReactNode;
}

/**
 * Khung chính–phụ dùng chung của `RosterScreen` và `HeroScreen` (đặc tả 4.5/4.6):
 * ≥ 1200: danh sách (cột 1–4, dính + cuộn trong cột) và chi tiết/giữ chỗ (cột 5–12);
 * dưới 1200: `#/roster` là danh sách toàn trang, `#/roster/<id>` là trang chi tiết riêng.
 */
export function RosterFrame({ name, currentHeroId, detail, notices }: RosterFrameProps): ReactElement {
  const bp = useBreakpoint();
  const { profile } = useProfileView();
  const model = useRosterModel();
  const wide = bp === 'desktop';
  const showList = wide || name === 'roster';
  const showDetail = wide || name === 'hero';
  return (
    <ScreenFrame
      name={name}
      title={t('nav.roster')}
      subtitle={t('roster.subtitle', { owned: model.ownedTotal, total: model.total })}
      actions={<ResourceChip kind="materials" value={profile.resources.materials} />}
    >
      <div className="mt-layout mt-roster__layout">
        {notices ? (name === 'roster' ? notices(model.shown === 0) : null) : null}
        {showList ? (
          <div className="mt-roster__listcol">
            <RosterList model={model} currentHeroId={currentHeroId} emptyClearPrimary={name === 'roster'} />
          </div>
        ) : null}
        {showDetail ? (
          <div className="mt-roster__detailcol">{detail ?? <RosterPlaceholder model={model} />}</div>
        ) : null}
      </div>
    </ScreenFrame>
  );
}

function RosterPlaceholder({ model }: { model: ReturnType<typeof useRosterModel> }): ReactElement {
  return (
    <div className="mt-roster__placeholder" data-testid="roster-placeholder">
      <Icon name="roster" size={48} />
      <p className="mt-roster__placeholder-title">{t('roster.placeholder.title')}</p>
      <ul className="mt-roster__placeholder-stats">
        <li className="num">{t('roster.placeholder.upgradable', { n: model.upgradableTotal })}</li>
        <li className="num">{t('roster.placeholder.missing', { n: model.missingTotal })}</li>
      </ul>
    </div>
  );
}
