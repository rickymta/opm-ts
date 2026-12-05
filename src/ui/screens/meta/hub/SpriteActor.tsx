import type { CSSProperties, ReactElement, Ref } from 'react';
import { ACTIONS_LIST, ART } from './lobbyCharacters';
import type { LobbyCharacter, PracticeAction } from './lobbyCharacters';

export interface SpriteActorProps {
  character: LobbyCharacter;
  action: PracticeAction | null;
  /** Hiện tư thế đội hình thay cho khung đứng thở. */
  formationPose?: boolean;
  /** Khi một đòn chạy xong (animationend). */
  onActionEnd?: (id: PracticeAction) => void;
  actorRef?: Ref<HTMLDivElement>;
  testId?: string;
  /** Mặc định `false`/`right`: sảnh đổi `data-running`/`data-facing` trực tiếp qua ref (không dựng lại). */
  running?: boolean;
  facing?: 'left' | 'right';
  style?: CSSProperties;
}

/**
 * Nhân vật hoạt hoạ dùng CHUNG cho sảnh (HarborPromenade) và khung xem thử trong hộp chọn: cùng thẻ `mt-promenade__*`
 * nên cùng một bộ keyframe / hằng thời gian (HubScreen.css), kể cả giảm chuyển động.
 */
export function SpriteActor({
  character, action, formationPose = false, onActionEnd, actorRef, testId = 'harbor-coby', running = false, facing = 'right', style,
}: SpriteActorProps): ReactElement {
  const { actions } = character;
  const formation = formationPose ? character.formation : undefined;
  return (
    <div
      className="mt-promenade__actor"
      ref={actorRef}
      data-testid={testId}
      data-facing={facing}
      data-running={running ? 'true' : 'false'}
      data-character={character.id}
      data-full-run={character.fullRun || undefined}
      data-formation-pose={formation ? true : undefined}
      data-static={!character.run || undefined}
      data-action={action ?? undefined}
      style={style}
    >
      <span className="mt-promenade__name">{character.name}</span>
      <span className="mt-promenade__shadow" />
      <span className="mt-promenade__sprite" style={formation ? undefined : character.spriteStyle}>
        <img className="mt-promenade__idle" src={ART + (formation ?? character.idle)} alt="" draggable={false} />
        {character.run && <img className="mt-promenade__run" src={ART + character.run} alt="" draggable={false} />}
        {actions && ACTIONS_LIST.map((id) => (
          <img
            key={id}
            className="mt-promenade__action"
            data-clip={id}
            src={ART + actions[id]}
            alt=""
            draggable={false}
            onAnimationEnd={() => onActionEnd?.(id)}
          />
        ))}
      </span>
    </div>
  );
}
