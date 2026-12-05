import type { ReactElement } from 'react';
import { navigate } from '../../../app/router';
import { t } from '../../../i18n';
import type { Side } from '../../../contracts/battle';
import type { BattleScene as SceneState, SceneUnit } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { EnergyPips } from '../../components';
import { SceneHudMute, StageCta, StageFigure, StageRoundButton } from '../../stage';
import { VfxLayer } from '../../vfx';
import { BattleDialogs, BattleSyncWait } from './BattleParts';
import { Board } from './Board';
import { Coach } from './CoachCard';
import { objectiveOf, PolicyChip } from './Hud';
import { IntentPanel } from './IntentPanel';
import { SceneCommand } from './SceneCommand';
import { UpcomingStrip } from './UpcomingStrip';
import { useBattleController, type ReadyController } from './useBattleController';
import './BattleScene.css';

/** Tổng máu một phe: đơn vị sống góp máu hiện có, xác góp 0; mẫu số = tổng máu tối đa mọi đơn vị của phe. */
function teamHp(scene: SceneState, side: Side): { hp: number; max: number; lead: SceneUnit | null } {
  const units = scene.units.filter((u) => u.side === side);
  const alive = units.filter((u) => u.alive);
  const hp = alive.reduce((n, u) => n + u.hp, 0);
  const max = units.reduce((n, u) => n + u.maxHp, 0);
  const lead =
    side === 'ally'
      ? alive.find((u) => u.uid === scene.activeUid) ?? alive[0] ?? null
      : alive.find((u) => u.isBoss) ?? alive[0] ?? null;
  return { hp, max, lead };
}

