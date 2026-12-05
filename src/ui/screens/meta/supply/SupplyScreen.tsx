/**
 * Màn Trạm Tiếp Tế (bản đáp ứng, dùng ở viewport không phải sân khấu). Logic ở `useSupplyController`
 * (dùng chung với `SupplyScene`); ở đây chỉ vẽ một cột: khoá → thẻ kho → thẻ rương hằng ngày.
 */
import type { ReactElement, ReactNode } from 'react';
import { formatNumber } from '../_shared/format';
import { Button, Icon, LinkButton, t } from '../_shared/platform';
import { resourceName } from '../_shared/text';
import { IconTag, Notice, ScreenFrame, cx } from '../_shared/ui';
import { useSupplyController } from './useSupplyController';
import type { SupplyOutcome } from './useSupplyController';
import './SupplyScreen.css';

function Status(props: { testId: string; outcome: SupplyOutcome | null; empty?: ReactNode }): ReactElement {
  const { outcome, empty } = props;
  return (
    <p className="sl-status" role="status" data-testid={props.testId}>
      {outcome ? (
        <IconTag icon={outcome.kind === 'ok' ? 'check' : 'warning'} tone={outcome.kind === 'ok' ? 'ok' : 'danger'}>
          {outcome.text}
        </IconTag>
      ) : (
        empty ?? null
      )}
    </p>
  );
}

export function SupplyScreen(): ReactElement {
  const c = useSupplyController();
  const { daily } = c;
  const amountText = t('supply.storage.amount', { amount: formatNumber(c.stored), cap: formatNumber(c.cap) });
  const collectLabel = c.collecting
    ? t('supply.collectBusy')
    : c.stored >= 1
      ? t('supply.collect', { amount: formatNumber(c.stored) })
      : t('supply.collectNone');

  return (
    <ScreenFrame
      name="supply"
      title={t('supply.title')}
      subtitle={t('supply.subtitle')}
      back={{ to: { name: 'hub' }, label: t('common.backToHub') }}
    >
      {!c.unlocked ? (
        <Notice tone="signal" icon="lock" testId="supply-locked" role="note">
          <div className="sl-locked">
            <strong className="sl-locked__title">{t('supply.locked.title')}</strong>
            <p className="sl-locked__reason" data-testid="supply-locked-reason">{c.lockText}</p>
            <p className="sl-locked__preview">{t('supply.locked.preview')}</p>
            {c.lockTarget ? (
              <LinkButton to={c.lockTarget} variant="primary" icon="campaign" data-testid="supply-locked-go">
                {c.lockGoLabel}
              </LinkButton>
            ) : null}
          </div>
        </Notice>
      ) : (
        <>
          <section className="panel panel--default sl-card" data-testid="supply-storage" aria-labelledby="sl-storage-h">
            <header className="panel__head">
              <h2 className="panel__title" id="sl-storage-h">{t('supply.storage.title')}</h2>
            </header>
            <div className="panel__body sl-card__body">
              <p
                className="sl-stored num"
                data-testid="supply-stored"
                data-amount={c.stored}
                data-cap={c.cap}
                aria-label={t('supply.storage.amountLabel', { amount: formatNumber(c.stored), cap: formatNumber(c.cap) })}
              >
                <Icon name="materials" size={28} />
                <span aria-hidden="true">{amountText}</span>
              </p>
              <div className="sl-meter">
                <div className="meter__track meter__track--ok" role="meter" aria-label={t('supply.storage.title')} aria-valuemin={0} aria-valuemax={c.cap} aria-valuenow={c.stored} data-testid="supply-meter">
                  <div className="meter__fill" style={{ width: `${Math.round(c.fill * 100)}%` }} />
                </div>
              </div>
              <div className="sl-chips">
                {c.isFull ? (
                  <IconTag icon="warning" tone="amber" testId="supply-full-chip">{t('supply.storage.full')}</IconTag>
                ) : c.fullInText ? (
                  <span data-testid="supply-full-at" aria-label={t('supply.storage.fullIn', { time: c.fullInSpoken ?? '' })}>
                    <IconTag icon="hourglass" tone="signal">{t('supply.storage.fullIn', { time: c.fullInText })}</IconTag>
                  </span>
                ) : null}
                {c.firstFill ? <IconTag icon="gift" tone="amber" testId="supply-first-fill">{t('supply.firstFill')}</IconTag> : null}
              </div>
              <p className="sl-rate" data-testid="supply-rate">
                {t('supply.storage.rate', { rate: formatNumber(c.rate), hours: c.capHours })}
                <span className="sl-rate__hint">{t('supply.storage.rateHint')}</span>
              </p>
              <Button
                variant="primary"
                size="lg"
                block
                icon="materials"
                data-testid="supply-collect"
                aria-disabled={!c.canCollect && !c.collecting ? true : undefined}
                busy={c.collecting}
                onClick={() => {
                  if (c.canCollect) void c.collect();
                }}
              >
                {collectLabel}
              </Button>
              <Status
                testId="supply-collect-status"
                outcome={c.collectOutcome}
                empty={c.stored < 1 ? <span className="dim">{t('supply.storage.empty')}</span> : null}
              />
            </div>
          </section>

          <section
            className="panel panel--default sl-card"
            data-testid="supply-daily"
            data-state={daily.available ? 'available' : 'claimed'}
            aria-labelledby="sl-daily-h"
          >
            <header className="panel__head">
              <h2 className="panel__title" id="sl-daily-h">{t('supply.daily.title')}</h2>
            </header>
            <div className="panel__body sl-card__body">
              <div className="sl-contents" data-testid="supply-daily-contents">
                <span className="sl-contents__label">{t('supply.daily.contents')}</span>
                <span className="sl-chips">
                  <IconTag icon="materials" tone="amber">{`+${formatNumber(daily.materials)} ${resourceName('materials')}`}</IconTag>
                  <IconTag icon="tokens" tone="signal">{`+${formatNumber(daily.tokens)} ${resourceName('tokens')}`}</IconTag>
                </span>
              </div>
              {daily.available ? (
                <Button
                  variant="secondary"
                  size="md"
                  block
                  icon="gift"
                  data-testid="supply-daily-claim"
                  busy={daily.claiming}
                  onClick={() => void daily.claim()}
                >
                  {daily.claiming ? t('supply.daily.claimBusy') : t('supply.daily.claim')}
                </Button>
              ) : (
                <div className={cx('sl-chips', 'sl-chips--col')}>
                  <IconTag icon="check" tone="ok" testId="supply-daily-claimed">{t('supply.daily.claimed')}</IconTag>
                  {daily.nextInText ? (
                    <span className="sl-next" data-testid="supply-daily-next" aria-label={t('supply.daily.next', { time: daily.nextInSpoken ?? '' })}>
                      {t('supply.daily.next', { time: daily.nextInText })}
                    </span>
                  ) : null}
                </div>
              )}
              <p className="sl-note dim">{t('supply.daily.resetNote')}</p>
              <Status testId="supply-daily-status" outcome={daily.outcome} />
            </div>
          </section>
        </>
      )}
    </ScreenFrame>
  );
}
