import { useId } from 'react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactElement, ReactNode } from 'react';
import { audio } from '../../audio';
import { formatRoute } from '../../app/router';
import type { Route } from '../../app/route';
import { Icon, type IconName } from '../art/Icon';
import './stage.css';
import './stage-kit.css';

type Rest<T> = Omit<T, 'className' | 'children' | 'onClick' | 'href' | 'type'>;
type AnyClick = MouseEvent<HTMLElement>;

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function tapThen(silent: boolean | undefined, onClick: ((e: AnyClick) => void) | undefined) {
  return (e: AnyClick): void => {
    if (!silent) audio.play('tap');
    onClick?.(e);
  };
}

function renderIcon(icon: IconName | ReactNode, size: number): ReactNode {
  return typeof icon === 'string' ? <Icon name={icon as IconName} size={size} /> : icon;
}

/* ───────── StageTile ───────── */

export interface StageTileProps extends Rest<ButtonHTMLAttributes<HTMLButtonElement> & AnchorHTMLAttributes<HTMLAnchorElement>> {
  /** Tên icon hoặc node tuỳ ý (vd. chân dung) đặt trong ô nghệ thuật. */
  icon: IconName | ReactNode;
  label: string;
  to?: Route;
  onClick?: (e: AnyClick) => void;
  size?: 'sm' | 'md' | 'lg';
  round?: boolean;
  /** Chấm đỏ thông báo. */
  dot?: boolean;
  badge?: ReactNode;
  bubble?: ReactNode;
  lockText?: string;
  locked?: boolean;
  pressed?: boolean;
  silent?: boolean;
  className?: string;
  testId?: string;
  /** Vẽ trong ô nghệ thuật, sau icon. */
  children?: ReactNode;
}

export function StageTile({
  icon, label, to, onClick, size = 'md', round = false, dot = false, badge, bubble, lockText, locked = false,
  pressed, silent, className, testId, children, ...rest
}: StageTileProps): ReactElement {
  const cls = cx('st-tile', size !== 'md' && `st-tile--${size}`, round && 'st-tile--round', className);
  const inner = (
    <>
      {bubble ? <span className="st-tile__bubble">{bubble}</span> : null}
      <span className="st-tile__art">
        {renderIcon(icon, 46)}
        {children}
        {dot ? <i className="st-tile__dot" aria-hidden="true" /> : null}
        {badge !== undefined && badge !== null ? <span className="st-tile__badge">{badge}</span> : null}
      </span>
      <span className="st-tile__label st-outline">{label}</span>
      {lockText ? <span className="st-tile__lock">{lockText}</span> : null}
    </>
  );
  const common = {
    className: cls,
    'data-testid': testId,
    'data-locked': locked ? 'true' : undefined,
    'aria-pressed': pressed,
    onClick: tapThen(silent, onClick),
  };
  if (to) {
    return <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} {...common} href={formatRoute(to)}>{inner}</a>;
  }
  return <button {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)} {...common} type="button">{inner}</button>;
}

/* ───────── StagePill ───────── */

export interface StagePillProps extends Rest<AnchorHTMLAttributes<HTMLElement>> {
  icon: IconName | ReactNode;
  value: ReactNode;
  label?: string;
  to?: Route;
  silent?: boolean;
  className?: string;
  testId?: string;
  title?: string;
}

export function StagePill({ icon, value, label, to, silent, className, testId, title, ...rest }: StagePillProps): ReactElement {
  const inner = (
    <>
      <span className="st-pill__icon">{renderIcon(icon, 30)}</span>
      <span className="st-pill__body">
        {label ? <span className="st-pill__label">{label}</span> : null}
        <span className="st-pill__value">{value}</span>
      </span>
    </>
  );
  if (to) {
    return (
      <a
        {...rest}
        className={cx('st-pill', 'st-pill--link', className)}
        href={formatRoute(to)}
        data-testid={testId}
        title={title}
        onClick={tapThen(silent, undefined)}
      >
        {inner}
      </a>
    );
  }
  return <div {...(rest as object)} className={cx('st-pill', className)} data-testid={testId} title={title}>{inner}</div>;
}

/* ───────── StageTitle ───────── */

export interface StageTitleProps {
  children: ReactNode;
  as?: 'h1' | 'h2';
  className?: string;
  testId?: string;
}

export function StageTitle({ children, as: Tag = 'h1', className, testId, ...rest }: StageTitleProps): ReactElement {
  return (
    <Tag {...rest} className={cx('st-title', className)} data-testid={testId}>
      <span className="st-title__text">{children}</span>
    </Tag>
  );
}

/* ───────── StageRoundButton ───────── */

export interface StageRoundButtonProps extends Rest<ButtonHTMLAttributes<HTMLButtonElement> & AnchorHTMLAttributes<HTMLAnchorElement>> {
  icon: IconName | ReactNode;
  /** Thành `aria-label` + chữ ẩn thị giác. */
  label: string;
  onClick?: (e: AnyClick) => void;
  to?: Route;
  size?: 'sm' | 'md' | 'lg';
  pressed?: boolean;
  disabled?: boolean;
  /** Chú thích nhìn thấy dưới nút. */
  caption?: string;
  silent?: boolean;
  className?: string;
  testId?: string;
}