function TeamBar({ side, c }: { side: Side; c: ReadyController }): ReactElement {
  const { scene, content } = c;
  const { hp, max, lead } = teamHp(scene, side);
  const pct = max > 0 ? Math.max(0, Math.min(100, (hp / max) * 100)) : 0;
  const label = t(side === 'ally' ? 'battle.side.ally' : 'battle.side.enemy');
  return (
    <div className="bs-team" data-side={side}>
      {lead ? (
        <StageFigure defId={lead.defId} w={88} side={side} boss={lead.isBoss} className="bs-team__frame" />
      ) : null}
      <div className="bs-team__body">
        <p className="bs-team__label st-outline">
          <Icon name={side === 'ally' ? 'user' : 'skull'} size={20} />
          {label}
        </p>
        <div className="bs-team__hp" role="img" aria-label={t('a11y.hpBar', { name: label, hp, maxHp: max, shield: 0 })} data-low={pct <= 30 ? '' : undefined}>
          <span className="bs-team__fill" style={{ width: `${pct}%` }} />
          <span className="bs-team__hptext num" aria-hidden="true">{hp}/{max}</span>
        </div>
        <div className="bs-team__meta">
          <PolicyChip side={side} scene={scene} content={content} testId={side === 'ally' ? 'policy-ally' : 'policy-enemy'} />
          {side === 'enemy' ? (
            <EnergyPips value={scene.energy.enemy} cap={scene.energyCap} side="enemy" label={t('battle.energy.enemy')} size="sm" showLabel={false} testId="energy-enemy" />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SceneHud({ c }: { c: ReadyController }): ReactElement {
  const { scene, battleName } = c;
  const obj = objectiveOf(scene);
  return (
    <section className="bs-hud" aria-label={t('battle.hud')}>
      <TeamBar side="ally" c={c} />
      <div className="bs-top">
        <span className="bs-round num" data-testid="battle-round">{t('battle.round', { n: scene.round, max: scene.maxRounds })}</span>
        <div className="bs-top__sub">
          <span className="bs-chip num" data-testid="battle-wave">
            <Icon name="signal" size={16} />
            {t('battle.wave', { n: scene.wave, total: scene.totalWaves })}
          </span>
          <span className="bs-chip bs-chip--obj" data-testid="battle-objective" title={obj.text} aria-label={obj.text}>
            <Icon name={obj.icon} size={16} />
            <span className="bs-chip__text">{obj.text}</span>
          </span>
          {battleName ? (
            <span className="bs-chip bs-chip--name" data-testid="battle-name" title={battleName} aria-label={battleName}>
              <span className="bs-chip__text">{battleName}</span>
            </span>
          ) : null}
        </div>
      </div>
      <TeamBar side="enemy" c={c} />
    </section>
  );
}

function ToolColumn({ c }: { c: ReadyController }): ReactElement {
  const { game, battle, prefs } = c;
  const auto = prefs.settings.autoBattle;
  const fast = prefs.settings.battleSpeed === 'fast';
  const autoLabel = t('battle.auto', { state: t(auto ? 'battle.on' : 'battle.off') });
  const speedLabel = t('battle.speed', { value: t(fast ? 'battle.speed.fast' : 'battle.speed.normal') });
  return (
    <div className="bs-tools" role="group" aria-label={t('battle.tools')} inert={c.ended ? true : undefined}>
      <StageRoundButton
        icon="surrender"
        size="sm"
        label={t('battle.forfeit')}
        caption={t('battle.forfeit')}
        testId="forfeit"
        className="bs-tool bs-tool--danger"
        onClick={c.openForfeit}
      />
      <div className="bs-tools__group">
        <StageRoundButton
          icon={auto ? 'check' : 'auto'}
          size="sm"
          label={autoLabel}
          caption={t('stage.battle.autoCaption')}
          testId="auto-toggle"
          className="bs-tool"
          pressed={auto}
          onClick={() => game.prefs.set({ autoBattle: !auto })}
        />
        <StageRoundButton
          icon="fast"
          size="sm"
          label={speedLabel}
          caption={t(fast ? 'battle.speed.fast' : 'battle.speed.normal')}
          testId="speed-toggle"
          className="bs-tool"
          data-speed={fast ? 'fast' : 'normal'}
          pressed={fast}
          onClick={() => game.prefs.set({ battleSpeed: fast ? 'normal' : 'fast' })}
        />
        {battle.playing ? (
          <StageRoundButton
            icon="skip"
            size="sm"
            label={t('battle.skip')}
            caption={t('stage.battle.skipCaption')}
            testId="skip-playback"
            className="bs-tool"
            onClick={() => game.battle.skipPlayback()}
          />
        ) : null}
        <StageRoundButton
          icon="book"
          size="sm"
          label={t('battle.log.toggle')}
          caption={t('battle.log.toggle')}
          testId="log-toggle"
          className="bs-tool"
          aria-expanded={c.logOpen}
          aria-haspopup="dialog"
          onClick={c.toggleLog}
        />
      </div>
      <div className="bs-tools__group">
        <SceneHudMute className="bs-tool" caption={t('stage.battle.soundCaption')} />
        <StageRoundButton
          icon="hub"
          size="sm"
          label={t('battle.toHub')}
          caption={t('battle.toHub')}
          testId="back-to-hub"
          className="bs-tool sf-hudbtn"
          to={{ name: 'hub' }}
        />
      </div>
    </div>
  );
}

/** Nền đấu trường vẽ thuần CSS: boong tàu ngoài khơi, bầu trời/đường chân trời, la bàn giữa sàn. */
function Backdrop(): ReactElement {
  return (
    <div className="bs-backdrop" aria-hidden="true">
      <div className="bs-sky" />
      <div className="bs-sun" />
      <div className="bs-sea" />
      <div className="bs-rail" />
      <div className="bs-deck" />
      <div className="bs-compass">
        <i className="bs-compass__ring" />
        <i className="bs-compass__star" />
        <i className="bs-compass__ring bs-compass__ring--in" />
        <i className="bs-compass__hub" />
      </div>
      <div className="bs-vignette" />
    </div>
  );
}

export function BattleScene(): ReactElement {
  const c = useBattleController('stage');

  if (!c.ready) return <BattleSyncWait c={c} className="bs bs--wait" />;

  const { scene, view, content, battle, prefs, coach, coachHl } = c;

  return (
    <div className="bs" data-testid="screen-battle" data-phase={c.selection.phase}>
      <h1 className="visually-hidden">{c.title}</h1>
      <Backdrop />

      <Board
        variant="stage"
        boardRef={c.boardRef}
        scene={scene}
        step={battle.step}
        desktop
        targetable={c.targetable}
        area={c.area}
        selected={c.selectedCells}
        danger={c.danger}
        emphasis={c.emphasis}
        tether={c.tether}
        coachCells={c.coachCells}
        deltas={c.deltas}
        busy={c.boardBusy}
        onActivate={c.onActivate}
        onHover={c.onHover}
      >
        <VfxLayer step={battle.step} boardRef={c.boardRef} speed={prefs.settings.battleSpeed} reducedMotion={prefs.motionReduced} />
        {c.ended ? (
          <div className="bs-end" role="status" data-testid="battle-end" data-outcome={c.outcome}>
            <p className={`bs-end__text st-ribbon st-ribbon--${c.outcome === 'victory' ? 'ok' : c.outcome === 'defeat' ? 'warn' : 'neutral'}`}>{c.endText}</p>
            <StageCta size="sm" testId="battle-end-continue" icon="forward" onClick={() => navigate({ name: 'result' }, { replace: true })}>
              {t('battle.end.toResult')}
            </StageCta>
          </div>
        ) : null}
      </Board>

      <SceneHud c={c} />
      <ToolColumn c={c} />

      <div className="bs-right">
        <IntentPanel units={scene.units} directory={battle.directory} content={content} compact stage onFocusUnit={c.setIntentFocus} />
      </div>
      {coach.step ? (
        <div className="bs-coach">
          <Coach step={coach.step} content={content} variant="card" stage onNext={coach.next} onSkip={coach.skip} />
        </div>
      ) : null}

      <UpcomingStrip upcoming={view.upcoming} units={scene.units} directory={battle.directory} coach={!!coachHl?.upcoming} portraitSize="md" outlined />
      <SceneCommand c={c} />
      <BattleDialogs c={c} />
    </div>
  );
}
