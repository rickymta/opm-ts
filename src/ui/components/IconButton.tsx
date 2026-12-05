import type { ButtonHTMLAttributes, MouseEvent, ReactElement } from 'react';
import { audio } from '../../audio';
import { Icon, type IconName } from '../art/Icon';
import './IconButton.css';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'children'> {
  icon: IconName;
  /** Bắt buộc: aria-label + title. */
  label: string;
  size?: number;
  silent?: boolean;
  pressed?: boolean;
}

export function IconButton({
  icon,
  label,
  size = 20,
  silent = false,
  pressed,
  className,
  onClick,
  ...rest
}: IconButtonProps): ReactElement {
  const handleClick = (e: MouseEvent<HTMLButtonElement>): void => {
    if (!silent) audio.play('tap');
    onClick?.(e);
  };
  return (
    <button
      {...rest}
      type="button"
      className={`iconbtn${className ? ` ${className}` : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={handleClick}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}
