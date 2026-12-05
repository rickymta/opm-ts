/** Phụ kiện cảnh vòng 2: tab bìa hồ sơ, popover, huy hiệu, hình nhân vật. CSS: `stage-kit.css`. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, HTMLAttributes, KeyboardEvent, ReactElement, ReactNode, Ref } from 'react';
import { t } from '../../i18n';
import { audio } from '../../audio';
import type { UnitRole } from '../../contracts/battle';
import { Icon, type IconName } from '../art/Icon';
import { Portrait } from '../art/Portrait';
import './stage.css';
import './stage-kit.css';

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ───────── StageBadge / StageRoleBadge / StageLockPlate ───────── */

export interface StageBadgeProps {
  children?: ReactNode;
  /** Chỉ một chấm tròn (không chữ). */
  dot?: boolean;
  className?: string;
  testId?: string;
  /** Mô tả cho đọc màn hình (huy hiệu thường là trang trí → để trống thì `aria-hidden`). */
  label?: string;
}

/** Huy hiệu thông báo san hô (viền trắng 2, chữ 16). */
export function StageBadge({ children, dot = false, className, testId, label }: StageBadgeProps): ReactElement {
  return (
    <span
      className={cx('st-badge', dot && 'st-badge--dot', className)}
      data-testid={testId}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {dot ? null : children}
    </span>
  );
}

export interface StageRoleBadgeProps {
  role: UnitRole;
  className?: string;
  testId?: string;
}

/** Đĩa biểu tượng vai trò 28px (nền tối, viền đồng, icon theo màu vai trò). Tên vai trò làm nhãn truy cập. */
export function StageRoleBadge({ role, className, testId }: StageRoleBadgeProps): ReactElement {
  return (
    <span className={cx('st-role', `st-role--${role}`, className)} role="img" aria-label={t(`role.${role}`)} title={t(`role.${role}`)} data-testid={testId}>
      <Icon name={role} size={16} />
    </span>
  );
}

export interface StageLockPlateProps {
  /** Mặc định "Chưa mở". */
  children?: ReactNode;
  className?: string;
  testId?: string;
}

/** Nhãn khoá: icon khoá + chữ (màu xám nét đứt). */
export function StageLockPlate({ children, className, testId }: StageLockPlateProps): ReactElement {
  return (
    <span className={cx('st-lockplate', className)} data-testid={testId}>
      <Icon name="lock" size={18} />
      {children ?? t('common.notOpen')}
    </span>
  );
}

/* ───────── StageTabs ───────── */

export interface StageTabItem {
  id: string;
  label: ReactNode;
  icon?: IconName;
  /** Số đếm nhỏ cạnh nhãn. */
  count?: ReactNode;
  /** Huy hiệu thông báo (góc trên phải). */
  badge?: ReactNode;
  disabled?: boolean;
  /** `data-testid` của riêng nút tab. */
  testId?: string;
}

export interface StageTabsProps {
  tabs: readonly StageTabItem[];
  value: string;
  onChange: (id: string) => void;
  /** Tên của cả dải tab (aria-label). */
  label: string;
  /** Tiền tố id (mặc định tự sinh): nút `${base}-tab-${id}`, bảng `${base}-panel-${id}`. */
  idBase?: string;
  variant?: 'folder';
  silent?: boolean;
  className?: string;
  testId?: string;
}

/** id của nút tab / bảng tab theo tiền tố — dùng cho `StageTabPanel` hoặc `aria-labelledby`. */
export function stageTabIds(base: string, id: string): { tab: string; panel: string } {
  return { tab: `${base}-tab-${id}`, panel: `${base}-panel-${id}` };
}

/** Dải tab kiểu bìa hồ sơ đồng thau; `tablist`, roving tabindex, ←/→/Home/End tự chuyển tab. */
export function StageTabs({ tabs, value, onChange, label, idBase, variant = 'folder', silent, className, testId }: StageTabsProps): ReactElement {
  const auto = useId();
  const base = idBase ?? auto;
  const enabled = tabs.filter((tab) => !tab.disabled);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, id: string): void => {
    const at = enabled.findIndex((tab) => tab.id === id);
    let next = -1;
    if (e.key === 'ArrowRight') next = (at + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') next = (at - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    if (next < 0 || enabled.length === 0) return;
    e.preventDefault();
    const target = enabled[next];
    onChange(target.id);
    document.getElementById(stageTabIds(base, target.id).tab)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={cx('st-ftabs', `st-ftabs--${variant}`, className)} data-testid={testId}>
      {tabs.map((tab) => {
        const selected = tab.id === value;
        const ids = stageTabIds(base, tab.id);
        return (
          <button
            key={tab.id}
            id={ids.tab}
            type="button"
            role="tab"
            className="st-ftab"
            aria-selected={selected}
            aria-controls={ids.panel}
            tabIndex={selected ? 0 : -1}
            disabled={tab.disabled}
            data-testid={tab.testId}
            onKeyDown={(e) => onKey(e, tab.id)}
            onClick={() => {
              if (tab.id === value) return;
              if (!silent) audio.play('tap');
              onChange(tab.id);
            }}
          >
            {tab.icon ? <Icon name={tab.icon} size={22} /> : null}
            <span className="st-ftab__label">{tab.label}</span>
            {tab.count !== undefined && tab.count !== null ? <span className="st-ftab__count">{tab.count}</span> : null}
            {tab.badge !== undefined && tab.badge !== null ? <StageBadge>{tab.badge}</StageBadge> : null}
          </button>
        );
      })}
    </div>
  );
}

