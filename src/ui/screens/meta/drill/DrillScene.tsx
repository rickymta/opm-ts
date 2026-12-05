/**
 * Cảnh Thao trường Hải quân trên "cửa sổ game" (sân khấu 1600 × 900–1000).
 * Toàn bộ logic (trạng thái, rAF, timer, bàn phím, camera) nằm trong `useDrillController`, dùng chung với
 * màn cũ; ở đây chỉ VẼ: sân tập pháo đài bên biển, nhân vật, công tắc đồng thau, tờ ghi trạng thái và nút tròn.
 */
import { useId } from 'react';
import type { ReactElement } from 'react';
import { t } from '../_shared/platform';
import { SceneFrame, StageRoundButton, StageSwitch } from '../../../stage';
import { DrillActor } from './DrillActor';
import { useDrillController } from './useDrillController';
import './DrillScreen.css';
import './DrillScene.css';

/** Cột đá đen buộc dây neo: SVG nguyên bản. */
function Bollard(): ReactElement {
  return (
    <svg className="dsc-bollard" viewBox="0 0 60 70" focusable="false">
      <ellipse cx="30" cy="64" rx="26" ry="6" fill="rgb(20 24 36 / 45%)" />
      <path d="M14 62c0-14 4-24 6-32h20c2 8 6 18 6 32z" fill="#2b3445" />
      <path d="M12 30c0-6 6-10 18-10s18 4 18 10c0 4-6 6-18 6s-18-2-18-6z" fill="#3d4960" />
      <path d="M20 30c2 2 6 3 10 3" fill="none" stroke="#7d8aa3" strokeWidth="2" strokeLinecap="round" />
      <rect x="16" y="46" width="28" height="5" rx="2" fill="#c9973f" />
    </svg>
  );
}

/** Tháp canh có cờ buồm. */
function Tower({ left }: { left: number }): ReactElement {
  return (
    <svg className="dsc-tower" style={{ left: `${left}%` }} viewBox="0 0 120 240" focusable="false">
      <rect x="18" y="46" width="84" height="194" fill="#aeb4be" />
      <rect x="18" y="46" width="84" height="194" fill={`url(#dsc-brick-${left})`} />
      <path d="M10 46h100V30h-12V16H84v14H72V16H60v14H48V16H36v14H24V16H10z" fill="#c4c9d2" />
      <rect x="50" y="92" width="20" height="36" rx="10" fill="#1d2f4a" />
      <rect x="50" y="156" width="20" height="36" rx="10" fill="#1d2f4a" />
      <rect x="58" y="-24" width="4" height="52" fill="#4b3a2a" />
      <g className="dsc-flag">
        <path d="M62 -24h42v28H62z" fill="#f4f6fa" stroke="#1d2f4a" strokeWidth="2" />
        <path d="M83 -17l8 7-8 7-8-7z" fill="#2a6cb5" />
      </g>
      <defs>
        <pattern id={`dsc-brick-${left}`} width="28" height="18" patternUnits="userSpaceOnUse">
          <path d="M0 .5h28M0 9.5h28M14 .5v9M0 9.5v9M28 9.5v9" stroke="#8b94a2" strokeWidth="1.4" fill="none" />
        </pattern>
      </defs>
    </svg>
  );
}

/** Sân tập: trời, biển, tường thấp có cột neo, nền đá lát phối cảnh. Ẩn khi bật nền tương phản. */
function Yard(): ReactElement {
  return (
    <div className="mt-drill__scenery dsc-yard" aria-hidden="true">
      <div className="dsc-sky" />
      <div className="dsc-sun" />
      <div className="dsc-cloud dsc-cloud--a" />
      <div className="dsc-cloud dsc-cloud--b" />
      <div className="dsc-sea" />
      <svg className="dsc-isle" viewBox="0 0 400 70" focusable="false">
        <path d="M0 70C40 30 80 18 130 28c30-20 70-22 100 6 40-8 90 6 170 36z" fill="#5d7d9c" />
      </svg>
      <svg className="dsc-sail" viewBox="0 0 60 60" focusable="false">
        <path d="M30 4v40H8z" fill="#f4f6fa" />
        <path d="M33 10v34h20z" fill="#e4d3aa" />
        <path d="M6 48h48l-8 8H14z" fill="#4b3a2a" />
      </svg>
      {[3, 36, 64, 95].map((left) => (
        <Tower key={left} left={left} />
      ))}
      <div className="dsc-wall" />
      <div className="dsc-quay" />
      <div className="dsc-floor">
        <div className="dsc-flags" />
      </div>
      {[8, 26, 44, 62, 80, 94].map((left) => (
        <span key={left} className="dsc-bollard-slot" style={{ left: `${left}%` }}>
          <Bollard />
        </span>
      ))}
    </div>
  );
}

