import { useId, type ButtonHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { audio } from '../../audio';
import { Icon, type IconName } from '../art/Icon';
import { Spinner } from './Spinner';
import './Button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg' | 'sm';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  busy?: boolean;
  block?: boolean;
  /** Không phát âm khi bấm. */
  silent?: boolean;
  /** Nút bị khoá: hiện biểu tượng `lock` thay biểu tượng gốc, không bấm được. */
  locked?: boolean;
  /** Lý do khoá/vô hiệu, hiện ngay dưới nút (12px) và gắn `aria-describedby`. */
  reason?: string;
  type?: 'button' | 'submit' | 'reset';
  children?: ReactNode;
}

export function btnClass(variant: ButtonVariant, size: ButtonSize, block: boolean, extra?: string): string {
  return `btn btn--${variant} btn--${size}${block ? ' btn--block' : ''}${extra ? ` ${extra}` : ''}`;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  busy = false,
  block = false,
  silent = false,
  locked = false,
  reason,
  type = 'button',
  className,
  disabled,
  onClick,
  children,
  ...rest
}: ButtonProps): ReactElement {
  const reasonId = useId();
  const handleClick = (e: MouseEvent<HTMLButtonElement>): void => {
    if (locked) {
      e.preventDefault();
      return;
    }
    if (!silent) audio.play('tap');
    onClick?.(e);
  };
  const iconSize = size === 'lg' ? 22 : 18;
  const describedBy = reason ? [rest['aria-describedby'], reasonId].filter(Boolean).join(' ') : rest['aria-describedby'];
  const button = (
    <button
      {...rest}
      type={type}
      className={btnClass(variant, size, block, className)}
      disabled={disabled || busy}
      aria-disabled={locked ? true : rest['aria-disabled']}
      aria-busy={busy || undefined}
      aria-describedby={describedBy}
      data-locked={locked ? '' : undefined}
      onClick={handleClick}
    >
      {busy ? <Spinner size={16} /> : locked ? <Icon name="lock" size={iconSize} /> : icon ? <Icon name={icon} size={iconSize} /> : null}
      {children !== undefined && children !== null ? <span className="btn__label">{children}</span> : null}
    </button>
  );
  if (!reason) return button;
  return (
    <span className={`btn-wrap${block ? ' btn-wrap--block' : ''}`}>
      {button}
      <span id={reasonId} className="btn__reason">{reason}</span>
    </span>
  );
}
