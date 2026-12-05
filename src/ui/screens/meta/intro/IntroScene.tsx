/**
 * Cảnh Mở đầu trên "cửa sổ game" (sân khấu 1600 × 900–1000), kiểu tiểu thuyết hình ảnh: người nói đứng lớn góc dưới
 * trái, hộp thoại dính đáy, bước chọn phe là hai thẻ cờ lớn ở giữa. Logic dùng chung với màn cũ qua
 * `useIntroController`; ở đây chỉ VẼ (chỉ `position: absolute`, px thiết kế).
 */
import { useId } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode, Ref } from 'react';
import type { FactionId } from '../../../../contracts/profile';
import { ConfirmDialog, Icon, InlineError, Portrait, mentorIdFor, t } from '../_shared/platform';
import type { MentorId } from '../_shared/platform';
import { errorText } from '../_shared/text';
import { cx } from '../_shared/ui';
import { SceneFrame, StageCta, StageFigure, StageRoundButton } from '../../../stage';
import { FactionEmblem } from './FactionEmblem';
import { progressIndex } from './logic';
import type { IntroStep, LeaveTarget } from './logic';
import {
  FACTIONS,
  FACTION_ICON,
  useCommonSeen,
  useFactionChoice,
  useIntroModel,
  useMentorProceed,
  usePagedDialog,
  useSkipIntro,
} from './useIntroController';
import type { StepAction } from './useIntroController';
import './IntroScene.css';

export function IntroScene(): ReactElement {
  const m = useIntroModel();
  const skip = useSkipIntro();
  const { step } = m;

  const tools = m.canSkip ? (
    <StageRoundButton
      icon="skip"
      size="sm"
      label={t('intro.skip.label')}
      title={t('intro.skip.label')}
      testId="intro-skip"
      aria-busy={skip.busy || undefined}
      onClick={skip.begin}
    />
  ) : undefined;

  return (
    <SceneFrame
      name="intro"
      title={m.title}
      back={null}
      home={false}
      resources={false}
      backdrop="harbor"
      tools={tools}
      className="in"
      data-step={step === 'leave' ? undefined : step}
    >
      {step === 'leave' ? null : (
        <>
          <Progress step={step} />
          <div className="in-stage" ref={m.sceneRef} tabIndex={-1}>
            {step === 'common' ? <PagedStep mentorId={m.mentorId} kind="common" skipError={skip.error} /> : null}
            {step === 'faction' ? <FactionStage mentorId={m.mentorId} /> : null}
            {step === 'mentor' ? (
              <PagedStep
                mentorId={m.mentorId}
                kind="mentor"
                faction={m.profile.faction ?? null}
                returning={m.view.returning}
                leaveFresh={m.leaveFresh}
                stageId={m.stageId}
                skipError={skip.error}
              />
            ) : null}
          </div>
        </>
      )}
      <ConfirmDialog
        open={skip.open}
        title={t('intro.skip.confirmTitle')}
        message={t('intro.skip.confirmMessage')}
        confirmLabel={t('intro.skip.confirmLabel')}
        busy={skip.busy}
        onConfirm={() => void skip.confirm()}
        onCancel={skip.close}
      />
      <p role="status" className="visually-hidden">
        {m.takeover}
      </p>
    </SceneFrame>
  );
}

