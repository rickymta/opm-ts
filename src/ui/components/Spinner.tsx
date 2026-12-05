import type { ReactElement } from 'react';
import { t } from '../../i18n';
import './Spinner.css';

export interface SpinnerProps {
  size?: number;
  /** Nhãn đọc cho trình đọc màn hình; bỏ qua → ẩn khỏi a11y. */
  label?: string;
  className?: string;
}

export function Spinner({ size = 18, label, className }: SpinnerProps): ReactElement {
  return (
    <span
      className={`spinner${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      role={label !== undefined ? 'status' : undefined}
      aria-hidden={label === undefined ? true : undefined}
    >
      {label !== undefined ? <span className="visually-hidden">{label || t('common.loading')}</span> : null}
    </span>
  );
}
