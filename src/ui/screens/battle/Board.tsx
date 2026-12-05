import { useMemo, type ReactElement, type ReactNode, type RefObject } from 'react';
import type { PreviewEntry, Side, Slot } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { BattleScene, PlaybackStep, SceneUnit } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { GridGroup, SlotGrid } from '../../components';
import { reactionFor } from './reactions';
import { UnitCard } from './UnitCard';
import { cellLabel } from './unitText';
import './Board.css';

/** Thứ tự logic của bàn sân khấu: 4 "tệp" từ trái sang phải (ta sau, ta trước, địch trước, địch sau) × 3 làn. */
export function stageArrowTarget(side: Side, slot: Slot, dir: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'): string | null {
  const lane = slot % 3;
  const file = side === 'ally' ? (slot >= 3 ? 0 : 1) : slot < 3 ? 2 : 3;
  const nLane = dir === 'ArrowUp' ? lane - 1 : dir === 'ArrowDown' ? lane + 1 : lane;
  const nFile = dir === 'ArrowLeft' ? file - 1 : dir === 'ArrowRight' ? file + 1 : file;
  if (nLane < 0 || nLane > 2 || nFile < 0 || nFile > 3) return null;
  return nFile === 0 ? `ally-${3 + nLane}` : nFile === 1 ? `ally-${nLane}` : nFile === 2 ? `enemy-${nLane}` : `enemy-${3 + nLane}`;
}

export const cellKey = (side: Side, slot: Slot): string => `${side}-${slot}`;

export interface BoardProps {
  boardRef: RefObject<HTMLDivElement | null>;
  scene: BattleScene;
  step: PlaybackStep | null;
  desktop: boolean;
  /** Ô có thể chọn làm đích (đang chọn kỹ năng). */
  targetable: ReadonlySet<string>;
  /** Vùng ảnh hưởng đang hiển thị (hover/đã chọn). */
  area: ReadonlySet<string>;
  /** Ô thuộc đích đã chọn (pending). */
  selected: ReadonlySet<string>;
  /** Vùng cảnh báo ý định boss. */
  danger: ReadonlySet<string>;
  /** Ô được nhấn mạnh (hover/focus dòng ý định). */
  emphasis: ReadonlySet<string>;
  /** Thiết bị dẫn của ý định boss. */
  tether: ReadonlySet<string>;
  /** Ô huấn luyện viên đang chỉ vào (cellKey). */
  coachCells?: ReadonlySet<string>;
  /** Dự đoán theo uid, hiển thị trên ô. */
  deltas: ReadonlyMap<string, PreviewEntry>;
  /** Đang chờ server / đang phát (aria-busy). */
  busy?: boolean;
  /** `stage`: bàn của cảnh sân khấu — ô đặt tuyệt đối theo toạ độ thiết kế, không tiêu đề/máng giữa. */
  variant?: 'stage';
  onActivate: (side: Side, slot: Slot, unit: SceneUnit | null) => void;
  onHover: (side: Side, slot: Slot | null, unit: SceneUnit | null) => void;
  /** Phần tử vẽ đè (VfxLayer) — luôn là con cuối của bảng. */
  children?: ReactNode;
}

/** Đơn vị sống được ưu tiên hơn xác khi cùng một ô. */
function indexUnits(units: readonly SceneUnit[]): Map<string, SceneUnit> {
  const map = new Map<string, SceneUnit>();
  for (const u of units) {
    const key = cellKey(u.side, u.slot);
    const prev = map.get(key);
    if (!prev || (!prev.alive && u.alive)) map.set(key, u);
  }
  return map;
}

