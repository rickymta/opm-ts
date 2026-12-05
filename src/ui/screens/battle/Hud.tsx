import type { ReactElement } from 'react';
import type { PolicyId, Side } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { BattleScene, ContentIndex } from '../../../state/types';
import { Icon, type IconName } from '../../art/Icon';
import { EnergyPips } from '../../components';
import './Hud.css';

/** Chính sách của một phe: biểu tượng + tên + trạng thái bằng chữ. */
export function PolicyChip({ side, scene, content, testId }: { side: Side; scene: BattleScene; content: ContentIndex; testId?: string }): ReactElement {
  const sideIcon = side === 'ally' ? 'user' : 'skull';
  const sideLabel = t(side === 'ally' ? 'battle.policy.side.ally' : 'battle.policy.side.enemy');
  const policy: PolicyId | null = scene.policies[side];
  const rules = content.catalog.rules;
  if (!policy) {
    return (
      <span className="bt-policy bt-policy--none" data-side={side} data-testid={testId}>
        <span className="bt-policy__side"><Icon name={sideIcon} size={14} />{sideLabel}</span>
        <span className="bt-policy__name">{t('battle.policy.none')}</span>
      </span>
    );
  }
  const used = scene.fortifyUsed[side];
  const state =
    policy === 'fortify'
      ? used
        ? t('battle.policy.fortify.used')
        : t('battle.policy.fortify.wait', { n: rules.fortifyThreshold })
      : t('battle.policy.reserve.state', { n: rules.reserveAmount });
  const full = `${t(`policy.${policy}.name`)} — ${state}`;
  return (
    <span className="bt-policy" data-side={side} data-state={used ? 'used' : 'idle'} data-testid={testId} title={full} aria-label={`${sideLabel}: ${full}`}>
      <span className="bt-policy__side"><Icon name={sideIcon} size={14} />{sideLabel}</span>
      <Icon name={policy} size={14} />
      <span className="bt-policy__name">{t(`policy.${policy}.name`)}</span>
      <span className="bt-policy__state">{state}</span>
    </span>
  );
}

/** Mục tiêu của trận: chữ + biểu tượng. */
export function objectiveOf(scene: BattleScene): { text: string; icon: IconName } {
  const obj = scene.objective;
  const protectUnit =
    obj.protectTag != null ? scene.units.find((u) => u.side === 'ally' && u.tags.includes(obj.protectTag as string)) : undefined;
  const text =
    obj.surviveRounds != null
      ? t('battle.objective.surviveLeft', { max: obj.surviveRounds, n: Math.max(0, obj.surviveRounds - scene.round + 1) })
      : obj.protectTag != null
        ? protectUnit
          ? t('battle.objective.protectHp', { name: t(protectUnit.nameKey), hp: protectUnit.hp, max: protectUnit.maxHp })
          : t('battle.objective.protect')
        : t('battle.objective.defeatAll');
  const icon: IconName = obj.surviveRounds != null ? 'hourglass' : obj.protectTag != null ? 'shield' : 'flag';
  return { text, icon };
}

export function Hud({ scene, content, name }: { scene: BattleScene; content: ContentIndex; name?: string }): ReactElement {
  const { text: objective, icon: objIcon } = objectiveOf(scene);
  return (
    <section className="bt-hud" aria-label={t('battle.hud')}>
      <div className="bt-hud__row">
        <span className="bt-chip bt-chip--round num" data-testid="battle-round">
          <Icon name="hourglass" size={14} />
          {t('battle.round', { n: scene.round, max: scene.maxRounds })}
        </span>
        <span className="bt-chip bt-chip--wave num" data-testid="battle-wave">
          <Icon name="signal" size={14} />
          {t('battle.wave', { n: scene.wave, total: scene.totalWaves })}
        </span>
        {name ? (
          <span className="bt-chip bt-chip--name" data-testid="battle-name" title={name} aria-label={name}>
            <span className="bt-chip__text">{name}</span>
          </span>
        ) : null}
        <span className="bt-chip bt-chip--obj" data-testid="battle-objective" title={objective} aria-label={objective}>
          <Icon name={objIcon} size={14} />
          <span className="bt-chip__text">{objective}</span>
        </span>
      </div>
      <div className="bt-hud__row bt-hud__row--policy">
        <PolicyChip side="ally" scene={scene} content={content} testId="policy-ally" />
        <PolicyChip side="enemy" scene={scene} content={content} testId="policy-enemy" />
        <EnergyPips value={scene.energy.enemy} cap={scene.energyCap} side="enemy" label={t('battle.energy.enemy')} size="sm" showLabel={false} testId="energy-enemy" />
      </div>
    </section>
  );
}