export interface StageTabPanelProps {
  idBase: string;
  id: string;
  value: string;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/** Bảng nội dung của một tab (ẩn khi không chọn). Dùng cùng `idBase` với `StageTabs`. */
export function StageTabPanel({ idBase, id, value, className, testId, children }: StageTabPanelProps): ReactElement {
  const ids = stageTabIds(idBase, id);
  return (
    <div id={ids.panel} role="tabpanel" aria-labelledby={ids.tab} hidden={id !== value} className={className} data-testid={testId}>
      {children}
    </div>
  );
}

/* ───────── StagePopover ───────── */

/** Props đưa vào nút gọi popover. */
export interface StagePopoverTriggerProps {
  ref: Ref<HTMLButtonElement>;
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  'aria-haspopup': 'dialog';
  onClick: () => void;
}

export interface StagePopoverProps {
  title: string;
  /** Render nút gọi: rải `props` lên một `<button>` (hoặc StageRoundButton/StageTile tương thích ref nút). */
  trigger: (props: StagePopoverTriggerProps) => ReactNode;
  /** Nội dung — chỉ được dựng khi đang mở. */
  children: ReactNode;
  placement?: 'right' | 'left' | 'bottom' | 'top';
  /**
   * Căn dọc theo cạnh nút gọi (với `right`/`left`: trên–giữa–dưới; với `top`/`bottom`: trái–giữa–phải). Mũi tên vẫn chỉ vào nút gọi.
   * Bỏ trống = hành vi cũ (`right`/`left` bám đỉnh nút, `top`/`bottom` căn giữa).
   */
  align?: 'start' | 'center' | 'end';
  /** `dark` (mặc định) hoặc `paper` (chỉ cho chữ kể chuyện). */
  variant?: 'dark' | 'paper';
  /** Bề rộng (px thiết kế). Mặc định 400. */
  width?: number;
  /** Chế độ điều khiển ngoài; bỏ trống = tự quản. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  testId?: string;
}

/** Lớp portal nằm trên popover: hộp thoại (`Dialog`) và toast (`ToastHost`). */
const DIALOG_SELECTOR = '.dlg__backdrop';
const LAYER_SELECTOR = '.dlg__backdrop, .toasts';

/** Một popover mở tại một thời điểm: mở cái mới thì đóng cái đang mở (không cần Provider). */
const openClosers = new Set<() => void>();

/**
 * Popover khung tối có mũi tên chỉ vào nút gọi. Đóng khi bấm ra ngoài / Esc / focus rời khỏi vùng; đóng bằng Esc trả focus về nút gọi.
 * Nội dung chỉ dựng khi mở. `aria-expanded` + `aria-controls` đi qua `trigger(props)`.
 */
export function StagePopover({
  title, trigger, children, placement = 'right', align, variant = 'dark', width, open: openProp, onOpenChange, className, testId,
}: StagePopoverProps): ReactElement {
  const [inner, setInner] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : inner;
  const id = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const onChangeRef = useRef(onOpenChange);
  onChangeRef.current = onOpenChange;

  const setOpen = (next: boolean): void => {
    if (!controlled) setInner(next);
    onChangeRef.current?.(next);
  };
  const closeRef = useRef<() => void>(() => undefined);
  closeRef.current = () => {
    if (!controlled) setInner(false);
    onChangeRef.current?.(false);
  };

  useEffect(() => {
    if (!open) return undefined;
    const closer = (): void => closeRef.current();
    for (const other of openClosers) other();
    openClosers.add(closer);
    const onDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && anchorRef.current?.contains(e.target)) return;
      // Hộp thoại / toast render qua portal: bấm trong đó không phải "ra ngoài".
      if (e.target instanceof Element && e.target.closest(LAYER_SELECTOR)) return;
      closer();
    };
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      // Lớp trên cùng nhận phím: có hộp thoại đang mở phía trên thì để hộp thoại lo.
      if (document.querySelector(DIALOG_SELECTOR)) return;
      e.stopPropagation();
      e.stopImmediatePropagation();
      closer();
      const fallback = Array.from(anchorRef.current?.querySelectorAll<HTMLElement>('button, a[href]') ?? []).find((el) => !el.closest('.st-pop'));
      (triggerRef.current ?? fallback)?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      openClosers.delete(closer);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  // Kẹp trong hộp sân khấu: đo MỘT lần khi mở (không vòng lặp), dịch bằng --pop-dx/--pop-dy (px thiết kế).
  const popRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pop = popRef.current;
    if (!open || !pop) return;
    pop.style.removeProperty('--pop-dx');
    pop.style.removeProperty('--pop-dy');
    const stage = pop.closest<HTMLElement>('.stage');
    if (!stage || stage.offsetWidth === 0) return;
    const sr = stage.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    const k = sr.width / stage.offsetWidth;
    const m = 8 * k;
    let dx = 0;
    let dy = 0;
    if (pr.left < sr.left + m) dx = sr.left + m - pr.left;
    else if (pr.right > sr.right - m) dx = sr.right - m - pr.right;
    if (pr.top < sr.top + m) dy = sr.top + m - pr.top;
    else if (pr.bottom > sr.bottom - m) dy = sr.bottom - m - pr.bottom;
    if (dx !== 0) pop.style.setProperty('--pop-dx', `${dx / k}px`);
    if (dy !== 0) pop.style.setProperty('--pop-dy', `${dy / k}px`);
  }, [open, placement, align, width]);

