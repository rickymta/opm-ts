import { memo, type ReactElement } from 'react';
import type { PreviewEntry } from '../../../contracts/battle';
import { t } from '../../../i18n';
import type { SceneUnit } from '../../../state/types';
import { Icon } from '../../art/Icon';
import { Portrait } from '../../art/Portrait';
import { HpBar, StatusChip } from '../../components';
import { StageFigure } from '../../stage';
import type { UnitReaction } from './reactions';
import './UnitCard.css';

export interface UnitCardProps {
  unit: SceneUnit;
  desktop: boolean;
  active: boolean;
  reaction: UnitReaction | null;
  delta: PreviewEntry | undefined;
  /** Đang được nhấn mạnh (hover/focus dòng ý định của boss). */
  emphasis: boolean;
  /** Là thiết bị dẫn của một ý định boss. */
  tether: boolean;
  /** Huấn luyện viên đang chỉ vào ô này. */
  coach?: boolean;
  /** `stage`: nhân vật đứng trên bệ (cảnh sân khấu) thay cho thẻ trong ô lưới. */
  variant?: 'stage';
}

function Delta({ entry }: { entry: PreviewEntry }): ReactElement | null {
  const chips: ReactElement[] = [];
  if (entry.hpLost > 0 || (entry.damage > 0 && entry.shieldAbsorbed > 0)) {
    chips.push(
      <span key="d" className="bt-delta bt-delta--dmg num">
        {t('battle.delta.damage', { n: entry.hpLost })}
      </span>,
    );
  }
  if (entry.heal > 0) {
    chips.push(
      <span key="h" className="bt-delta bt-delta--heal num">
        {t('battle.delta.heal', { n: entry.heal })}
      </span>,
    );
  }
  if (entry.shield > 0) {
    chips.push(
      <span key="s" className="bt-delta bt-delta--shield num">
        <Icon name="shield" size={12} />
        {t('battle.delta.heal', { n: entry.shield })}
      </span>,
    );
  }
  if (entry.lethal) {
    chips.push(
      <span key="k" className="bt-delta bt-delta--ko">
        <Icon name="skull" size={12} />
      </span>,
    );
  }
  if (chips.length === 0) return null;
  return (
    <span className="bt-unit__delta" aria-hidden="true">
      {chips}
    </span>
  );
}

/**
 * Nhân vật đứng trên bệ: `StageFigure` (rim phe, huy hiệu vai trò/cấp, thẻ trạng thái, dải tên) + thanh máu phía trên.
 * Con số máu (≥ 16px không đủ chỗ trên thẻ nhỏ) chỉ hiện ở đơn vị đang tới lượt / đang rê / focus; thanh máu luôn hiện.
 */
function StageUnit({ unit, active, reaction, delta, emphasis, tether, coach }: UnitCardProps): ReactElement {
  const name = t(unit.nameKey);
  const statuses = unit.alive ? unit.statuses : [];
  const MAX = 2;
  const shown = statuses.length > MAX ? statuses.slice(0, MAX - 1) : statuses;
  const hidden = statuses.length - shown.length;
  const tags =
    statuses.length > 0 ? (
      <>
        {shown.map((s) => (
          <StatusChip key={s.id} status={s} compact />
        ))}
        {hidden > 0 ? <span className="bs-unit__more num" title={statuses.slice(shown.length).map((s) => t(`status.${s.id}.name`)).join(', ')}>+{hidden}</span> : null}
      </>
    ) : undefined;
  return (
    <span
      className="bs-unit"
      data-testid={`unit-${unit.uid}`}
      data-uid={unit.uid}
      data-def-id={unit.defId}
      data-alive={unit.alive ? 'true' : 'false'}
      data-side={unit.side}
      data-react={reaction ?? undefined}
      data-active={active ? '' : undefined}
      data-boss={unit.isBoss ? '' : undefined}
      data-emph={emphasis ? '' : undefined}
      data-desktop=""
      data-coach-target={coach ? '' : undefined}
    >
      <span className="bs-unit__plate">
        <HpBar hp={unit.hp} maxHp={unit.maxHp} shield={unit.shield} size="sm" label={name} showText />
      </span>
      <StageFigure
        defId={unit.defId}
        w={100}
        side={unit.side}
        level={unit.level}
        role={unit.role}
        name={name}
        boss={unit.isBoss}
        dimmed={!unit.alive}
        tags={tags}
        className="bs-unit__fig"
      >
        <span className="bs-unit__marks" aria-hidden="true">
          {unit.isBoss ? <Icon name="star" size={14} className="bs-mark bs-mark--boss" title={t('battle.boss')} /> : null}
          {unit.summoned ? <Icon name="plus" size={14} className="bs-mark bs-mark--summoned" title={t('battle.summoned')} /> : null}
          {tether ? <Icon name="signal" size={14} className="bs-mark bs-mark--tether" title={t('battle.tether')} /> : null}
          {unit.alive && unit.covered ? <Icon name="cover" size={14} className="bs-mark bs-mark--cover" title={t('battle.covered')} /> : null}
        </span>
        {!unit.alive ? (
          <span className="bs-unit__ko" aria-hidden="true">
            <Icon name="skull" size={44} />
          </span>
        ) : null}
        {delta ? <Delta entry={delta} /> : null}
      </StageFigure>
      {active ? (
        <span className="bs-unit__turn" aria-hidden="true">
          <i className="bs-unit__arrow" />
        </span>
      ) : null}
    </span>
  );
}

