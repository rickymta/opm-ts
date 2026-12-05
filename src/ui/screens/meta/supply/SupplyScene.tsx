/**
 * Cảnh Trạm Tiếp Tế trên "cửa sổ game" (sân khấu 1600 × 900–1000): kho hàng bến cảng bên trái (thùng hàng đầy dần
 * theo giờ), bảng kho Đồng Vàng bên phải và ghi chú giấy cho rương hằng ngày. Logic dùng chung với màn đáp ứng qua
 * `useSupplyController`; ở đây chỉ VẼ. Chỉ `position: absolute`, đơn vị px thiết kế.
 */
import { useEffect, useId, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { formatNumber } from '../_shared/format';
import { Icon, audio, t } from '../_shared/platform';
import type { IconName } from '../_shared/platform';
import { resourceName } from '../_shared/text';
import { cx } from '../_shared/ui';
import { SceneFrame, StageCta } from '../../../stage';
import { fillLevel } from './logic';
import { SupplyChestArt, SupplyDepotArt } from './SupplyArt';
import { useSupplyController } from './useSupplyController';
import type { SupplyOutcome } from './useSupplyController';
import './SupplyScene.css';

type ChipTone = 'ok' | 'warn' | 'lock' | 'info' | 'brass';

function Chip(props: { icon?: IconName; tone?: ChipTone; testId?: string; label?: string; children: ReactNode }): ReactElement {
  return (
    <span className={cx('st-chip', props.tone && `st-chip--${props.tone}`)} data-testid={props.testId} aria-label={props.label}>
      {props.icon ? <Icon name={props.icon} size={18} /> : null}
      {props.children}
    </span>
  );
}

function StatusLine(props: { testId: string; outcome: SupplyOutcome | null; empty?: ReactNode }): ReactElement {
  const { outcome } = props;
  return (
    <p className="sp-status" role="status" data-testid={props.testId}>
      {outcome ? (
        <Chip icon={outcome.kind === 'ok' ? 'check' : 'warning'} tone={outcome.kind === 'ok' ? 'ok' : 'warn'}>{outcome.text}</Chip>
      ) : (
        props.empty ?? null
      )}
    </p>
  );
}

/** Bật cờ `true` trong `ms` mỗi khi `key` đổi (key > 0); tắt hẳn khi giảm chuyển động. */
function useFlash(key: number, ms: number, off: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!key || off) {
      setOn(false);
      return undefined;
    }
    setOn(true);
    const id = window.setTimeout(() => setOn(false), ms);
    return () => window.clearTimeout(id);
  }, [key, ms, off]);
  return on;
}