  return (
    <span
      ref={anchorRef}
      className={cx('st-pop-anchor', className)}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (open && next instanceof Node && !e.currentTarget.contains(next)) closeRef.current();
      }}
    >
      {trigger({
        ref: triggerRef,
        'aria-expanded': open,
        'aria-controls': open ? id : undefined,
        'aria-haspopup': 'dialog',
        onClick: () => setOpen(!open),
      })}
      {open ? (
        <div
          ref={popRef}
          id={id}
          role="dialog"
          aria-label={title}
          className={cx('st-pop', `st-pop--${placement}`, align && `st-pop--a-${align}`, variant === 'paper' && 'st-pop--paper')}
          style={width ? ({ '--pop-w': `${width}px` } as CSSProperties) : undefined}
          data-testid={testId}
        >
          <h2 className="st-h2 st-pop__title">{title}</h2>
          <div className="st-pop__body">{children}</div>
        </div>
      ) : null}
    </span>
  );
}

/* ───────── StageFigure ───────── */

export interface StageFigureProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className' | 'style'> {
  defId: string;
  /** Bề rộng (px thiết kế) → `--figure-w`. Mặc định 120. */
  w?: number;
  /** Phe quyết định rim: ally (xanh ngọc), enemy (hồng), neutral (đồng). */
  side?: 'ally' | 'enemy' | 'neutral';
  /** `card` thẻ viền rim; `frame` khung truyện tranh trên giấy; `bare` đứng thẳng trong cảnh. */
  frame?: 'card' | 'frame' | 'bare';
  /** Cấp: hiện "C9" (phải trên), aria "Cấp 9". */
  level?: number;
  role?: UnitRole;
  /** Tên: dải đáy (16/900). */
  name?: string;
  /** Ô cao 2:3 cố định: ảnh cận mặt/SVG đặt vuông sát đáy trên nền giấy (xem quy tắc cắt trong stage-kit.css). */
  tall?: boolean;
  boss?: boolean;
  dimmed?: boolean;
  /** Thẻ trạng thái dưới huy hiệu cấp. */
  tags?: ReactNode;
  /** Tên truy cập của chân dung; bỏ trống = chỉ trang trí (aria-hidden). */
  label?: string;
  /** Trạng thái chọn: vòng đồng 4 + vòng mực 3, nhấc lên 8, dấu tích đồng ở góc. Ngữ nghĩa chọn do cảnh gắn lên phần tử bọc. */
  selected?: boolean;
  className?: string;
  testId?: string;
  /** Nội dung phủ thêm (đặt sau các ô cố định). */
  children?: ReactNode;
}

/** Khung nhân vật đứng DUY NHẤT: <Portrait> + rim phe + bóng đổ đất + ô huy hiệu cố định. */
export function StageFigure({
  defId, w = 120, side = 'neutral', frame = 'card', level, role, name, tall = false, boss, dimmed, tags, label, selected = false, className, testId, children, ...rest
}: StageFigureProps): ReactElement {
  return (
    <div
      {...rest}
      className={cx('st-figure', selected && 'st-figure--selected', side !== 'neutral' && `st-figure--${side}`, frame !== 'card' && `st-figure--${frame}`, tall && 'st-figure--tall', className)}
      style={{ '--figure-w': `${w}px` } as CSSProperties}
      data-testid={testId}
      data-selected={selected ? 'true' : undefined}
    >
      <Portrait defId={defId} size="lg" side={side === 'neutral' ? undefined : side} boss={boss} dimmed={dimmed} label={label} />
      {selected ? <span className="st-figure__check" aria-hidden="true"><Icon name="check" size={18} /></span> : null}
      {role ? <StageRoleBadge role={role} className="st-figure__role" /> : null}
      {level !== undefined ? (
        <span className="st-figure__level" role="img" aria-label={t('common.level', { level })}>{t('common.levelShort', { level })}</span>
      ) : null}
      {tags ? <span className="st-figure__tags">{tags}</span> : null}
      {name ? <span className="st-figure__name">{name}</span> : null}
      {children}
    </div>
  );
}
