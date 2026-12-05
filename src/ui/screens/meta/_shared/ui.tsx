/**
 * Component CỤC BỘ của các màn meta — chỉ những thứ `src/ui/components` chưa có:
 * khung màn (tiêu đề h1 + nút quay lại), dòng thông báo, danh sách thưởng, lưới 2×3 chỉ-xem.
 * Ứng viên gộp về nền tảng sau. Nút/bảng/hộp thoại… dùng của nền tảng (qua `./platform`).
 */
import { useId } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { Side, Slot } from '../../../../contracts/battle';
import type { Reward } from '../../../../contracts/content';
import { displayRows, rowOf } from './grid';
import { formatNumber, rewardParts } from './format';
import { Icon, LinkButton, PlatformIconTag, Portrait, t, useContentIndex } from './platform';
import type { IconName, Route } from './platform';
import { resourceName, rowName, slotPositionText, unitName } from './text';
import './meta.css';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export type Tone = 'default' | 'signal' | 'amber' | 'danger' | 'ok';

// ── Khung màn ───────────────────────────────────────────────────────────────────────
export interface ScreenFrameProps {
  /** Tên màn: sinh `data-testid="screen-<name>"` và lớp `mt-screen--<name>`. */
  name: string;
  title: string;
  subtitle?: ReactNode;
  back?: { to: Route; label: string };
  /** Vùng bên phải tiêu đề (nút phụ, huy hiệu…). */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ScreenFrame({
  name,
  title,
  subtitle,
  back,
  actions,
  className,
  children,
}: ScreenFrameProps): ReactElement {
  const headingId = useId();
  return (
    <section
      className={cx('mt-screen', `mt-screen--${name}`, className)}
      data-testid={`screen-${name}`}
      aria-labelledby={headingId}
    >
      <header className="mt-screen__head">
        {back ? (
          <LinkButton to={back.to} variant="ghost" size="sm" icon="back" className="mt-screen__back">
            {back.label}
          </LinkButton>
        ) : null}
        <div className="mt-screen__titles">
          <h1 id={headingId} className="mt-screen__title">
            {title}
          </h1>
          {subtitle ? <p className="mt-screen__subtitle">{subtitle}</p> : null}
        </div>
        {actions ? <div className="mt-screen__actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

// ── Huy hiệu có biểu tượng / dòng thông báo ─────────────────────────────────────────
/** `IconTag` của nền tảng — trạng thái luôn có CẢ biểu tượng lẫn chữ. */
export function IconTag(props: {
  icon: IconName;
  tone?: Tone;
  className?: string;
  testId?: string;
  children: ReactNode;
}): ReactElement {
  return (
    <PlatformIconTag icon={props.icon} tone={props.tone ?? 'default'} className={props.className} testId={props.testId}>
      {props.children}
    </PlatformIconTag>
  );
}

/**
 * Dòng thông báo/nhắc trong màn (không phải lỗi có nút thử lại — cái đó dùng `InlineError`).
 * `role="alert"` đọc ngay, `status` đọc khi rảnh, `note` không tự đọc.
 */
export function Notice(props: {
  tone?: Tone;
  icon?: IconName;
  role?: 'alert' | 'status' | 'note';
  className?: string;
  testId?: string;
  children: ReactNode;
}): ReactElement {
  const tone = props.tone ?? 'default';
  // Kiểu dáng lấy từ `Notice` của nền tảng (đặc tả 3.5: nền nhạt, vạch trái 3px, chữ `--text`);
  // giữ markup riêng để đặt đúng `role` theo từng chỗ dùng.
  const platformTone = tone === 'default' || tone === 'signal' ? 'info' : tone;
  const icon: IconName =
    props.icon ?? (tone === 'danger' || tone === 'amber' ? 'warning' : tone === 'ok' ? 'check' : 'info');
  return (
    <div
      className={cx('notice', `notice--${platformTone}`, 'mt-notice', `mt-notice--${tone}`, props.className)}
      role={props.role ?? 'note'}
      data-testid={props.testId}
    >
      <Icon name={icon} size={18} className="notice__icon" />
      <div className="notice__main">
        <div className="notice__body mt-notice__body">{props.children}</div>
      </div>
    </div>
  );
}

// ── Thưởng ──────────────────────────────────────────────────────────────────────────
/** Danh sách các dòng của một `Reward` (Vật Liệu, Thẻ Điều Phối, nhân vật mở kèm). */
export function RewardList(props: {
  reward: Reward | null | undefined;
  /** Chữ khi thưởng rỗng (mặc định `meta.reward.none`). */
  emptyText?: string;
  className?: string;
  testId?: string;
}): ReactElement {
  const content = useContentIndex();
  const parts = rewardParts(props.reward);
  if (parts.length === 0) {
    return (
      <span className={cx('dim', props.className)} data-testid={props.testId}>
        {props.emptyText ?? t('meta.reward.none')}
      </span>
    );
  }
  return (
    <ul className={cx('mt-rewards', props.className)} data-testid={props.testId}>
      {parts.map((part) =>
        part.kind === 'hero' ? (
          <li key={`hero-${part.heroId}`} className="mt-rewards__item mt-rewards__item--hero">
            <Icon name="user" size={16} />
            <span>{t('meta.reward.hero', { name: unitName(content, part.heroId) })}</span>
          </li>
        ) : (
          <li key={part.kind} className={`mt-rewards__item mt-rewards__item--${part.kind}`}>
            <Icon name={part.kind} size={16} />
            <span className="num">{formatNumber(part.amount)}</span>
            <span className="mt-rewards__name">{resourceName(part.kind)}</span>
          </li>
        ),
      )}
    </ul>
  );
}

// ── Lưới thu nhỏ (chỉ xem) ──────────────────────────────────────────────────────────
export interface MiniGridUnit {
  slot: Slot;
  /** hero id hoặc enemy id. */
  defId: string;
  level?: number;
  boss?: boolean;
}

export interface MiniGridProps {
  /** Phe quyết định chiều vẽ: địch vẽ tuyến sau ở trên, ta vẽ tuyến trước ở trên. */
  side: Side;
  units: readonly MiniGridUnit[];
  /** Nhãn cho trình đọc màn hình, vd. "Đợt 1". */
  label: string;
  size?: 'sm' | 'md';
  /** Ô cần làm nổi (viền hổ phách + sọc chéo). */
  highlight?: readonly Slot[];
  /** Hiện nhãn "Tuyến trước / Tuyến sau" bên trái mỗi hàng. */
  rowLabels?: boolean;
  className?: string;
  testId?: string;
}

/**
 * Lưới 2×3 KHÔNG tương tác: đợt địch, đội bot, thiết bị. Tên + cấp + vị trí từng đơn vị nằm
 * trong chữ ẩn cho trình đọc màn hình. (Lưới tương tác dùng `SlotGrid` của nền tảng.)
 */
export function MiniGrid({
  side,
  units,
  label,
  size = 'sm',
  highlight,
  rowLabels = false,
  className,
  testId,
}: MiniGridProps): ReactElement {
  const content = useContentIndex();
  const bySlot = new Map<Slot, MiniGridUnit>();
  for (const unit of units) bySlot.set(unit.slot, unit);
  return (
    <div
      className={cx('mt-grid', `mt-grid--${side}`, `mt-grid--${size}`, className)}
      role="group"
      aria-label={label}
      data-testid={testId}
    >
      {displayRows(side).map((row) => {
        const rowKind = rowOf(row[0]!);
        return (
          <div className={cx('mt-grid__row', `mt-grid__row--${rowKind}`)} key={rowKind}>
            {rowLabels ? (
              <span className="mt-grid__rowlabel" aria-hidden="true">
                {rowName(rowKind)}
              </span>
            ) : null}
            <div className="mt-grid__cells">
              {row.map((slot) => {
                const unit = bySlot.get(slot);
                const hot = highlight?.includes(slot) ?? false;
                return (
                  <div
                    key={slot}
                    className={cx('mt-grid__cell', unit && 'is-filled', hot && 'is-hot', unit?.boss && 'is-boss')}
                  >
                    {unit ? (
                      <>
                        <Portrait defId={unit.defId} size={size} side={side} boss={unit.boss} />
                        {unit.level !== undefined ? (
                          <span className="mt-grid__lv num" aria-hidden="true">
                            {t('common.levelShort', { level: unit.level })}
                          </span>
                        ) : null}
                        <span className="visually-hidden">
                          {unit.level !== undefined
                            ? t('meta.grid.unitWithLevel', {
                                name: unitName(content, unit.defId),
                                level: unit.level,
                                position: slotPositionText(slot),
                              })
                            : t('meta.grid.unit', {
                                name: unitName(content, unit.defId),
                                position: slotPositionText(slot),
                              })}
                        </span>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
