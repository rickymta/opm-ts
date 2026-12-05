import { Fragment, type ReactElement } from 'react';
import type { UpcomingTurn } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { UnitDirectoryEntry } from '../../../state/types';
import type { SceneUnit } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { Portrait } from '../../art/Portrait';
import type { PortraitSize } from '../../art/types';
import './Hud.css';

export interface UpcomingStripProps {
  upcoming: readonly UpcomingTurn[];
  units: readonly SceneUnit[];
  directory: Record<string, UnitDirectoryEntry>;
  /** Huấn luyện viên đang chỉ vào dải này. */
  coach?: boolean;
  /** Cỡ chân dung (mặc định xs = 28px; cảnh sân khấu dùng md rồi chỉnh bằng CSS). */
  portraitSize?: PortraitSize;
  /** Cảnh sân khấu: chữ dùng `.st-outline` của bộ kit. */
  outlined?: boolean;
}

export function UpcomingStrip({ upcoming, units, directory, coach, portraitSize = 'xs', outlined }: UpcomingStripProps): ReactElement {
  const byUid = new Map(units.map((u) => [u.uid, u]));
  const rows = upcoming.map((turn, i) => {
    const unit = byUid.get(turn.uid);
    const dir = directory[turn.uid];
    const defId = unit?.defId ?? dir?.defId ?? '';
    const nameKey = unit?.nameKey ?? dir?.nameKey ?? '';
    const side = unit?.side ?? dir?.side ?? 'enemy';
    return { turn, i, unit, defId, nameKey, side };
  });
  let prevRound: number | null = null;
  return (
    <nav className="bt-upcoming" aria-label={t('battle.upcoming.title')}>
      <span className={outlined ? 'bt-upcoming__title st-outline' : 'bt-upcoming__title'}>{t('battle.upcoming.title')}</span>
      <ol className="bt-upcoming__list" data-testid="upcoming" data-coach-target={coach ? '' : undefined}>
        {rows.map(({ turn, i, unit, defId, nameKey, side }) => {
          const name = nameKey ? t(nameKey) : turn.uid;
          const sideText = t(side === 'ally' ? 'battle.upcoming.ally' : 'battle.upcoming.enemy');
          const label = t('battle.upcoming.item', {
            index: i + 1,
            name,
            side: sideText,
            round: turn.round,
            projected: turn.projected ? t('battle.upcoming.projected') : '',
          });
          const showSep = prevRound !== null && prevRound !== turn.round;
          prevRound = turn.round;
          return (
            <Fragment key={`${turn.uid}-${turn.round}`}>
              {showSep ? (
                <li className="bt-upcoming__sep num" aria-hidden="true">
                  {t('battle.upcoming.round', { n: turn.round })}
                </li>
              ) : null}
              <li
                className="bt-upcoming__item"
                data-side={side}
                data-current={i === 0 ? '' : undefined}
                data-projected={turn.projected ? '' : undefined}
                data-dead={unit && !unit.alive ? '' : undefined}
                aria-label={label}
                aria-current={i === 0 ? 'step' : undefined}
              >
                <span className="bt-upcoming__portrait" aria-hidden="true">
                  <Portrait defId={defId} size={portraitSize} side={side} boss={unit?.isBoss} dimmed={!!unit && !unit.alive} />
                  <Icon name={side === 'ally' ? 'user' : 'skull'} size={10} className="bt-upcoming__glyph" />
                </span>
                <span className={outlined ? 'bt-upcoming__name st-outline' : 'bt-upcoming__name'} aria-hidden="true">{name}</span>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
