import { useState, type ReactElement } from 'react';
import { t } from '../../../i18n';
import type { ContentIndex, SceneUnit, UnitDirectoryEntry } from '../../../state/types';
import { Icon } from '../../art/Icon';
import type { IconName } from '../../art/Icon';
import { Button, Dialog } from '../../components';
import './Hud.css';

export interface IntentPanelProps {
  units: readonly SceneUnit[];
  directory: Record<string, UnitDirectoryEntry>;
  content: ContentIndex;
  /** Điện thoại: một dòng tóm tắt "n đòn sắp tới" + nút "Xem" mở danh sách. */
  compact: boolean;
  /** uid các đơn vị đang được nhấn mạnh (hợp vùng ảnh hưởng của cả nhóm). */
  onFocusUnit: (uids: readonly string[] | null) => void;
  /** Cảnh sân khấu: danh sách luôn xếp dọc (cả trong hộp thoại) bất kể khổ viewport thật. */
  stage?: boolean;
}

interface Entry {
  key: string;
  uids: string[];
  label: string;
  skill: string;
  shape: IconName | null;
  pierce: boolean;
  link: string;
}

/** Banner ý định: boss trước; đơn vị thường cùng kỹ năng gộp thành một mục có số lượng. */
export function IntentPanel({ units, directory, content, compact, onFocusUnit, stage }: IntentPanelProps): ReactElement | null {
  const [open, setOpen] = useState(false);
  const withIntent = units.filter((u) => u.alive && u.intent);
  if (withIntent.length === 0) return null;

  const nameOf = (uid: string | null): string => {
    if (!uid) return '';
    const u = units.find((x) => x.uid === uid);
    if (u) return t(u.nameKey);
    const d = directory[uid];
    return d ? t(d.nameKey) : uid;
  };

  const build = (members: SceneUnit[], key: string): Entry | null => {
    const intent = members[0].intent;
    if (!intent) return null;
    const skill = content.skill(intent.skillId);
    const shape = skill?.targeting?.shape ?? null;
    const names = [...new Set(members.map((m) => t(m.nameKey)))].join(', ');
    const links = new Set(members.map((m) => m.intent?.linkUid ?? ''));
    const link = links.size === 1 ? [...links][0] : '';
    return {
      key,
      uids: members.map((m) => m.uid),
      label: members.length > 1 ? t('battle.intent.count', { name: names, n: members.length }) : names,
      skill: skill ? t(skill.nameKey) : intent.skillId,
      shape,
      pierce: !!skill?.targeting?.pierce,
      link: link ? nameOf(link) : '',
    };
  };

  const entries: Entry[] = [];
  for (const u of withIntent) {
    if (!u.isBoss) continue;
    const e = build([u], u.uid);
    if (e) entries.push(e);
  }
  const groups = new Map<string, SceneUnit[]>();
  for (const u of withIntent) {
    if (u.isBoss || !u.intent) continue;
    const g = groups.get(u.intent.skillId);
    if (g) g.push(u);
    else groups.set(u.intent.skillId, [u]);
  }
  for (const [skillId, members] of groups) {
    const e = build(members, `g-${skillId}`);
    if (e) entries.push(e);
  }

  const lines = (
    <ul className="bt-intent__list" id="bt-intent-list" data-layout={stage ? 'stage' : undefined}>
        {entries.map((e) => {
          const head = t('battle.intent.line', { name: e.label, skill: e.skill });
          const line = e.shape ? `${head}, ${t(`shape.${e.shape}`)}` : head;
          const full = [
            line,
            e.pierce ? t('shape.pierce') : '',
            e.link ? t('battle.intent.link', { name: e.link }) : '',
          ].filter(Boolean).join(' · ');
          return (
            <li
              key={e.key}
              className="bt-intent__line"
              tabIndex={0}
              data-uid={e.uids[0]}
              title={full}
              aria-label={full}
              onMouseEnter={() => onFocusUnit(e.uids)}
              onMouseLeave={() => onFocusUnit(null)}
              onFocus={() => onFocusUnit(e.uids)}
              onBlur={() => onFocusUnit(null)}
            >
              <Icon name="warning" size={16} className="bt-intent__icon" />
              {e.shape ? <Icon name={e.shape} size={16} className="bt-intent__shape" /> : null}
              <span className="bt-intent__text">{line}</span>
              {e.pierce ? (
                <span className="bt-intent__pierce">
                  <Icon name="pierce" size={14} />
                  <span className="bt-intent__ptext">{t('shape.pierce')}</span>
                </span>
              ) : null}
              {e.link ? (
                <span className="bt-intent__link">
                  <Icon name="signal" size={14} />
                  {t('battle.intent.link', { name: e.link })}
                </span>
              ) : null}
            </li>
          );
        })}
    </ul>
  );

  if (compact) {
    return (
      <section className="bt-intent" data-testid="boss-intent" data-compact="" data-layout={stage ? 'stage' : undefined} aria-label={t('battle.intent.title')}>
        <p className="bt-intent__summary">
          <Icon name="warning" size={16} className="bt-intent__icon" />
          <span className="bt-intent__text">{t('battle.intent.summary', { n: withIntent.length })}</span>
        </p>
        {stage ? (
          <button type="button" className="st-btn st-btn--sm" aria-haspopup="dialog" data-testid="intent-view" onClick={() => setOpen(true)}>
            <Icon name="info" size={18} />
            {t('battle.intent.view')}
          </button>
        ) : (
          <Button variant="secondary" size="sm" icon="info" aria-haspopup="dialog" data-testid="intent-view" onClick={() => setOpen(true)}>
            {t('battle.intent.view')}
          </Button>
        )}
        <Dialog open={open} title={t('battle.intent.title')} onClose={() => setOpen(false)} testId="intent-dialog">
          {lines}
        </Dialog>
      </section>
    );
  }

  return (
    <section className="bt-intent" data-testid="boss-intent" aria-label={t('battle.intent.title')}>
      {lines}
    </section>
  );
}