function SwitchRow(props: { label: string; on: boolean; testId: string; onToggle: () => void }): ReactElement {
  const labelId = useId();
  return (
    <div className="dsc-switchrow">
      <span id={labelId} className="dsc-switchrow__label">{props.label}</span>
      <StageSwitch
        checked={props.on}
        onChange={props.onToggle}
        aria-labelledby={labelId}
        onLabel={t('drill.on')}
        offLabel={t('drill.off')}
        testId={props.testId}
      />
    </div>
  );
}

export function DrillScene(): ReactElement {
  const c = useDrillController();
  const { state, lava, contrast } = c;
  const busy = c.action !== null;

  return (
    <SceneFrame
      name="drill"
      title={t('drill.title')}
      backdrop={<div className="dsc-header-sky" data-contrast={contrast ? 'on' : 'off'} />}
    >
      <div className="mt-drill drill-scene__play" data-contrast={contrast ? 'on' : 'off'} data-fx={lava ? 'on' : 'off'}>
        <div className="mt-drill__viewport" ref={c.viewport}>
          <div className="mt-drill__world" ref={c.world} data-testid="drill-world" onClick={c.moveToPointer}>
            <Yard />
            <DrillActor actorRef={c.actor} facing={c.facing} running={c.running} action={c.action} state={state} ready={c.ready} markReady={c.markReady} finishAction={c.finishAction} />
          </div>
        </div>
      </div>

      <div className="dsc-topleft">
        <div className="dsc-switches st-frame st-frame--dark st-frame--sm" role="group" aria-label={t('drill.options')}>
          <SwitchRow label={t('drill.fx')} on={lava} testId="drill-toggle-fx" onToggle={c.toggleLava} />
          <SwitchRow label={t('drill.contrast')} on={contrast} testId="drill-toggle-contrast" onToggle={c.toggleContrast} />
        </div>
        <p className="dsc-status st-paper st-paper--note" data-testid="drill-status" aria-live="polite" data-state={state}>
          <span className="dsc-status__pin" aria-hidden="true" />
          <span className="dsc-status__label">{t('drill.status.label')}</span>
          <strong>{t(`drill.state.${state}`)}</strong>
        </p>
      </div>

      <p className="dsc-note dsc-note--left st-paper st-paper--note">{t('drill.subtitle')}</p>
      <p className="dsc-note dsc-note--right st-paper st-paper--note">{t('drill.stage.hint')}</p>

      <div className="dsc-controls st-frame st-frame--dark st-frame--sm">
        <div className="dsc-controls__move" role="group" aria-label={t('drill.move')}>
          <StageRoundButton className="dsc-ord-left" size="sm" icon="back" label={t('drill.left')} caption={t('drill.stage.cap.left')} onClick={c.stepLeft} />
          <StageRoundButton className="dsc-ord-right" size="sm" icon="forward" label={t('drill.right')} caption={t('drill.stage.cap.right')} onClick={c.stepRight} />
        </div>
        <div className="dsc-controls__practice" role="group" aria-label={t('drill.practice')}>
          <StageRoundButton
            icon="attack"
            label={t('drill.attack')}
            caption={t('drill.stage.cap.attack')}
            testId="drill-attack"
            aria-disabled={busy}
            onClick={() => c.playAction('attack')}
          />
          <StageRoundButton
            icon="energy"
            label={t('drill.skill')}
            caption={t('drill.stage.cap.skill')}
            testId="drill-skill"
            aria-disabled={busy}
            onClick={() => c.playAction('skill')}
          />
        </div>
      </div>
    </SceneFrame>
  );
}
