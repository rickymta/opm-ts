import type { ReactElement, RefObject } from 'react';
import { START } from './logic';
import type { DrillController } from './useDrillController';
import { ACTIONS } from './useDrillController';

const ART = `${import.meta.env.BASE_URL}art/`;

type ActorProps = Pick<DrillController, 'facing' | 'running' | 'action' | 'state' | 'ready' | 'markReady' | 'finishAction'> & {
  actorRef: RefObject<HTMLDivElement | null>;
};

/** Nhân vật Akainu với đủ thuộc tính `data-*` và các lớp sprite; dùng chung cho màn cũ và cảnh. */
export function DrillActor({ actorRef, facing, running, action, state, ready, markReady, finishAction }: ActorProps): ReactElement {
  return (
    <div
      className="mt-drill__actor"
      ref={actorRef}
      data-testid="drill-akainu"
      data-facing={facing}
      data-running={running ? 'true' : 'false'}
      data-action={action ?? undefined}
      data-state={state}
      data-ready={[...ready].join(' ')}
      style={{ left: `${START}%` }}
    >
      <span className="mt-drill__name">Akainu</span>
      <span className="mt-drill__shadow" />
      <span className="mt-drill__sprite">
        <img className="mt-drill__idle" data-testid="drill-idle" src={`${ART}akainu-idle.webp`} alt="" draggable={false} />
        <img className="mt-drill__run" data-testid="drill-run" data-sheet="run" src={`${ART}akainu-run.webp`} alt="" draggable={false} onLoad={() => markReady('run', true)} onError={() => markReady('run', false)} />
        {ACTIONS.map(({ id }) => (
          <img
            key={id}
            className="mt-drill__clip"
            data-clip={id}
            data-sheet={id}
            onLoad={() => markReady(id, true)}
            onError={() => markReady(id, false)}
            src={`${ART}akainu-${id}.webp`}
            alt=""
            draggable={false}
            onAnimationEnd={() => finishAction(id)}
          />
        ))}
        <img className="mt-drill__fx" data-testid="drill-fx" data-sheet="fx" src={`${ART}akainu-skill-fx.webp`} alt="" draggable={false} onLoad={() => markReady('fx', true)} onError={() => markReady('fx', false)} />
      </span>
    </div>
  );
}
