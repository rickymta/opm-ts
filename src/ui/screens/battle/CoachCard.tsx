import type { ReactElement } from 'react';
import { t } from '../../../i18n';
import type { ContentIndex } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { Portrait } from '../../art/Portrait';
import { coachLineKey, type CoachStep } from './coach';
import './Coach.css';

export interface CoachProps {
  step: CoachStep;
  content: ContentIndex;
  /** 'strip' = điện thoại (trong bảng ghim); 'card' = cột phải desktop. */
  variant: 'strip' | 'card';
  onNext: () => void;
  onSkip: () => void;
  /** Cảnh sân khấu: nút dùng `st-btn st-btn--sm` của bộ kit. */
  stage?: boolean;
}

/** Lời thoại: tên kỹ năng/đơn vị lấy từ nội dung server, dịch bằng t(). */
export function coachText(step: CoachStep, content: ContentIndex): string {
  const params: Record<string, string | number> = { ...step.params };
  if (step.names.skill) {
    const def = content.skill(step.names.skill);
    params.skill = def ? t(def.nameKey) : step.names.skill;
  }
  if (step.names.unit) params.unit = t(step.names.unit);
  return t(step.textKey, params);
}

export function Coach({ step, content, variant, onNext, onSkip, stage }: CoachProps): ReactElement {
  const text = step.collapsed ? t(coachLineKey(step.mentorId, 'auto')) : coachText(step, content);
  const mentorName = t(`mentor.${step.mentorId}.name`);
  return (
    <aside
      className="coach"
      data-testid="coach"
      data-step={step.id}
      data-mentor={step.mentorId}
      data-variant={variant}
      data-waiting={step.waiting ? '' : undefined}
      data-collapsed={step.collapsed ? '' : undefined}
      aria-label={t('coach.region')}
    >
      <div className="coach__who">
        <Portrait defId={step.mentorId} size={variant === 'strip' ? 'sm' : 'md'} label={mentorName} />
        {variant === 'card' ? <p className="coach__name">{mentorName}<span className="coach__title">{t(`mentor.${step.mentorId}.title`)}</span></p> : null}
      </div>
      <div className="coach__main">
        {step.collapsed ? null : (
          <p className="coach__head">
            <Icon name="book" size={14} />
            <span className="num">{t('coach.title', { n: step.n })}</span>
          </p>
        )}
        {variant === 'strip' ? <p className="coach__name">{mentorName}</p> : null}
        <p className="coach__text" role="status" aria-live="polite">
          <span className="coach__sr">{mentorName}: </span>
          <span data-testid={step.collapsed ? undefined : `coach-step-${step.n}`}>{text}</span>
        </p>
      </div>
      <div className="coach__actions">
        {step.needsAck && !step.collapsed ? (
          <button type="button" className={stage ? 'coach__btn coach__btn--next st-btn st-btn--sm' : 'coach__btn coach__btn--next'} data-testid="coach-next" onClick={onNext}>
            {t('coach.next')}
          </button>
        ) : null}
        <button type="button" className={stage ? 'coach__btn coach__btn--skip st-btn st-btn--sm st-btn--ghost' : 'coach__btn coach__btn--skip'} data-testid="coach-skip" onClick={onSkip}>
          {t('coach.skip')}
        </button>
      </div>
    </aside>
  );
}
