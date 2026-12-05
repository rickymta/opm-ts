import type { ReactElement } from 'react';
import { t } from '../../../i18n';
import type { Point } from '../measure';
import type { EffectPlan } from '../plan';
import { ms, px, vars } from './util';

export function BannerEffect(props: {
  plan: Extract<EffectPlan, { type: 'banner' }>;
  at: Point;
  dur: number;
  reduced: boolean;
}): ReactElement {
  const { plan, reduced } = props;
  return (
    <div
      className={`vfx-banner vfx-banner--${plan.size} vfx-banner--${plan.tone}${reduced ? ' vfx-banner--r' : ''}`}
      style={vars({ '--cx': px(props.at.x), '--cy': px(props.at.y), '--vfx-dur': ms(props.dur) })}
    >
      <div className="vfx-banner__bar">
        <span className="vfx-banner__text">{t(plan.key, plan.params)}</span>
      </div>
    </div>
  );
}
