import type { ReactElement } from 'react';
import type { TargetOptionView } from '../../../contracts/api';
import type { PreviewEntry } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { SceneUnit, UnitDirectoryEntry } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { StatusChip } from '../../components';
import './Command.css';

export interface PreviewPanelProps {
  target: TargetOptionView;
  units: readonly SceneUnit[];
  directory: Record<string, UnitDirectoryEntry>;
  energyCap: number;
  /** true = đã chốt đích (pending), false = xem thử khi rê chuột. */
  pinned: boolean;
  /** Điện thoại: chip gọn, một vùng cao ~2 dòng. */
  compact?: boolean;
}

function EntryRow({ entry, name }: { entry: PreviewEntry; name: string }): ReactElement {
  const hasDamage = entry.hpLost > 0 || entry.shieldAbsorbed > 0 || entry.damage > 0;
  return (
    <li className="bt-pv__row" data-side={entry.side}>
      <span className="bt-pv__name">{name}</span>
      <span className="bt-pv__effects">
        {hasDamage ? (
          <span className="bt-pv__fx bt-pv__fx--dmg num">
            {t('preview.damage', { n: entry.hpLost })}
            {entry.shieldAbsorbed > 0 ? <span className="bt-pv__abs"> {t('preview.absorbed', { n: entry.shieldAbsorbed })}</span> : null}
          </span>
        ) : null}
        {entry.lethal ? (
          <span className="bt-pv__ko"><Icon name="skull" size={12} />{t('preview.lethal')}</span>
        ) : null}
        {entry.heal > 0 ? <span className="bt-pv__fx bt-pv__fx--heal num">{t('preview.heal', { n: entry.heal })}</span> : null}
        {entry.shield > 0 ? <span className="bt-pv__fx bt-pv__fx--shield num"><Icon name="shield" size={12} />{t('preview.shield', { n: entry.shield })}</span> : null}
        {entry.statuses.map((id) => (
          <StatusChip key={`s-${id}`} status={{ id }} compact={false} />
        ))}
        {entry.possibleStatuses.length > 0 ? (
          <span className="bt-pv__maybe">
            {t('preview.maybe')}
            {entry.possibleStatuses.map((id) => (
              <StatusChip key={`p-${id}`} status={{ id }} compact={false} />
            ))}
          </span>
        ) : null}
      </span>
    </li>
  );
}

export function PreviewPanel({ target, units, directory, energyCap, pinned, compact = false }: PreviewPanelProps): ReactElement {
  const p = target.preview;
  const nameOf = (uid: string): string => {
    const u = units.find((x) => x.uid === uid);
    if (u) return t(u.nameKey);
    const d = directory[uid];
    return d ? t(d.nameKey) : uid;
  };
  return (
    <div className="bt-pv" data-testid="preview" data-compact={compact ? '' : undefined} data-pinned={pinned ? '' : undefined} aria-label={t('preview.title')} role="group">
      {!p.ok && p.lockReason ? <p className="bt-pv__bad"><Icon name="warning" size={14} />{t(`lock.${p.lockReason}`)}</p> : null}
      {p.entries.length > 0 ? (
        <ul className="bt-pv__list">
          {p.entries.map((e) => (
            <EntryRow key={e.uid} entry={e} name={nameOf(e.uid)} />
          ))}
        </ul>
      ) : (
        <p className="bt-pv__none">{t('preview.none')}</p>
      )}
      <p className="bt-pv__energy num">
        <Icon name="energy" size={12} />
        {compact ? t('preview.energyShort', { value: p.energyAfter, cap: energyCap }) : t('preview.energyAfter', { value: p.energyAfter, cap: energyCap })}
      </p>
    </div>
  );
}
