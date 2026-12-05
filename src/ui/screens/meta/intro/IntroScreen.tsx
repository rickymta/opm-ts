import { useEffect, useId, useRef } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode, RefObject } from 'react';
import type { FactionId } from '../../../../contracts/profile';
import {
  Button,
  ConfirmDialog,
  Icon,
  InlineError,
  Portrait,
  Tag,
  mentorIdFor,
  t,
  usePrefs,
} from '../_shared/platform';
import type { IconName, MentorId } from '../_shared/platform';
import { errorText } from '../_shared/text';
import { cx } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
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
import './IntroScreen.css';

/**
 * Khung hội thoại: người nói (ảnh + tên + chức danh) và bong lời thoại đổi CÙNG LÚC theo `mentorId`.
 * ≥ 768: lưới 2 cột (người nói trái, hội thoại phải); < 768: người nói nằm trên hội thoại.
 */
function Scene(props: {
  mentorId: MentorId;
  text: string;
  bubbleExtra?: ReactNode;
  children?: ReactNode;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
}): ReactElement {
  const { mentorId } = props;
  const bp = useBreakpoint();
  const name = t(`mentor.${mentorId}.name`);
  return (
    <div className="mt-intro__scene" role="group" aria-label={t('intro.dialog', { name })} onKeyDown={props.onKeyDown}>
      <div key={`s-${mentorId}`} className="mt-intro__speaker mt-intro__fade" data-testid="intro-speaker" data-mentor={mentorId}>
        <Portrait defId={mentorId} size={bp === 'mobile' ? 'lg' : 'xl'} />
        <div className="mt-intro__who">
          <span className="mt-intro__name">{name}</span>
          <span className="mt-intro__role">{t(`mentor.${mentorId}.title`)}</span>
        </div>
      </div>
      <div className="mt-intro__dialog">
        <div key={`b-${mentorId}`} className="mt-intro__bubble mt-intro__fade">
          <p className="mt-intro__text" aria-live="polite">
            {props.text}
          </p>
          {props.bubbleExtra}
        </div>
        {props.children}
      </div>
    </div>
  );
}

/** Hội thoại nhiều trang (Lão Đăng giới thiệu / người hướng dẫn phe dặn dò). */
function PagedDialog(props: {
  mentorId: MentorId;
  step: StepAction;
  lastLabel: string;
  lastTestId: string;
  lastIcon: IconName;
  skip: boolean;
}): ReactElement {
  const { step } = props;
  const d = usePagedDialog(step.keys);
  const { total, current, isLast, flip } = d;

  return (
    <Scene mentorId={props.mentorId} text={d.text} onKeyDown={d.onKeyDown}>
      <div className="mt-intro__actions" ref={d.actionsRef}>
        {total > 1 ? (
          <span className="mt-intro__page num" data-testid="intro-page">
            {t('intro.page', { n: current + 1, total })}
          </span>
        ) : null}
        <div className="mt-intro__buttons">
          {current > 0 ? (
            <Button variant="secondary" icon="back" data-testid="intro-prev" onClick={() => flip(-1)}>
              {t('intro.prev')}
            </Button>
          ) : null}
          <Button
            data-next=""
            variant="primary"
            size="lg"
            icon={isLast ? props.lastIcon : 'forward'}
            busy={step.busy}
            data-testid={isLast ? props.lastTestId : 'intro-next'}
            onClick={() => (isLast ? void step.run() : flip(1))}
          >
            {isLast ? props.lastLabel : t('intro.next')}
          </Button>
        </div>
        {step.error ? <InlineError message={step.error} /> : null}
      </div>
      {props.skip ? <SkipControl /> : null}
    </Scene>
  );
}

function CommonStep({ mentorId, skip }: { mentorId: MentorId; skip: boolean }): ReactElement {
  const step = useCommonSeen();
  return (
    <PagedDialog
      mentorId={mentorId}
      step={step}
      lastLabel={t('intro.common.toFaction')}
      lastTestId="intro-next"
      lastIcon="flag"
      skip={skip}
    />
  );
}

