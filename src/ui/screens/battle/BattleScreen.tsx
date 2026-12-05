import { type CSSProperties, type ReactElement } from 'react';
import { navigate } from '../../../app/router';
import { t } from '../../../i18n';
import { Icon } from '../../art/Icon';
import { Button } from '../../components';
import { VfxLayer } from '../../vfx';
import { BattleDialogs, BattleSyncWait } from './BattleParts';
import { Board } from './Board';
import { Coach } from './CoachCard';
import { CommandPanel } from './CommandPanel';
import { Hud } from './Hud';
import { IntentPanel } from './IntentPanel';
import { UpcomingStrip } from './UpcomingStrip';
import { useBattleController } from './useBattleController';
import './BattleScreen.css';

/** Màn trận cũ (điện thoại / viewport dọc, trong Shell). Logic nằm ở `useBattleController`. */
export function BattleScreen(): ReactElement {
  const c = useBattleController('legacy');

  if (!c.ready) return <BattleSyncWait c={c} className="bt bt--wait" />;

  const { desktop, wide, scene, view, content, battle, prefs, coach, coachHl } = c;
  const coachStrip =
    !wide && coach.step ? <Coach step={coach.step} content={content} variant="strip" onNext={coach.next} onSkip={coach.skip} /> : null;

  return (
    <div
      className="bt"
      data-testid="screen-battle"
      data-desktop={desktop ? '' : undefined}
      data-wide={wide ? '' : undefined}
      style={{ '--bt-panel-h': `${c.panelH}px` } as CSSProperties}
    >
      <h1 className="visually-hidden">{c.title}</h1>

      <div className="bt__top">
        <Hud scene={scene} content={content} name={c.battleName} />
        <UpcomingStrip upcoming={view.upcoming} units={scene.units} directory={battle.directory} coach={!!coachHl?.upcoming} />
      </div>

      <div className="bt__main">
        <div className="bt__center">
          <IntentPanel units={scene.units} directory={battle.directory} content={content} compact={!desktop} onFocusUnit={c.setIntentFocus} />
          <Board
            boardRef={c.boardRef}
            scene={scene}
            step={battle.step}
            desktop={desktop}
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
              <div className="bt-end" role="status" data-testid="battle-end" data-outcome={c.outcome}>
                <p className="bt-end__text">
                  <Icon name={c.endIcon} size={wide ? 28 : 22} />
                  {c.endText}
                </p>
                <Button variant="primary" size="lg" icon="forward" data-testid="battle-end-continue" onClick={() => navigate({ name: 'result' }, { replace: true })}>
                  {t('battle.end.toResult')}
                </Button>
              </div>
            ) : null}
          </Board>
          <CommandPanel
            desktop={desktop}
            scene={scene}
            view={view}
            content={content}
            battle={battle}
            busy={c.busy}
            offline={c.offline}
            ended={c.ended}
            selection={c.selection}
            previewTarget={c.previewTarget}
            previewPinned={c.pendingTarget !== null}
            onSelectSkill={c.onSelectSkill}
            onConfirm={c.onConfirm}
            onCancel={c.onCancel}
            logSlot={desktop ? null : c.logPanel('dock')}
            logOpen={c.logOpen}
            onToggleLog={c.toggleLog}
            onForfeit={c.openForfeit}
            onHeight={c.setPanelH}
            coachSlot={coachStrip}
            coachHighlight={coachHl}
          />
        </div>

        {wide ? (
          <aside className="bt__rail" aria-label={t('battle.rail')}>
            <div className="bt__rail-sticky">
              {coach.step ? <Coach step={coach.step} content={content} variant="card" onNext={coach.next} onSkip={coach.skip} /> : null}
              <div className="bt__rail-box bt__rail-box--log" data-collapsed={c.logOpen ? undefined : ''}>{c.logPanel('rail')}</div>
              <div className="bt__rail-box bt__rail-box--insp" aria-live="off">
                <h2 className="bt__rail-title">{t('battle.inspect.title')}</h2>
                {c.inspectorBody ?? <p className="dim">{t('battle.inspect.hint')}</p>}
              </div>
            </div>
          </aside>
        ) : null}
      </div>

      <BattleDialogs c={c} />
    </div>
  );
}
