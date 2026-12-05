import type { ReactElement } from 'react';
import { Icon, t } from '../_shared/platform';
import { ScreenFrame, cx } from '../_shared/ui';
import { DrillActor } from './DrillActor';
import { ACTIONS, useDrillController } from './useDrillController';
import './DrillScreen.css';

/** Cảnh nền Hải quân vẽ bằng CSS/SVG nội tuyến: trời, biển, tường pháo đài, tháp canh, cờ, sân đá. */
function Scenery(): ReactElement {
  return (
    <div className="mt-drill__scenery" aria-hidden="true">
      <div className="mt-drill__sun" />
      <div className="mt-drill__sea" />
      <div className="mt-drill__wall" />
      {['left', 'right'].map((side) => (
        <svg key={side} className={`mt-drill__tower mt-drill__tower--${side}`} viewBox="0 0 120 220" focusable="false">
          <rect x="18" y="40" width="84" height="180" fill="#8d97a3" />
          <rect x="18" y="40" width="84" height="180" fill="url(#drill-brick)" />
          <path d="M10 40h100v-14h-12v-12h-14v12h-14v-12H64v12H50v-12H36v12H22v-12H10z" fill="#a4aebb" />
          <rect x="50" y="86" width="20" height="34" rx="10" fill="#1d2f4a" />
          <rect x="50" y="150" width="20" height="34" rx="10" fill="#1d2f4a" />
          <rect x="14" y="196" width="92" height="24" fill="#6f7a88" />
          <g className="mt-drill__flag">
            <rect x="58" y="-20" width="4" height="48" fill="#4b3a2a" />
            <path d="M62 -20h40v26H62z" fill="#f4f6fa" stroke="#1d2f4a" strokeWidth="2" />
            <path d="M82 -14l8 6-8 6-8-6z" fill="#1d4f9a" />
          </g>
          <defs>
            <pattern id="drill-brick" width="28" height="18" patternUnits="userSpaceOnUse">
              <path d="M0 .5h28M0 9.5h28M14 .5v9M0 9.5v9M28 9.5v9" stroke="#6b7684" strokeWidth="1.4" fill="none" />
            </pattern>
          </defs>
        </svg>
      ))}
      <div className="mt-drill__ground" />
      <div className="mt-drill__anchor mt-drill__anchor--a" />
      <div className="mt-drill__anchor mt-drill__anchor--b" />
    </div>
  );
}

export function DrillScreen(): ReactElement {
  const c = useDrillController();
  const { state, lava, contrast } = c;

  return (
    <ScreenFrame
      name="drill"
      title={t('drill.title')}
      subtitle={t('drill.subtitle')}
      back={{ to: { name: 'hub' }, label: t('drill.back') }}
    >
      <div className="mt-drill" data-contrast={contrast ? 'on' : 'off'} data-fx={lava ? 'on' : 'off'}>
        <div className="mt-drill__viewport" ref={c.viewport}>
          <div className="mt-drill__world" ref={c.world} data-testid="drill-world" onClick={c.moveToPointer}>
            <Scenery />
            <DrillActor actorRef={c.actor} facing={c.facing} running={c.running} action={c.action} state={state} ready={c.ready} markReady={c.markReady} finishAction={c.finishAction} />
          </div>
        </div>

        <div className="mt-drill__hud">
          <p className="mt-drill__status" data-testid="drill-status" aria-live="polite">
            <span className="mt-drill__status-label">{t('drill.status.label')}</span>
            <strong>{t(`drill.state.${state}`)}</strong>
          </p>
          <div className="mt-drill__controls" role="group" aria-label={t('drill.move')}>
            <button type="button" className="mt-drill__btn mt-drill__btn--icon" aria-label={t('drill.left')} onClick={c.stepLeft}>
              <Icon name="back" size={22} />
            </button>
            <button type="button" className="mt-drill__btn mt-drill__btn--icon" aria-label={t('drill.right')} onClick={c.stepRight}>
              <Icon name="forward" size={22} />
            </button>
          </div>
          <div className="mt-drill__controls" role="group" aria-label={t('drill.practice')}>
            {ACTIONS.map(({ id, icon }) => (
              <button
                key={id}
                type="button"
                className="mt-drill__btn"
                data-testid={`drill-${id}`}
                aria-disabled={c.action !== null}
                onClick={() => c.playAction(id)}
              >
                <Icon name={icon} size={18} />
                {t(`drill.${id}`)}
              </button>
            ))}
          </div>
          <div className="mt-drill__controls mt-drill__toggles" role="group" aria-label={t('drill.options')}>
            <button type="button" role="switch" aria-checked={lava} className={cx('mt-drill__btn', 'mt-drill__switch', lava && 'is-on')} data-testid="drill-toggle-fx" onClick={c.toggleLava}>
              {t('drill.fx')}
              <span className="mt-drill__switch-text" aria-hidden="true">{lava ? t('drill.on') : t('drill.off')}</span>
            </button>
            <button type="button" role="switch" aria-checked={contrast} className={cx('mt-drill__btn', 'mt-drill__switch', contrast && 'is-on')} data-testid="drill-toggle-contrast" onClick={c.toggleContrast}>
              {t('drill.contrast')}
              <span className="mt-drill__switch-text" aria-hidden="true">{contrast ? t('drill.on') : t('drill.off')}</span>
            </button>
          </div>
        </div>
      </div>
    </ScreenFrame>
  );
}
