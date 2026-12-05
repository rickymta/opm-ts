import type { AnchorHTMLAttributes, ReactElement, ReactNode } from 'react';
import { audio } from '../../audio';
import { formatRoute } from '../../app/router';
import type { Route } from '../../app/route';
import { Icon, type IconName } from '../art/Icon';
import { btnClass, type ButtonSize, type ButtonVariant } from './Button';
import './Button.css';

export interface LinkButtonProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: Route;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  block?: boolean;
  silent?: boolean;
  children?: ReactNode;
}

export function LinkButton({
  to,
  variant = 'secondary',
  size = 'md',
  icon,
  block = false,
  silent = false,
  className,
  onClick,
  children,
  ...rest
}: LinkButtonProps): ReactElement {
  return (
    <a
      {...rest}
      href={formatRoute(to)}
      className={btnClass(variant, size, block, className)}
      onClick={(e) => {
        if (!silent) audio.play('tap');
        onClick?.(e);
      }}
    >
      {icon ? <Icon name={icon} size={size === 'lg' ? 22 : 18} /> : null}
      {children !== undefined && children !== null ? <span className="btn__label">{children}</span> : null}
    </a>
  );
}
