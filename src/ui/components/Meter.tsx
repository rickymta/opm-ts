import type { ReactElement } from 'react';
import './Meter.css';

export interface MeterProps {
  value: number;
  max: number;
  label: string;
  tone?: 'signal' | 'ok' | 'amber' | 'danger';
  showValue?: boolean;
  testId?: string;
}

export function Meter({ value, max, label, tone = 'signal', showValue = true, testId }: MeterProps): ReactElement {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="meter" data-testid={testId}>
      <div className="meter__head">
        <span className="meter__label">{label}</span>
        {showValue ? <span className="meter__val num">{value}/{max}</span> : null}
      </div>
      <div className={`meter__track meter__track--${tone}`} role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <div className="meter__fill anim" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