export function SupplyScene(): ReactElement {
  const c = useSupplyController();
  const { daily } = c;
  const storageId = useId();
  const dailyId = useId();

  const collectSeq = c.collectOutcome?.kind === 'ok' ? c.collectOutcome.seq : 0;
  const collectAmount = c.collectOutcome?.kind === 'ok' ? (c.collectOutcome.amount ?? 0) : 0;
  const animating = useFlash(collectSeq, 600, c.motionReduced);
  const floating = useFlash(collectSeq, 900, c.motionReduced);
  const dailySeq = daily.outcome?.kind === 'ok' ? daily.outcome.seq : 0;
  const burst = useFlash(dailySeq, 900, c.motionReduced);

  const percent = Math.round(c.fill * 100);
  const amountText = t('supply.storage.amount', { amount: formatNumber(c.stored), cap: formatNumber(c.cap) });
  const collectLabel = c.collecting
    ? t('supply.collectBusy')
    : c.stored >= 1
      ? t('supply.collect', { amount: formatNumber(c.stored) })
      : t('supply.collectNone');

  return (
    <SceneFrame name="supply" title={t('supply.title')} subtitle={t('supply.subtitle')} backdrop="sea" tone="day">
      {/* A. Kho hàng */}
      <div
        className="sp-depot"
        data-testid="supply-depot"
        data-fill-level={c.fillLevel}
        data-full={c.isFull}
        data-locked={!c.unlocked || undefined}
        data-anim={animating ? 'collect' : undefined}
        role="img"
        aria-label={t('supply.depot.label', { percent })}
      >
        <SupplyDepotArt
          level={c.unlocked ? c.fillLevel : 0}
          ghostLevel={animating ? fillLevel(collectAmount, c.cap) : 0}
          ghostKey={collectSeq}
          full={c.isFull}
          locked={!c.unlocked}
        />
        {floating ? (
          <span className="sp-float" data-testid="supply-collect-float" aria-hidden="true" key={collectSeq}>
            +{formatNumber(collectAmount)}
          </span>
        ) : null}
      </div>

      {!c.unlocked ? (
        /* D. Cửa sổ khoá */
        <div className="st-window sp-locked" data-testid="supply-locked">
          <h2 className="st-plate st-window__title">{t('supply.locked.title')}</h2>
          <div className="sp-locked__body">
            <p className="sp-locked__reason" data-testid="supply-locked-reason">
              <Icon name="lock" size={26} />
              <span>{c.lockText}</span>
            </p>
            <p className="sp-locked__preview">{t('supply.locked.preview')}</p>
            {c.lockTarget ? (
              <StageCta to={c.lockTarget} icon="campaign" className="btn--primary sp-locked__cta" testId="supply-locked-go">
                {c.lockGoLabel}
              </StageCta>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {/* B. Bảng kho */}
          <section className="sp-storage st-frame st-frame--dark" data-testid="supply-storage" aria-labelledby={storageId}>
            <h2 className="st-plate sp-storage__plate" id={storageId}>{t('supply.storage.title')}</h2>
            <p
              className="sp-stored"
              data-testid="supply-stored"
              data-amount={c.stored}
              data-cap={c.cap}
              aria-label={t('supply.storage.amountLabel', { amount: formatNumber(c.stored), cap: formatNumber(c.cap) })}
            >
              <Icon name="materials" size={44} />
              <span aria-hidden="true">{amountText}</span>
            </p>
            <div
              className={cx('st-meter sp-meter', c.isFull && 'st-meter--coral')}
              style={{ '--value': c.fill } as React.CSSProperties}
              role="meter"
              aria-label={t('supply.storage.title')}
              aria-valuemin={0}
              aria-valuemax={c.cap}
              aria-valuenow={c.stored}
              data-testid="supply-meter"
            />
            <div className="sp-chips">
              {c.isFull ? (
                <Chip icon="warning" tone="warn" testId="supply-full-chip">{t('supply.storage.full')}</Chip>
              ) : c.fullInText ? (
                <Chip icon="hourglass" tone="info" testId="supply-full-at" label={t('supply.storage.fullIn', { time: c.fullInSpoken ?? '' })}>
                  {t('supply.storage.fullIn', { time: c.fullInText })}
                </Chip>
              ) : null}
              {c.firstFill ? <Chip icon="gift" tone="brass" testId="supply-first-fill">{t('supply.firstFill')}</Chip> : null}
            </div>
            <div className="sp-rate" data-testid="supply-rate">
              <p className="sp-rate__main">{t('supply.storage.rate', { rate: formatNumber(c.rate), hours: c.capHours })}</p>
              <p className="sp-rate__hint">{t('supply.storage.rateHint')}</p>
            </div>
            <StatusLine
              testId="supply-collect-status"
              outcome={c.collectOutcome}
              empty={c.stored < 1 ? <span className="sp-status__empty">{t('supply.storage.empty')}</span> : null}
            />
            <StageCta
              icon="materials"
              className="btn--primary sp-collect"
              testId="supply-collect"
              disabled={!c.canCollect}
              busy={c.collecting}
              onClick={() => void c.collect()}
            >
              {collectLabel}
            </StageCta>
          </section>

          {/* C. Rương hằng ngày */}
          <section
            className="sp-daily st-paper st-paper--note"
            data-testid="supply-daily"
            data-state={daily.available ? 'available' : 'claimed'}
            aria-labelledby={dailyId}
          >
            <SupplyChestArt open={!daily.available} burst={burst} />
            <div className="sp-daily__main">
              <h2 className="sp-daily__title" id={dailyId}>{t('supply.daily.title')}</h2>
              <div className="sp-daily__contents" data-testid="supply-daily-contents">
                <span className="sp-daily__label">{t('supply.daily.contents')}</span>
                <Chip icon="materials" tone="brass">{`+${formatNumber(daily.materials)} ${resourceName('materials')}`}</Chip>
                <Chip icon="tokens" tone="info">{`+${formatNumber(daily.tokens)} ${resourceName('tokens')}`}</Chip>
              </div>
              {daily.available ? (
                <button
                  type="button"
                  className="st-btn sp-daily__claim"
                  data-testid="supply-daily-claim"
                  aria-busy={daily.claiming || undefined}
                  aria-disabled={daily.claiming || undefined}
                  onClick={() => {
                    if (daily.claiming) return;
                    audio.play('tap');
                    void daily.claim();
                  }}
                >
                  <Icon name="gift" size={22} />
                  {daily.claiming ? t('supply.daily.claimBusy') : t('supply.daily.claim')}
                </button>
              ) : (
                <div className="sp-daily__done">
                  <Chip icon="check" tone="ok" testId="supply-daily-claimed">{t('supply.daily.claimed')}</Chip>
                  {daily.nextInText ? (
                    <span className="sp-daily__next" data-testid="supply-daily-next" aria-label={t('supply.daily.next', { time: daily.nextInSpoken ?? '' })}>
                      {t('supply.daily.next', { time: daily.nextInText })}
                    </span>
                  ) : null}
                </div>
              )}
              <p className="sp-daily__note">{t('supply.daily.resetNote')}</p>
              <StatusLine testId="supply-daily-status" outcome={daily.outcome} />
            </div>
          </section>
        </>
      )}
    </SceneFrame>
  );
}
