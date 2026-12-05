/**
 * Chọn nhân vật sảnh + xem thử hoạt ảnh. Dùng `Dialog` của nền tảng (bẫy focus, Esc / bấm ngoài để đóng, trả focus về nút
 * mở) — trong chế độ sân khấu hộp thoại tự có dáng cửa sổ game. Dùng chung cho sảnh cảnh và sảnh web cũ.
 */
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { Button, Dialog, Icon, t, usePrefs } from '../_shared/platform';
import { cx } from '../_shared/ui';
import { ART, LOBBY_CHARACTERS, PRACTICE_ACTIONS, hasAnimations } from './lobbyCharacters';
import type { LobbyCharacter, PracticeAction } from './lobbyCharacters';
import { SpriteActor } from './SpriteActor';
import { useLobbyCharacter } from './useLobbyCharacter';
import './CharacterPicker.css';

/** Khung mặt nhân vật (cắt nửa người trên của khung đứng thở). */
export function CharacterFace({ character, className }: { character: LobbyCharacter; className?: string }): ReactElement {
  return (
    <span className={cx('hcf', className)} data-character={character.id} aria-hidden="true">
      <img className="hcf__img" src={ART + character.idle} alt="" draggable={false} />
    </span>
  );
}

type Pose = 'idle' | 'run' | 'formation';

export interface CharacterPickerDialogProps {
  open: boolean;
  onClose: () => void;
  current: LobbyCharacter;
  /** Nhận id đã chọn (đã kiểm tra chọn được). */
  onChoose: (id: string) => void;
}