function UnitCardImpl(props: UnitCardProps): ReactElement {
  if (props.variant === 'stage') return <StageUnit {...props} />;
  return <LegacyUnitCard {...props} />;
}

function LegacyUnitCard({ unit, desktop, active, reaction, delta, emphasis, tether, coach }: UnitCardProps): ReactElement {
  const name = t(unit.nameKey);
  const side = unit.side;
  const maxVisible = desktop ? 4 : 3;
  const statuses = unit.alive ? unit.statuses : [];
  const shown = statuses.length > maxVisible ? statuses.slice(0, maxVisible - 1) : statuses;
  const hidden = statuses.length - shown.length;

  return (
    <span
      className="bt-unit"
      data-testid={`unit-${unit.uid}`}
      data-uid={unit.uid}
      data-def-id={unit.defId}
      data-alive={unit.alive ? 'true' : 'false'}
      data-side={side}
      data-react={reaction ?? undefined}
      data-active={active ? '' : undefined}
      data-boss={unit.isBoss ? '' : undefined}
      data-emph={emphasis ? '' : undefined}
      data-desktop={desktop ? '' : undefined}
      data-coach-target={coach ? '' : undefined}
    >
      <span className="bt-unit__top">
        <span className="bt-unit__portrait">
          <Portrait defId={unit.defId} size={desktop ? 'md' : 'sm'} side={side} boss={unit.isBoss} dimmed={!unit.alive} />
          <span className="bt-unit__marks" aria-hidden="true">
            {unit.isBoss ? <Icon name="star" size={12} className="bt-mark bt-mark--boss" title={t('battle.boss')} /> : null}
            {unit.summoned ? <Icon name="plus" size={12} className="bt-mark bt-mark--summoned" title={t('battle.summoned')} /> : null}
            {tether ? <Icon name="signal" size={12} className="bt-mark bt-mark--tether" title={t('battle.tether')} /> : null}
            {unit.alive && unit.covered ? <Icon name="cover" size={12} className="bt-mark bt-mark--cover" title={t('battle.covered')} /> : null}
          </span>
          {!unit.alive ? (
            <span className="bt-unit__ko" aria-hidden="true">
              <Icon name="skull" size={desktop ? 22 : 18} />
            </span>
          ) : null}
          {!desktop ? <span className="bt-unit__lv num" aria-hidden="true">{t('battle.levelBadge', { level: unit.level })}</span> : null}
          {delta ? <Delta entry={delta} /> : null}
          {active ? (
            <span className="bt-unit__turn" aria-hidden="true">
              <span className="bt-unit__turn-full">{t('battle.active')}</span>
              <span className="bt-unit__turn-short">{t('battle.activeShort')}</span>
            </span>
          ) : null}
        </span>
        <span className="bt-unit__id">
          <span className="bt-unit__name">{name}</span>
          {desktop ? (
            <span className="bt-unit__meta">
              <span className="num">{t('battle.level', { level: unit.level })}</span>
              <Icon name={unit.role} size={12} title={t(`role.${unit.role}`)} />
            </span>
          ) : null}
        </span>
      </span>
      <HpBar hp={unit.hp} maxHp={unit.maxHp} shield={unit.shield} size={desktop ? 'md' : 'sm'} label={name} showText />
      <span className="bt-unit__statuses">
        {shown.map((s) => (
          <StatusChip key={s.id} status={s} compact={!desktop || statuses.length > 2} />
        ))}
        {hidden > 0 ? <span className="bt-unit__more num" title={statuses.slice(shown.length).map((s) => t(`status.${s.id}.name`)).join(', ')}>+{hidden}</span> : null}
      </span>
    </span>
  );
}

export const UnitCard = memo(UnitCardImpl);
