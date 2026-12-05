import { useMemo, type ReactElement } from 'react';
import { t } from '../../../i18n';
import type { SceneUnit } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { Portrait } from '../../art/Portrait';
import { EnergyPips } from '../../components';
import { StageCta } from '../../stage';
import { costText, deriveCommandStatus, describeSkill } from './CommandPanel';
import { PreviewPanel } from './PreviewPanel';
import { selectedSkillId } from './selection';
import type { ReadyController } from './useBattleController';

/** Thanh lệnh đáy cảnh trận: huy hiệu người ra đòn · Sĩ Khí + trạng thái · kỹ năng · Xác nhận/Huỷ · lời nhắc/dự đoán. */
export function SceneCommand({ c }: { c: ReadyController }): ReactElement {
  const { scene, view, content, battle, selection, previewTarget, locked, busy, offline, ended } = c;
  const auto = c.prefs.settings.autoBattle;
  const previewBad = previewTarget !== null && !previewTarget.preview.ok;
  const actor: SceneUnit | undefined =
    scene.units.find((u) => u.uid === scene.activeUid) ?? scene.units.find((u) => u.uid === view.activeUid);
  const optionUnit = scene.units.find((u) => u.uid === view.activeUid);
  const passives = useMemo(
    () => (optionUnit ? content.unitDef(optionUnit.defId)?.skills ?? [] : []).filter((s) => s.kind === 'passive'),
    [optionUnit, content],
  );
  const selected = selectedSkillId(selection);
  const status = deriveCommandStatus({ desktop: true, offline, busy, locked, auto, battle, view, selection });
  const actorIsEnemy = actor?.side === 'enemy';
  const phase = selection.phase;
  const confirmOff = locked || previewBad || phase !== 'pending';

  return (
    <section
      className="bs-cmd"
      data-testid="command-panel"
      data-phase={phase}
      data-locked={locked ? '' : undefined}
      aria-busy={battle.inFlight || battle.playing || busy}
      inert={ended ? true : undefined}
      data-coach-focus={c.coachHl?.energy ? 'energy' : undefined}
      aria-label={t('battle.command')}
    >
      {/* a. huy hiệu người ra đòn */}
      {actor && !ended ? (
        <div className="bs-cmd__actor" data-side={actor.side} data-enemy-turn={actorIsEnemy ? '' : undefined}>
          <span className="bs-cmd__badge">
            <Portrait defId={actor.defId} size="lg" side={actor.side} boss={actor.isBoss} />
          </span>
          <span className="bs-cmd__who">
            <span className="bs-cmd__turn">{actorIsEnemy ? t('battle.turn.enemy') : t('battle.active')}</span>
            <span className="bs-cmd__name" title={t(actor.nameKey)}>{t(actor.nameKey)}</span>
          </span>
        </div>
      ) : null}

      {/* b. Sĩ Khí + trạng thái */}
      <div className="bs-cmd__meter">
        <EnergyPips value={scene.energy.ally} cap={scene.energyCap} side="ally" label={t('battle.energy.ally')} size="md" showLabel testId="energy-ally" />
        {status.alert ? (
          <p className="bs-cmd__status bs-cmd__status--alert" role="alert" data-testid="battle-rejection">
            <Icon name="warning" size={18} />
            {status.text}
          </p>
        ) : (
          <p className="bs-cmd__status st-outline" role="status" data-testid="battle-status" title={status.text}>{status.text}</p>
        )}
      </div>

      {/* e. lời nhắc: dự đoán / gợi ý / nội tại */}
      {phase !== 'idle' || passives.length > 0 ? (
        <div className="bs-cmd__banner st-panel" data-phase={phase}>
          {phase !== 'idle' ? (
            previewTarget ? (
              <PreviewPanel target={previewTarget} units={scene.units} directory={battle.directory} energyCap={scene.energyCap} pinned={c.pendingTarget !== null} compact />
            ) : (
              <p className="bs-cmd__hint" aria-hidden="true">
                <Icon name="target" size={20} />
                {t('battle.hint.target')}
              </p>
            )
          ) : (
            <p className="bs-cmd__passives">
              <Icon name="info" size={18} />
              {passives.map((p, i) => (
                <span key={p.id} title={t(p.descKey)}>
                  {i > 0 ? ' · ' : ''}
                  {t('battle.passive', { name: t(p.nameKey) })}
                </span>
              ))}
            </p>
          )}
        </div>
      ) : null}

      {/* c. hàng kỹ năng (luôn hiện ở mọi pha) */}
      <div className="bs-cmd__skills" role="group" aria-label={t('battle.skills')} data-dim={locked ? '' : undefined}>
        {view.options.map((opt, i) => {
          const { def, name, usable, reason, shape, pierce, cd, aria } = describeSkill(opt, i, content, locked);
          const isSel = selected === opt.skillId;
          const showReason = !!reason && !opt.usable;
          return (
            <button
              key={opt.skillId}
              type="button"
              className="bs-skill"
              data-testid={`skill-${opt.skillId}`}
              data-skill-btn=""
              data-usable={usable ? 'true' : 'false'}
              data-kind={def?.kind}
              data-selected={isSel ? '' : undefined}
              data-reason={showReason ? '' : undefined}
              data-coach-target={c.coachHl?.skillId === opt.skillId ? '' : undefined}
              aria-disabled={!usable}
              aria-pressed={isSel}
              aria-label={aria}
              aria-keyshortcuts={i < 4 ? String(i + 1) : undefined}
              title={name}
              onClick={(e) => {
                if (usable) c.onSelectSkill(opt.skillId, e.detail === 0);
              }}
            >
              <span className="bs-skill__key" aria-hidden="true">{i + 1}</span>
              <span className="bs-skill__name" aria-hidden="true">{name}</span>
              <span className="bs-skill__meta" aria-hidden="true">
                <span className="bs-skill__cost num">
                  <Icon name="energy" size={14} />
                  {costText(def)}
                </span>
                {shape ? (
                  <span className="bs-skill__shape">
                    <Icon name={shape} size={14} />
                    <span className="bs-skill__shape-text">{t(`shape.${shape}`)}</span>
                  </span>
                ) : null}
                {pierce ? <Icon name="pierce" size={14} className="bs-skill__pierce" title={t('shape.pierce')} /> : null}
                {cd > 0 ? (
                  <span className="bs-skill__cd num">
                    <Icon name="hourglass" size={14} />
                    {cd}
                  </span>
                ) : null}
              </span>
              {showReason ? (
                <span className="bs-skill__reason" data-testid="skill-lock-reason" aria-hidden="true">
                  <Icon name="lock" size={14} />
                  {reason}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* d. xác nhận / huỷ */}
      {phase !== 'idle' ? (
        <div className="bs-cmd__actions">
          <span className="bs-confirm-wrap">
            <StageCta
              size="sm"
              className="bs-confirm"
              testId="confirm-action"
              icon="check"
              disabled={confirmOff}
              aria-keyshortcuts="Enter"
              data-coach-target={c.coachHl?.confirm ? '' : undefined}
              onClick={c.onConfirm}
            >
              {t('battle.confirm')}
            </StageCta>
          </span>
          <button type="button" className="st-btn st-btn--sm bs-cancel" data-testid="cancel-action" aria-keyshortcuts="Escape" onClick={c.onCancel}>
            <Icon name="close" size={18} />
            {t('battle.cancel')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