export function CharacterPickerDialog({ open, onClose, current, onChoose }: CharacterPickerDialogProps): ReactElement | null {
  const [highlightId, setHighlightId] = useState(current.id);
  const [pose, setPose] = useState<Pose>('idle');
  const [action, setAction] = useState<PracticeAction | null>(null);
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const reduced = usePrefs().motionReduced;
  const listRef = useRef<HTMLDivElement>(null);

  // Mở lại: bắt đầu từ nhân vật đang dùng, tư thế đứng thở.
  useEffect(() => {
    if (!open) return;
    setHighlightId(current.id);
    setPose('idle');
    setAction(null);
    setFacing('right');
  }, [open, current.id]);

  const highlight = LOBBY_CHARACTERS.find((entry) => entry.id === highlightId) ?? current;
  const actions = highlight.actions;
  const canRun = Boolean(highlight.run);
  const noAnim = t('hub.stage.character.noAnim');

  const pick = (id: string): void => {
    setHighlightId(id);
    setPose('idle');
    setAction(null);
  };

  const selectable = LOBBY_CHARACTERS.filter(hasAnimations);
  const onListKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const at = selectable.findIndex((entry) => entry.id === highlightId);
    let next = at;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (at + 1) % selectable.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (at - 1 + selectable.length) % selectable.length;
    else if (event.key === 'Home') next = 0;
    else next = selectable.length - 1;
    const target = selectable[next];
    if (!target) return;
    pick(target.id);
    listRef.current?.querySelector<HTMLElement>(`[data-character-id="${target.id}"]`)?.focus();
  };

  const confirm = (): void => {
    onChoose(highlight.id);
    onClose();
  };

  const poseButton = (id: string, label: string, pressed: boolean, disabled: boolean, onClick: () => void): ReactElement => (
    <button
      key={id}
      type="button"
      className="hcp__play"
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      title={disabled ? noAnim : undefined}
      data-testid={`hub-character-play-${id}`}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      {label}
    </button>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('hub.stage.character.title')}
      testId="hub-character-picker"
      actions={(
        <>
          <Button variant="secondary" onClick={onClose} data-testid="hub-character-cancel">
            {t('hub.stage.character.cancel')}
          </Button>
          <Button variant="primary" icon="check" disabled={highlight.id === current.id} onClick={confirm} data-testid="hub-character-confirm">
            {t('hub.stage.character.confirm')}
          </Button>
        </>
      )}
    >
      <div className="hcp">
        <div
          ref={listRef}
          className="hcp__list"
          role="radiogroup"
          aria-label={t('hub.stage.character.list')}
          onKeyDown={onListKey}
        >
          {LOBBY_CHARACTERS.map((entry) => {
            const ok = hasAnimations(entry);
            const isHighlight = entry.id === highlight.id;
            return (
              <button
                key={entry.id}
                type="button"
                role="radio"
                className={cx('hcp__card', isHighlight && 'is-highlight', entry.id === current.id && 'is-current')}
                aria-checked={isHighlight}
                aria-disabled={!ok || undefined}
                tabIndex={isHighlight ? 0 : -1}
                data-character-id={entry.id}
                data-testid={`hub-character-${entry.id}`}
                data-autofocus={entry.id === current.id ? '' : undefined}
                onClick={() => {
                  if (ok) pick(entry.id);
                }}
              >
                <CharacterFace character={entry} className="hcp__face" />
                <span className="hcp__name">{entry.name}</span>
                {entry.id === current.id ? (
                  <span className="hcp__tag hcp__tag--current">{t('hub.stage.character.current')}</span>
                ) : !ok ? (
                  <span className="hcp__tag">{noAnim}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="hcp__preview" data-testid="hub-character-preview" role="group" aria-label={t('hub.stage.character.preview')}>
          <div className="mt-promenade hcp__stage" data-character-id={highlight.id}>
            <SpriteActor
              character={highlight}
              action={action}
              formationPose={pose === 'formation'}
              running={pose === 'run' && !action}
              facing={facing}
              onActionEnd={(id) => setAction((currentAction) => (currentAction === id ? null : currentAction))}
              testId="hub-character-preview-actor"
            />
            <span className="hcp__quay" aria-hidden="true" />
          </div>
          <div className="hcp__plays">
            {poseButton('idle', t('hub.stage.character.idle'), pose === 'idle' && !action, false, () => {
              setPose('idle');
              setAction(null);
            })}
            {poseButton('run', t('hub.stage.character.run'), pose === 'run', !canRun, () => {
              setPose('run');
              setAction(null);
            })}
            {PRACTICE_ACTIONS.map(({ id }) =>
              poseButton(id, t(`hub.harbor.${id}`), action === id, !actions, () => {
                setPose('idle');
                setAction((currentAction) => currentAction ?? id);
              }),
            )}
            {poseButton('formation', t('hub.stage.character.formation'), pose === 'formation', !highlight.formation, () => {
              setPose('formation');
              setAction(null);
            })}
            <button
              type="button"
              className="hcp__play hcp__play--ghost"
              aria-pressed={facing === 'left'}
              disabled={!canRun}
              onClick={() => setFacing((value) => (value === 'left' ? 'right' : 'left'))}
              data-testid="hub-character-flip"
            >
              <Icon name="swap" size={22} />
              {t('hub.stage.character.flip')}
            </button>
          </div>
          {reduced ? <p className="hcp__note">{t('hub.stage.character.reduced')}</p> : null}
        </div>
      </div>
    </Dialog>
  );
}

/** Sảnh web cũ: một hàng nút "Đổi nhân vật" (khung mặt + tên) mở cùng hộp chọn, cùng cửa hàng lựa chọn với sảnh cảnh. */
export function LobbyCharacterButton(): ReactElement {
  const { character, choose } = useLobbyCharacter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="hcl"
        aria-haspopup="dialog"
        data-testid="hub-avatar"
        onClick={() => setOpen(true)}
      >
        <CharacterFace character={character} className="hcl__face" />
        <span className="hcl__label">{t('hub.stage.character.change', { name: character.name })}</span>
        <Icon name="swap" size={22} />
      </button>
      <CharacterPickerDialog open={open} onClose={() => setOpen(false)} current={character} onChoose={choose} />
    </>
  );
}