/** Ba mốc tiến trình ở giữa trên. */
function Progress({ step }: { step: IntroStep }): ReactElement | null {
  const current = progressIndex(step);
  if (current < 0) return null;
  const steps = ['common', 'faction', 'mentor'] as const;
  return (
    <nav className="in-progress st-panel" aria-label={t('intro.progress.label')}>
      <ol className="in-progress__steps">
        {steps.map((id, index) => (
          <li
            key={id}
            className={cx('in-progress__item', index < current && 'is-past', index === current && 'is-current')}
            aria-current={index === current ? 'step' : undefined}
          >
            <span className="in-progress__dot" aria-hidden="true">
              {index < current ? <Icon name="check" size={16} /> : index + 1}
            </span>
            <span className="in-progress__label">{t(`intro.progress.${id}`)}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Khung hội thoại: người nói đứng + hộp thoại. Người nói và lời đổi cùng lúc theo `mentorId`. */
function Dialogue(props: {
  mentorId: MentorId;
  text: string;
  below?: ReactNode;
  actions: ReactNode;
  pager?: ReactNode;
  actionsRef?: Ref<HTMLDivElement>;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  /** Phần cảnh phía trên hộp thoại (thẻ cờ…). */
  children?: ReactNode;
}): ReactElement {
  const { mentorId } = props;
  const name = t(`mentor.${mentorId}.name`);
  const title = t(`mentor.${mentorId}.title`);
  return (
    <div className="in-group" role="group" aria-label={t('intro.dialog', { name })} onKeyDown={props.onKeyDown}>
      {props.children}
      <div key={`s-${mentorId}`} className="in-speaker in-fade" data-testid="intro-speaker" data-mentor={mentorId}>
        <span className="in-speaker__glow" aria-hidden="true" />
        <StageFigure defId={mentorId} w={300} frame="frame" className="in-speaker__figure" />
        <span className="visually-hidden">
          {name} — {title}
        </span>
      </div>
      <div className="st-dialogue in-box">
        <div key={`n-${mentorId}`} className="in-box__tab in-fade" aria-hidden="true">
          <span className="st-plate">{name}</span>
        </div>
        <span className="in-box__role" aria-hidden="true">{title}</span>
        <div className="in-box__main">
          <div key={`b-${mentorId}`} className="in-box__text in-fade">
            <p className="in-text" aria-live="polite">
              {props.text}
            </p>
            {props.below}
            {props.pager}
          </div>
          <div className="in-box__actions" ref={props.actionsRef}>
            {props.actions}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Hội thoại nhiều trang: Coby giới thiệu (`common`) hoặc người dẫn phe dặn dò (`mentor`). */
function PagedStep(props: {
  mentorId: MentorId;
  kind: 'common' | 'mentor';
  faction?: FactionId | null;
  returning?: boolean;
  leaveFresh?: LeaveTarget;
  stageId?: string | null;
  skipError: string | null;
}): ReactElement {
  const common = useCommonSeen();
  const mentor = useMentorProceed({
    faction: props.faction ?? null,
    returning: props.returning ?? false,
    leaveFresh: props.leaveFresh ?? 'hub',
    stageId: props.stageId ?? null,
  });
  const step: StepAction = props.kind === 'common' ? common : mentor;
  const d = usePagedDialog(step.keys);
  const { total, current, isLast, flip } = d;
  const returning = props.returning ?? false;
  const lastLabel =
    props.kind === 'common' ? t('intro.common.toFaction') : returning ? t('intro.mentor.toShip') : t('intro.mentor.toBattle');
  const lastTestId = props.kind === 'common' ? 'intro-next' : 'mentor-continue';
  const error = step.error ?? props.skipError;

  return (
    <Dialogue
      mentorId={props.mentorId}
      text={d.text}
      onKeyDown={d.onKeyDown}
      actionsRef={d.actionsRef}
      below={error ? <InlineError message={error} /> : null}
      pager={
        total > 1 ? (
          <div className="in-pager">
            <span className="in-pager__dots" aria-hidden="true">
              {step.keys.map((key, i) => (
                <i key={key} className={cx('in-pager__dot', i === current && 'is-current', i < current && 'is-past')} />
              ))}
            </span>
            <span className="in-pager__text num" data-testid="intro-page">
              {t('intro.page', { n: current + 1, total })}
            </span>
          </div>
        ) : null
      }
      actions={
        <>
          {current > 0 ? (
            <button type="button" className="st-btn st-btn--lg" data-testid="intro-prev" onClick={() => flip(-1)}>
              <Icon name="back" size={22} />
              {t('intro.prev')}
            </button>
          ) : null}
          <StageCta
            data-next=""
            size="sm"
            className="btn--primary"
            icon={isLast ? (props.kind === 'common' ? 'flag' : returning ? 'hub' : 'play') : 'forward'}
            busy={step.busy}
            testId={isLast ? lastTestId : 'intro-next'}
            onClick={() => (isLast ? void step.run() : flip(1))}
          >
            {isLast ? lastLabel : t('intro.next')}
          </StageCta>
        </>
      }
    />
  );
}

/** Bước chọn phe: hai thẻ cờ lớn; hộp thoại của Coby dẫn dắt; xác nhận/huỷ nằm ở cuối hộp. */
function FactionStage({ mentorId }: { mentorId: MentorId }): ReactElement {
  const choice = useFactionChoice();
  const { preview, status, errorCode, sending, refs, cancel } = choice;
  const reasonId = useId();
  const text = preview ? t(`intro.faction.preview.${preview}`) : t('intro.faction.prompt');
  const failed = status === 'error';

  return (
    <Dialogue
      mentorId={mentorId}
      text={text}
      onKeyDown={choice.onKeyDown}
      below={
        status === 'error' && errorCode ? (
          <div className="in-error" role="alert" data-testid="faction-error">
            <Icon name="warning" size={22} />
            <span>
              {t('intro.faction.error')} {errorText(errorCode)}
            </span>
          </div>
        ) : null
      }
      actions={
        <div
          className="in-confirm"
          data-testid={preview ? 'faction-preview' : undefined}
          data-faction={preview ?? undefined}
          aria-busy={sending || undefined}
        >
          <div className="in-confirm__status" role="status">
            {sending ? t('intro.faction.sending') : null}
          </div>
          <div className="in-confirm__buttons">
            {preview ? (
              <button type="button" className="st-btn st-btn--lg" aria-disabled={sending || undefined} data-testid="faction-cancel" onClick={cancel}>
                {t('intro.faction.cancel')}
              </button>
            ) : null}
            {preview === null ? (
              <StageCta icon="check" size="sm" disabled className="btn--primary" testId="faction-confirm" aria-describedby={reasonId}>
                {t('intro.faction.confirmDisabled')}
              </StageCta>
            ) : failed ? (
              <StageCta icon="retry" size="sm" className="btn--primary" testId="faction-retry" onClick={() => void choice.submit()}>
                {t('intro.faction.retry')}
              </StageCta>
            ) : (
              <StageCta
                icon="check"
                size="sm"
                className="btn--primary"
                busy={sending}
                testId="faction-confirm"
                onClick={() => void choice.submit()}
              >
                {t('intro.faction.confirm', { name: t(`faction.${preview}.name`) })}
              </StageCta>
            )}
          </div>
          {preview === null ? (
            <p id={reasonId} className="in-confirm__reason">
              {t('intro.faction.reason')}
            </p>
          ) : null}
        </div>
      }
    >
      <div className="in-cards">
        <div className="in-cards__row">
          {FACTIONS.map((id) => {
            const guide = mentorIdFor({ faction: id });
            const active = preview === id;
            return (
              <button
                key={id}
                ref={refs[id]}
                type="button"
                className="st-frame st-frame--dark in-card"
                data-side={id}
                aria-pressed={active}
                aria-disabled={sending || undefined}
                data-testid={`faction-card-${id}`}
                onClick={() => choice.choose(id)}
              >
                <span className="in-card__cloth">
                  <FactionEmblem id={id} />
                </span>
                <span className="in-card__name">
                  <Icon name={FACTION_ICON[id]} size={32} />
                  {t(`faction.${id}.name`)}
                  {active ? (
                    <span className="st-chip st-chip--brass in-card__mark">
                      <Icon name="check" size={18} />
                      {t('intro.faction.viewing')}
                    </span>
                  ) : null}
                </span>
                <span className="in-card__creed">{t(`intro.faction.cardHint.${id}`)}</span>
                <span className="in-card__desc">{t(`faction.${id}.desc`)}</span>
                <span className="in-card__guide">
                  <Portrait defId={guide} size="sm" />
                  <span className="in-card__guide-text">
                    <strong>{t(`mentor.${guide}.name`)}</strong>
                    <span>{t(`mentor.${guide}.title`)}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="in-cards__note st-outline">
          <Icon name="info" size={22} />
          {t('faction.note')}
        </p>
      </div>
    </Dialogue>
  );
}