function FactionStep({ mentorId }: { mentorId: MentorId }): ReactElement {
  const bp = useBreakpoint();
  const { motionReduced } = usePrefs();
  const choice = useFactionChoice();
  const confirmRef = useRef<HTMLDivElement>(null);
  const { preview, status, errorCode, sending, refs, cancel, onKeyDown } = choice;

  // Mobile: chọn thẻ thì cuộn cụm xác nhận vào tầm nhìn; focus vẫn ở thẻ.
  useEffect(() => {
    if (preview === null || bp !== 'mobile') return;
    confirmRef.current?.scrollIntoView({ block: 'nearest', behavior: motionReduced ? 'auto' : 'smooth' });
  }, [preview, bp, motionReduced]);

  const text = preview ? t(`intro.faction.preview.${preview}`) : t('intro.faction.prompt');
  const error =
    status === 'error' && errorCode ? (
      <div className="mt-intro__error" role="alert" data-testid="faction-error">
        <Icon name="warning" size={18} />
        <span>
          {t('intro.faction.error')} {errorText(errorCode)}
        </span>
      </div>
    ) : null;

  return (
    <Scene mentorId={mentorId} text={text} bubbleExtra={error} onKeyDown={onKeyDown}>
      <div className="mt-intro__cards">
        {FACTIONS.map((id) => {
          const guide = mentorIdFor({ faction: id });
          const active = preview === id;
          return (
            <button
              key={id}
              ref={refs[id]}
              type="button"
              className="mt-intro__card"
              aria-pressed={active}
              aria-disabled={sending || undefined}
              data-testid={`faction-card-${id}`}
              onClick={() => choice.choose(id)}
            >
              <span className="mt-intro__card-top">
                <Icon name={FACTION_ICON[id]} size={32} />
                <span className="mt-intro__card-name">{t(`faction.${id}.name`)}</span>
                {active ? (
                  <span className="mt-intro__card-mark">
                    <Icon name="check" size={20} />
                    <Tag tone="signal">{t('intro.faction.viewing')}</Tag>
                  </span>
                ) : null}
              </span>
              <span className="mt-intro__card-hint">{t(`intro.faction.cardHint.${id}`)}</span>
              <span className="mt-intro__card-guide">
                <Portrait defId={guide} size="sm" />
                <span>{t(`mentor.${guide}.name`)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <FactionConfirm
        id={preview}
        status={status}
        confirmRef={confirmRef}
        onConfirm={() => void choice.submit()}
        onCancel={cancel}
      />
    </Scene>
  );
}

/** Cụm xác nhận: luôn hiện dưới hai thẻ; chưa xem trước thì "Xác nhận" vô hiệu kèm lý do. */
function FactionConfirm(props: {
  id: FactionId | null;
  status: 'idle' | 'sending' | 'error';
  confirmRef: RefObject<HTMLDivElement | null>;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement {
  const { id } = props;
  const sending = props.status === 'sending';
  const failed = props.status === 'error';
  const mentor = id ? mentorIdFor({ faction: id }) : null;
  return (
    <div
      ref={props.confirmRef}
      className="mt-intro__preview"
      data-testid={id ? 'faction-preview' : undefined}
      data-faction={id ?? undefined}
      aria-busy={sending || undefined}
    >
      {id && mentor ? (
        <>
          <p className="mt-intro__desc">{t(`faction.${id}.desc`)}</p>
          <p className="mt-intro__guide">
            {t('intro.faction.guide', { name: t(`mentor.${mentor}.name`), title: t(`mentor.${mentor}.title`) })}
          </p>
        </>
      ) : null}
      <p className="mt-intro__note">{t('faction.note')}</p>
      <div className="mt-intro__status" role="status">
        {sending ? t('intro.faction.sending') : null}
      </div>
      <div className="mt-intro__buttons mt-intro__buttons--confirm">
        {id ? (
          <Button variant="secondary" aria-disabled={sending || undefined} data-testid="faction-cancel" onClick={props.onCancel}>
            {t('intro.faction.cancel')}
          </Button>
        ) : null}
        {id === null ? (
          <Button
            variant="primary"
            size="lg"
            locked
            reason={t('intro.faction.reason')}
            data-testid="faction-confirm"
          >
            {t('intro.faction.confirmDisabled')}
          </Button>
        ) : failed ? (
          <Button variant="primary" size="lg" icon="retry" data-testid="faction-retry" onClick={props.onConfirm}>
            {t('intro.faction.retry')}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            icon="check"
            busy={sending}
            data-testid="faction-confirm"
            onClick={props.onConfirm}
          >
            {t('intro.faction.confirm', { name: t(`faction.${id}.name`) })}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Bước tiến trình 3 mốc theo `step` đã lưu. */
function Progress({ step }: { step: IntroStep }): ReactElement | null {
  const current = progressIndex(step);
  if (current < 0) return null;
  const steps = ['common', 'faction', 'mentor'] as const;
  return (
    <nav className="mt-intro__progress" aria-label={t('intro.progress.label')}>
      <p className="mt-intro__progress-text" aria-hidden="true">
        {t('intro.progress.mobile', { n: current + 1, total: steps.length, name: t(`intro.progress.${steps[current] ?? 'common'}`) })}
      </p>
      <ol className="mt-intro__steps">
        {steps.map((id, index) => (
          <li
            key={id}
            className={cx('mt-intro__stepitem', index < current && 'is-past', index === current && 'is-current')}
            aria-current={index === current ? 'step' : undefined}
          >
            {index < current ? <Icon name="check" size={14} /> : null}
            <span className="mt-intro__steplabel">{t(`intro.progress.${id}`)}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function MentorStep(props: {
  mentorId: MentorId;
  faction: FactionId | null;
  returning: boolean;
  leaveFresh: LeaveTarget;
  stageId: string | null;
  skip: boolean;
}): ReactElement {
  const step = useMentorProceed(props);
  const { returning } = props;
  return (
    <PagedDialog
      mentorId={props.mentorId}
      step={step}
      lastLabel={returning ? t('intro.mentor.toShip') : t('intro.mentor.toBattle')}
      lastTestId="mentor-continue"
      lastIcon={returning ? 'hub' : 'play'}
      skip={props.skip}
    />
  );
}

function SkipControl(): ReactElement {
  const s = useSkipIntro();
  return (
    <div className="mt-intro__skip">
      <Button variant="ghost" icon="skip" data-testid="intro-skip" busy={s.busy} onClick={s.begin}>
        {t('intro.skip.label')}
      </Button>
      {s.error ? <InlineError message={s.error} /> : null}
      <ConfirmDialog
        open={s.open}
        title={t('intro.skip.confirmTitle')}
        message={t('intro.skip.confirmMessage')}
        confirmLabel={t('intro.skip.confirmLabel')}
        busy={s.busy}
        onConfirm={() => void s.confirm()}
        onCancel={s.close}
      />
    </div>
  );
}

export function IntroScreen(): ReactElement {
  const { profile, view, step, mentorId, stageId, sceneRef, title, leaveFresh, canSkip, takeover } = useIntroModel();
  const headingId = useId();

  return (
    <section
      className="mt-screen mt-screen--intro mt-intro"
      data-testid="screen-intro"
      data-step={step === 'leave' ? undefined : step}
      aria-labelledby={headingId}
    >
      <div className="mt-layout mt-intro__layout">
        <header className="mt-screen__head mt-intro__col">
          <div className="mt-screen__titles">
            <h1 id={headingId} className="mt-screen__title">
              {title}
            </h1>
          </div>
        </header>
        {step === 'leave' ? null : (
          <>
            <div className="mt-intro__col">
              <Progress step={step} />
            </div>
            <div className="mt-intro__frame mt-intro__col" ref={sceneRef} tabIndex={-1}>
              {step === 'common' ? <CommonStep mentorId={mentorId} skip={canSkip} /> : null}
              {step === 'faction' ? <FactionStep mentorId={mentorId} /> : null}
              {step === 'mentor' ? (
                <MentorStep
                  mentorId={mentorId}
                  faction={profile.faction ?? null}
                  returning={view.returning}
                  leaveFresh={leaveFresh}
                  stageId={stageId}
                  skip={canSkip}
                />
              ) : null}
            </div>
          </>
        )}
      </div>
      <p role="status" className="visually-hidden">
        {takeover}
      </p>
    </section>
  );
}