export function Board(props: BoardProps): ReactElement {
  const { boardRef, scene, step, desktop, targetable, area, selected, danger, emphasis, tether, coachCells, deltas, busy, variant, onActivate, onHover, children } = props;
  const stage = variant === 'stage';
  const byCell = useMemo(() => indexUnits(scene.units), [scene.units]);

  const renderSide = (side: Side): ReactElement => {
    const unitAt = (slot: Slot): SceneUnit | null => byCell.get(cellKey(side, slot)) ?? null;
    return (
      <section className="bt-side" data-side={side}>
        {desktop && !stage ? (
          <h2 className="bt-side__title">
            <Icon name={side === 'ally' ? 'user' : 'skull'} size={14} />
            {t(side === 'ally' ? 'battle.side.ally' : 'battle.side.enemy')}
          </h2>
        ) : null}
        <SlotGrid
          side={side}
          label={t(side === 'ally' ? 'battle.grid.ally' : 'battle.grid.enemy')}
          showRowLabels={desktop && !stage}
          orientation={stage ? 'horizontal' : 'auto'}
          className={stage ? 'bs-grid' : 'bt-grid'}
          arrowTarget={stage ? (slot, dir) => stageArrowTarget(side, slot, dir) : undefined}
          renderCell={(slot) => {
            const unit = unitAt(slot);
            const key = cellKey(side, slot);
            // ô trống: SlotGrid tự vẽ biểu tượng "+" và chữ "Trống"
            if (!unit) return null;
            return (
              <UnitCard
                unit={unit}
                desktop={desktop}
                variant={variant}
                active={unit.alive && unit.uid === scene.activeUid}
                reaction={reactionFor(step, unit.uid)}
                delta={deltas.get(unit.uid)}
                emphasis={emphasis.has(key)}
                tether={tether.has(unit.uid)}
                coach={unit.alive && !!coachCells?.has(key)}
              />
            );
          }}
          cellProps={(slot) => {
            const unit = unitAt(slot);
            const key = cellKey(side, slot);
            const isTargetable = targetable.has(key);
            const inArea = area.has(key);
            const isDanger = danger.has(key);
            const isActive = !!unit && unit.alive && unit.uid === scene.activeUid;
            return {
              label: cellLabel(unit, slot, {
                active: isActive,
                targetable: isTargetable,
                inArea,
                danger: isDanger,
                tether: !!unit && tether.has(unit.uid),
              }),
              disabled: !unit && !isTargetable,
              empty: !unit,
              active: isActive,
              targetable: isTargetable,
              inArea,
              dimmed: targetable.size > 0 && !isTargetable && !inArea,
              selected: selected.has(key),
              danger: isDanger,
              covered: !!unit && unit.alive && unit.covered,
            };
          }}
          onActivate={(slot) => onActivate(side, slot, unitAt(slot))}
          onHover={(slot) => onHover(side, slot, slot === null ? null : unitAt(slot))}
        />
      </section>
    );
  };

  const hasTargets = targetable.size > 0;
  return (
    <div ref={boardRef} className="bt-board" data-variant={variant} data-desktop={desktop ? '' : undefined} data-targeting={hasTargets ? '' : undefined} aria-busy={busy ?? false}>
      <GridGroup className={stage ? 'bs-groups' : 'bt-board__groups'}>
        {stage ? (
          <>
            {renderSide('ally')}
            {renderSide('enemy')}
          </>
        ) : desktop ? (
          <>
            {renderSide('ally')}
            <div className="bt-gutter" aria-hidden="true">
              {[0, 1, 2].map((lane) => (
                <div key={lane} className="bt-gutter__lane" style={{ gridRow: lane + 2 }}>
                  <i className="bt-gutter__node" />
                  <i className="bt-gutter__line" />
                  <span className="bt-gutter__label num">{t('battle.lane', { n: lane + 1 })}</span>
                  <i className="bt-gutter__line" />
                  <i className="bt-gutter__node" />
                </div>
              ))}
            </div>
            {renderSide('enemy')}
          </>
        ) : (
          <>
            {renderSide('enemy')}
            <div className="bt-divider" aria-hidden="true">
              <span className="bt-divider__side"><Icon name="skull" size={12} />{t('battle.side.enemy')}</span>
              <i className="bt-divider__line" />
              <span className="bt-divider__mid">{t('battle.frontline')}</span>
              <i className="bt-divider__line" />
              <span className="bt-divider__side"><Icon name="user" size={12} />{t('battle.side.ally')}</span>
            </div>
            {renderSide('ally')}
          </>
        )}
      </GridGroup>
      {children}
    </div>
  );
}