export function StageRoundButton({
  icon, label, onClick, to, size = 'md', pressed, disabled = false, caption, silent, className, testId, ...rest
}: StageRoundButtonProps): ReactElement {
  const circle = cx('st-roundbtn', size !== 'md' && `st-roundbtn--${size}`);
  const iconPx = size === 'lg' ? 48 : size === 'sm' ? 28 : 36;
  const inner = (
    <>
      {renderIcon(icon, iconPx)}
      <span className="visually-hidden">{label}</span>
    </>
  );
  const handle = (e: AnyClick): void => {
    if (disabled) { e.preventDefault(); return; }
    tapThen(silent, onClick)(e);
  };
  const control = to ? (
    <a
      {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
      className={circle}
      href={formatRoute(to)}
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={disabled ? 'true' : undefined}
      data-testid={testId}
      onClick={handle}
    >
      {inner}
    </a>
  ) : (
    <button
      {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
      type="button"
      className={circle}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      data-testid={testId}
      onClick={handle}
    >
      {inner}
    </button>
  );
  return (
    <span className={cx('st-roundwrap', className)}>
      {control}
      {caption ? <span className="st-roundwrap__caption st-outline" aria-hidden="true">{caption}</span> : null}
    </span>
  );
}

/* ───────── StageCta ───────── */

export interface StageCtaProps extends Rest<ButtonHTMLAttributes<HTMLButtonElement> & AnchorHTMLAttributes<HTMLAnchorElement>> {
  children: ReactNode;
  onClick?: (e: AnyClick) => void;
  to?: Route;
  /** `aria-disabled` (vẫn focus được), không gọi onClick. */
  disabled?: boolean;
  busy?: boolean;
  icon?: IconName;
  /** `submit` = nút gửi thật của form (khi disabled/busy không gửi). Mặc định `button`. */
  type?: 'button' | 'submit';
  /** `md` 84 cao/chữ 34 (hàng hành động, cửa sổ giữa); `sm` 64/26 (chân cột chi tiết). Mặc định `md`. */
  size?: 'md' | 'sm';
  silent?: boolean;
  className?: string;
  testId?: string;
}

export function StageCta({
  children, onClick, to, disabled = false, busy = false, icon, type = 'button', size = 'md', silent, className, testId, ...rest
}: StageCtaProps): ReactElement {
  const off = disabled || busy;
  const handle = (e: AnyClick): void => {
    if (off) { e.preventDefault(); return; }
    tapThen(silent, onClick)(e);
  };
  const inner = (
    <span className="st-cta__inner">
      {icon ? <Icon name={icon} size={size === 'sm' ? 30 : 36} /> : null}
      <span className="st-cta__label">{children}</span>
    </span>
  );
  const common = {
    className: cx('st-cta', size === 'sm' && 'st-cta--sm', className),
    'aria-disabled': off ? ('true' as const) : undefined,
    'aria-busy': busy ? ('true' as const) : undefined,
    'data-testid': testId,
    onClick: handle,
  };
  if (to) {
    return <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} {...common} href={formatRoute(to)}>{inner}</a>;
  }
  return <button {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)} {...common} type={type}>{inner}</button>;
}

/* ───────── StageSwitch ───────── */

export interface StageSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Tên truy cập; hoặc dùng `aria-labelledby` trỏ tới nhãn có sẵn. */
  label?: string;
  'aria-labelledby'?: string;
  /** Nhãn nhìn thấy (hàng nhãn + công tắc); nếu không có `label`/`aria-labelledby` thì cũng là tên truy cập. */
  children?: ReactNode;
  caption?: ReactNode;
  rowClassName?: string;
  /** Chữ trạng thái nhìn thấy cạnh công tắc. */
  onLabel?: string;
  offLabel?: string;
  disabled?: boolean;
  silent?: boolean;
  className?: string;
  testId?: string;
}

/** Công tắc đồng thau: `<button role="switch" aria-checked>`. */
export function StageSwitch({
  checked, onChange, label, 'aria-labelledby': labelledBy, children, caption, rowClassName, onLabel, offLabel, disabled = false, silent, className, testId,
}: StageSwitchProps): ReactElement {
  const text = checked ? onLabel : offLabel;
  const rowId = useId();
  const visible = children ?? caption;
  const hasVisible = visible !== undefined && visible !== null && visible !== false;
  const nameBy = labelledBy ?? (!label && hasVisible ? rowId : undefined);
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={nameBy ? undefined : label}
      aria-labelledby={nameBy}
      disabled={disabled}
      className={cx('st-switch', className)}
      data-testid={testId}
      onClick={() => {
        if (!silent) audio.play('tap');
        onChange(!checked);
      }}
    >
      <span className="st-switch__track" aria-hidden="true"><span className="st-switch__thumb" /></span>
      {text ? <span className="st-switch__text">{text}</span> : null}
    </button>
  );
  if (!hasVisible) return control;
  return (
    <div className={cx('st-switch-row', rowClassName)}>
      <span id={rowId} className="st-switch-row__label">{visible}</span>
      {control}
    </div>
  );
}
