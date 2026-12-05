import { useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import type { Side, Slot } from '../../contracts/battle';
import { t } from '../../i18n';
import { Icon } from '../art/Icon';
import './SlotGrid.css';

export interface SlotCellState {
  /** aria-label đầy đủ của ô (ai đứng đó, hàng/cột, trạng thái). */
  label: string;
  disabled?: boolean;
  selected?: boolean;
  active?: boolean;
  targetable?: boolean;
  inArea?: boolean;
  danger?: boolean;
  covered?: boolean;
  blocked?: boolean;
  empty?: boolean;
  /** Lý do khoá, hiện trong ô (12px) khi `blocked`. */
  blockedReason?: string;
  /** Ô ngoài tầm khi đang nhắm: mờ 60 %. */
  dimmed?: boolean;
}

export interface SlotGridProps {
  side: Side;
  orientation?: 'auto' | 'vertical' | 'horizontal';
  label: string;
  showRowLabels?: boolean;
  renderCell: (slot: Slot) => ReactNode;
  cellProps?: (slot: Slot) => SlotCellState;
  onActivate?: (slot: Slot) => void;
  onHover?: (slot: Slot | null) => void;
  className?: string;
  testId?: string;
  /**
   * Điều hướng mũi tên theo thứ tự logic (thay cho đoán theo vị trí trên màn hình): trả về `data-cell`
   * đích (vd. `enemy-2`) hoặc null nếu không đi tiếp. Bố cục xiên/phối cảnh của cảnh sân khấu dùng.
   */
  arrowTarget?: (slot: Slot, dir: ArrowDir) => string | null;
}

export type ArrowDir = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

const SLOTS: readonly Slot[] = [0, 1, 2, 3, 4, 5];

export function slotRow(slot: Slot): 'front' | 'back' {
  return slot < 3 ? 'front' : 'back';
}
export function slotCol(slot: Slot): 0 | 1 | 2 {
  return (slot % 3) as 0 | 1 | 2;
}

/** Vùng cho phép phím mũi tên đi xuyên giữa nhiều SlotGrid. */
export function GridGroup({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return (
    <div data-grid-group="" className={className}>
      {children}
    </div>
  );
}

type Dir = ArrowDir;

function moveFocus(from: HTMLElement, scope: ParentNode, dir: Dir): void {
  const cells = Array.from(scope.querySelectorAll<HTMLElement>('[data-slot-cell]')).filter((c) => c !== from);
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const c of cells) {
    const r = c.getBoundingClientRect();
    const dx = r.left + r.width / 2 - ax;
    const dy = r.top + r.height / 2 - ay;
    let main: number;
    let cross: number;
    if (dir === 'ArrowRight') { main = dx; cross = Math.abs(dy); }
    else if (dir === 'ArrowLeft') { main = -dx; cross = Math.abs(dy); }
    else if (dir === 'ArrowDown') { main = dy; cross = Math.abs(dx); }
    else { main = -dy; cross = Math.abs(dx); }
    if (main < 4) continue;
    const score = main + cross * 2.5;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  best?.focus();
}

export function SlotGrid({
  side, orientation = 'auto', label, showRowLabels = false, renderCell, cellProps, onActivate, onHover, className, testId, arrowTarget,
}: SlotGridProps): ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  const [focusSlot, setFocusSlot] = useState<Slot>(0);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>, slot: Slot): void => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const scope = e.currentTarget.closest('[data-grid-group]') ?? rootRef.current;
    if (!scope) return;
    if (arrowTarget) {
      const id = arrowTarget(slot, e.key);
      if (id) scope.querySelector<HTMLElement>(`[data-cell="${id}"]`)?.focus();
      return;
    }
    moveFocus(e.currentTarget, scope, e.key);
  };

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      className={`sg${className ? ` ${className}` : ''}`}
      data-side={side}
      data-orientation={orientation}
      data-testid={testId}
    >
      {showRowLabels ? (
        <>
          <span className="sg__cap" data-cap="front">{t('common.frontRow')}</span>
          <span className="sg__cap" data-cap="back">{t('common.backRow')}</span>
        </>
      ) : null}
      {SLOTS.map((slot) => {
        const st: SlotCellState = cellProps ? cellProps(slot) : { label: `${slot}` };
        const content = renderCell(slot);
        const hasContent = content !== null && content !== undefined && content !== false && content !== '';
        return (
          <button
            key={slot}
            type="button"
            className="sg__cell"
            data-slot={slot}
            data-row={slotRow(slot)}
            data-col={slotCol(slot)}
            data-testid={`cell-${side}-${slot}`}
            data-cell={`${side}-${slot}`}
            data-slot-cell=""
            data-selected={st.selected ? '' : undefined}
            data-active={st.active ? '' : undefined}
            data-targetable={st.targetable ? '' : undefined}
            data-in-area={st.inArea ? '' : undefined}
            data-danger={st.danger ? '' : undefined}
            data-covered={st.covered ? '' : undefined}
            data-blocked={st.blocked ? '' : undefined}
            data-empty={st.empty ? '' : undefined}
            data-dimmed={st.dimmed ? '' : undefined}
            aria-label={st.label}
            aria-pressed={onActivate ? !!st.selected : undefined}
            aria-disabled={st.disabled ? true : undefined}
            tabIndex={slot === focusSlot ? 0 : -1}
            onClick={() => { if (!st.disabled) onActivate?.(slot); }}
            onKeyDown={(e) => onKeyDown(e, slot)}
            onFocus={() => { setFocusSlot(slot); onHover?.(slot); }}
            onBlur={() => onHover?.(null)}
            onPointerEnter={(e) => { if (e.pointerType !== 'touch') onHover?.(slot); }}
            onPointerLeave={(e) => { if (e.pointerType !== 'touch') onHover?.(null); }}
          >
            <span className="sg__content">
              {content}
              {st.empty && !hasContent ? (
                <>
                  <Icon name="plus" size={16} className="sg__plus" aria-hidden="true" />
                  <span className="sg__emptytxt">{t('common.empty')}</span>
                </>
              ) : null}
              {st.blocked && st.blockedReason ? <span className="sg__reason">{st.blockedReason}</span> : null}
            </span>
            <span className="sg__marks" aria-hidden="true">
              {st.selected ? <Icon name="check" size={16} className="sg__mark sg__mark--selected" /> : null}
              {st.danger ? <Icon name="warning" size={16} className="sg__mark sg__mark--danger" /> : null}
              {st.blocked ? <Icon name="lock" size={16} className="sg__mark sg__mark--blocked" /> : null}
              {st.covered ? <Icon name="cover" size={14} className="sg__mark sg__mark--covered" /> : null}
              {st.targetable ? <Icon name="target" size={14} className="sg__mark sg__mark--target" /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
