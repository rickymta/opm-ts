import type { ReactElement } from 'react';
import type { UnitView } from '../../../contracts/api';
import type { SkillDef } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { ContentIndex, SceneUnit, UnitDirectoryEntry } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { Portrait } from '../../art/Portrait';
import { HpBar, RoleBadge, StatusChip, Tag } from '../../components';
import { slotPosition } from './unitText';
import './Log.css';

export interface UnitInspectorProps {
  unit: SceneUnit;
  /** Bản view đã chốt của cùng đơn vị (chỉ số hiệu dụng, hồi chiêu) — có thể vắng. */
  uv: UnitView | undefined;
  content: ContentIndex;
  directory: Record<string, UnitDirectoryEntry>;
  units: readonly SceneUnit[];
}

function skillsOf(unit: SceneUnit, uv: UnitView | undefined, content: ContentIndex): SkillDef[] {
  const ids = uv?.skillIds;
  if (ids && ids.length > 0) {
    return ids.map((id) => content.skill(id)).filter((s): s is SkillDef => !!s);
  }
  return content.unitDef(unit.defId)?.skills ?? [];
}

/** Nội dung chi tiết đơn vị (dùng cho cột phải desktop và Dialog trên điện thoại). */
export function UnitInspector({ unit, uv, content, directory, units }: UnitInspectorProps): ReactElement {
  const name = t(unit.nameKey);
  const skills = skillsOf(unit, uv, content);
  const intent = unit.intent;
  const intentSkill = intent ? content.skill(intent.skillId) : undefined;
  const linkName = (uid: string | null): string => {
    if (!uid) return '';
    const u = units.find((x) => x.uid === uid);
    if (u) return t(u.nameKey);
    const d = directory[uid];
    return d ? t(d.nameKey) : uid;
  };
  return (
    <div className="bt-insp" data-testid="unit-inspector" data-uid={unit.uid}>
      <div className="bt-insp__head">
        <Portrait defId={unit.defId} size="lg" side={unit.side} boss={unit.isBoss} dimmed={!unit.alive} />
        <div className="bt-insp__id">
          <h3 className="bt-insp__name">{name}</h3>
          <div className="bt-insp__tags">
            <RoleBadge role={unit.role} />
            <Tag tone="signal">{t('battle.level', { level: unit.level })}</Tag>
            <Tag tone={unit.side === 'ally' ? 'signal' : 'amber'}>{t(unit.side === 'ally' ? 'battle.side.ally' : 'battle.side.enemy')}</Tag>
            {unit.isBoss ? <Tag tone="amber"><Icon name="star" size={12} />{t('battle.boss')}</Tag> : null}
            {unit.summoned ? <Tag><Icon name="plus" size={12} />{t('battle.summoned')}</Tag> : null}
            {unit.alive && unit.covered ? <Tag tone="signal"><Icon name="cover" size={12} />{t('battle.covered')}</Tag> : null}
            {!unit.alive ? <Tag tone="danger"><Icon name="skull" size={12} />{t('battle.ko')}</Tag> : null}
          </div>
          <p className="bt-insp__pos">{slotPosition(unit.slot)}</p>
        </div>
      </div>

      <HpBar hp={unit.hp} maxHp={unit.maxHp} shield={unit.shield} size="md" label={name} showText />
      <p className="bt-insp__hp num">
        {t('battle.hpText', { hp: unit.hp, max: unit.maxHp })}
        {unit.shield > 0 ? ` · ${t('battle.shieldText', { n: unit.shield })}` : ''}
      </p>

      {uv ? (
        <dl className="bt-insp__stats">
          {(['atk', 'def', 'spd'] as const).map((k) => (
            <div key={k} className="bt-insp__stat">
              <dt><Icon name={k} size={14} />{t(`stat.${k}`)}</dt>
              <dd className="num">{uv[k]}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <section className="bt-insp__sec">
        <h4 className="bt-insp__h">{t('battle.inspect.statuses')}</h4>
        {unit.alive && unit.statuses.length > 0 ? (
          <ul className="bt-insp__list">
            {unit.statuses.map((s) => (
              <li key={s.id} className="bt-insp__row">
                <StatusChip status={s} />
                <span className="bt-insp__desc">{t(`status.${s.id}.desc`, { value: s.value })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="bt-insp__none">{t('battle.inspect.noStatus')}</p>
        )}
      </section>

      {skills.length > 0 ? (
        <section className="bt-insp__sec">
          <h4 className="bt-insp__h">{t('battle.inspect.skills')}</h4>
          <ul className="bt-insp__list">
            {skills.map((s) => {
              const cd = uv?.cooldowns[s.id] ?? 0;
              return (
                <li key={s.id} className="bt-insp__skill">
                  <span className="bt-insp__skillname">
                    {t(s.nameKey)}
                    <span className="bt-insp__kind">{t(`battle.kind.${s.kind}`)}</span>
                    {cd > 0 ? <Tag tone="amber"><Icon name="hourglass" size={12} />{t('lock.onCooldown', { n: cd })}</Tag> : null}
                  </span>
                  <span className="bt-insp__desc">{t(s.descKey)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {unit.alive && intent ? (
        <section className="bt-insp__sec bt-insp__sec--intent">
          <h4 className="bt-insp__h"><Icon name="warning" size={14} />{t('battle.inspect.intent')}</h4>
          <p className="bt-insp__desc">
            {t('battle.intent.line', { name, skill: intentSkill ? t(intentSkill.nameKey) : intent.skillId })}
            {intentSkill?.targeting ? ` — ${t(`shape.${intentSkill.targeting.shape}`)}` : ''}
            {intent.linkUid ? ` — ${t('battle.intent.link', { name: linkName(intent.linkUid) })}` : ''}
          </p>
        </section>
      ) : null}
    </div>
  );
}
