import type { ReactElement } from 'react';
import { t } from '../../../i18n';
import { Icon } from '../../art/Icon';
import type { Box } from '../measure';
import type { EffectPlan } from '../plan';
import { FloatGlyphIcon, HexOutline } from './glyphs';
import { boxVars, ms, px, vars } from './util';

type P<T extends EffectPlan['type']> = Extract<EffectPlan, { type: T }>;

/** Vị trí neo của số nổi / nhãn: giữa-trên thẻ, lệch theo lane để không chồng nhau. */
function popVars(box: Box, lane: number, topFrac: number, dur: number): ReturnType<typeof vars> {
  const side = lane % 2 === 0 ? -1 : 1;
  return vars({
    '--px': px(box.x + box.w / 2 + side * Math.min(box.w * 0.18, 14) * (lane > 0 ? 1 : 0)),
    '--py': px(box.y + box.h * topFrac - lane * 18),
    '--fdur': ms(dur),
    '--lane-d': ms(lane * 70),
  });
}

export function FloatEffect({ plan, box, dur, reduced }: { plan: P<'float'>; box: Box; dur: number; reduced: boolean }): ReactElement {
  return (
    <span
      className={`vfx-pop vfx-float vfx-float--${plan.tone}${reduced ? ' vfx-pop--r' : ''}`}
      style={popVars(box, plan.lane, 0.3, dur)}
    >
      <FloatGlyphIcon glyph={plan.glyph} />
      <span className="vfx-float__num num">{plan.text}</span>
    </span>
  );
}

export function LabelEffect({ plan, box, dur, reduced }: { plan: P<'label'>; box: Box; dur: number; reduced: boolean }): ReactElement {
  return (
    <span
      className={`vfx-pop vfx-label vfx-label--${plan.tone}${reduced ? ' vfx-pop--r' : ''}`}
      style={popVars(box, plan.lane, 0.55, dur)}
    >
      {t(plan.key, plan.params)}
    </span>
  );
}

export function TagEffect({ plan, box, dur, reduced }: { plan: P<'tag'>; box: Box; dur: number; reduced: boolean }): ReactElement {
  return (
    <span
      className={`vfx-pop vfx-tag vfx-tag--${plan.negative ? 'neg' : 'pos'}${plan.expired ? ' vfx-tag--expired' : ''}${reduced ? ' vfx-pop--r' : ''}`}
      style={popVars(box, plan.lane, 0.1, dur)}
    >
      <Icon name={plan.status} size={14} />
      <span className="vfx-tag__name">{t(`status.${plan.status}.name`)}</span>
      {plan.expired ? <span className="vfx-tag__x" aria-hidden="true">×</span> : null}
    </span>
  );
}

const SHARDS = [0, 1, 2, 3, 4, 5, 6];
const SPARKS = [0, 1, 2, 3, 4];

export function FxEffect({ plan, box, dur, reduced }: { plan: P<'fx'>; box: Box; dur: number; reduced: boolean }): ReactElement {
  const style = boxVars(box, { '--fdur': ms(Math.min(dur, 900)) });
  const cls = `vfx-fx vfx-fx--${plan.fx}${reduced ? ' vfx-fx--r' : ''}`;
  if (reduced) return <span className={cls} style={style} />;
  switch (plan.fx) {
    case 'reticle':
      return (
        <span className={cls} style={style}>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M20 2v10M20 28v10M2 20h10M28 20h10" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        </span>
      );
    case 'shieldBreak':
      return (
        <span className={cls} style={style}>
          {SHARDS.map((i) => (
            <i key={i} style={vars({ '--a': `${i * (360 / SHARDS.length) + 12}deg`, '--r': `${26 + (i % 3) * 8}px` })} />
          ))}
        </span>
      );
    case 'hex':
    case 'hexFortify':
      return (
        <span className={cls} style={style}>
          <HexOutline />
        </span>
      );
    case 'sparkle':
      return (
        <span className={cls} style={style}>
          {SPARKS.map((i) => (
            <i key={i} style={vars({ '--ox': `${(i - 2) * 16}px`, '--pd': ms(i * 50) })} />
          ))}
        </span>
      );
    case 'koFall':
      return (
        <span className={cls} style={style}>
          <b />
          {SPARKS.map((i) => (
            <i key={i} style={vars({ '--ox': `${(i - 2) * 18}px`, '--pd': ms(i * 60) })} />
          ))}
        </span>
      );
    case 'warn':
      return (
        <span className={cls} style={style}>
          <b />
          <b className="vfx-fx__second" />
        </span>
      );
    case 'sputter':
      return (
        <span className={cls} style={style}>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <path d="M8 24l8-6-4 8 10-8-5 10 11-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <i style={vars({ '--ox': '-14px', '--pd': '0ms' })} />
          <i style={vars({ '--ox': '4px', '--pd': '80ms' })} />
          <i style={vars({ '--ox': '16px', '--pd': '40ms' })} />
        </span>
      );
  }
}

export function SummonEffect({ box, dur, reduced }: { box: Box; dur: number; reduced: boolean }): ReactElement {
  return (
    <span className={`vfx-summon${reduced ? ' vfx-summon--r' : ''}`} style={boxVars(box, { '--fdur': ms(Math.min(dur, 900)) })}>
      <i />
      <i />
    </span>
  );
}
