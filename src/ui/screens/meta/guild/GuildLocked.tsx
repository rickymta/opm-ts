/**
 * Trạng thái KHOÁ của Bang Hội (docs/DAC-TA-BANG-HOI.md 6.2): lý do + chip tiến độ "{x}/{y} màn" + nút "Tới màn {mã}".
 * Một component cho cả hai đường vẽ (`layout`): `stage` = cửa sổ `.st-window` rộng 640 trên lớp tối; `page` = thẻ trong trang.
 * testid: `guild-locked`, `guild-locked-progress`, `guild-locked-next`.
 */
import type { ReactElement } from 'react';
import { Icon, LinkButton, t } from '../_shared/platform';
import { StageCta } from '../../../stage';
import './GuildLocked.css';
import type { GuildLockInfo } from './useGuildController';

export function GuildLocked(props: { layout: 'stage' | 'page'; lock: GuildLockInfo }): ReactElement {
  const { lock } = props;
  const progress = (
    <span className="st-chip st-chip--lock gd-locked__chip" data-testid="guild-locked-progress">
      <Icon name="lock" size={18} />
      {lock.progressText}
    </span>
  );
  if (props.layout === 'stage') {
    return (
      <>
        <div className="gd-dim" aria-hidden="true" />
        <div className="st-window gd-lk" data-testid="guild-locked">
          <h2 className="st-plate st-window__title gd-lk__plate">{t('guild.locked.title')}</h2>
          <Icon name="lock" size={56} className="gd-lk__lock" />
          <p className="gd-lk__text">{t('guild.locked.text')}</p>
          <p className="gd-lk__reason">{lock.reason}</p>
          <span className="st-chip st-chip--brass gd-lk__chip num" data-testid="guild-locked-progress">
            {lock.progressText}
          </span>
          {lock.target ? (
            <StageCta to={lock.target} icon="campaign" className="btn--primary gd-lk__cta" testId="guild-locked-next">
              {lock.goLabel}
            </StageCta>
          ) : null}
        </div>
      </>
    );
  }
  return (
    <section className="panel panel--default gd-rlocked" data-testid="guild-locked" aria-labelledby="gd-locked-h">
      <header className="panel__head">
        <h2 className="panel__title" id="gd-locked-h">{t('guild.locked.title')}</h2>
      </header>
      <div className="panel__body gd-rlocked__body">
        <p>{t('guild.locked.text')}</p>
        <p className="gd-rlocked__reason"><Icon name="lock" size={20} />{lock.reason}</p>
        {progress}
        {lock.target ? (
          <LinkButton to={lock.target} variant="primary" icon="campaign" data-testid="guild-locked-next">
            {lock.goLabel}
          </LinkButton>
        ) : null}
      </div>
    </section>
  );
}
