/**
 * Tab CỬA HÀNG (`#/guild/shop`, `guild-panel-shop`) — docs/DAC-TA-BANG-HOI.md 2.11, 2.12, 6.4 "Tab Cửa hàng", 6.7.
 * Cảnh: đầu (điểm + đếm ngược hạn mức), lưới 5 thẻ món bên trái, cột chi tiết giấy bên phải kết thúc bằng nút chính "Đổi"
 * (luôn qua hộp xác nhận: lệnh mua không an toàn khi gửi lại). Màn đáp ứng: danh sách + chi tiết một cột.
 * Cả hai dùng MỘT controller (`useShopController`); không có logic ở đây.
 */
import type { ReactElement } from 'react';
import { formatNumber } from '../../_shared/format';
import { rewardParts } from '../../_shared/format';
import type { RewardPart } from '../../_shared/format';
import { Button, ConfirmDialog, Icon, InlineError, Panel, Tag, audio, t } from '../../_shared/platform';
import { resourceName } from '../../_shared/text';
import { StageCta, StageLockPlate } from '../../../../stage';
import { useShopController } from './useShopController';
import type { OfferRow, ShopController } from './useShopController';
import './Shop.css';

function partText(part: RewardPart): string {
  return part.kind === 'hero' ? '' : `${formatNumber(part.amount)} ${resourceName(part.kind)}`;
}

function contentsText(row: OfferRow): string {
  return rewardParts(row.def.reward).map(partText).filter(Boolean).join(' + ');
}

function haveText(c: ShopController): string {
  return t('guild.shop.have', {
    items: `${formatNumber(c.materials)} ${resourceName('materials')} · ${formatNumber(c.tokens)} ${resourceName('tokens')}`,
  });
}

function Confirm({ c }: { c: ShopController }): ReactElement {
  return (
    <ConfirmDialog
      open={c.confirming}
      title={t('guild.shop.confirmTitle')}
      message={c.confirmText}
      confirmLabel={t('guild.shop.buy')}
      busy={c.buying}
      onConfirm={() => void c.buy()}
      onCancel={c.cancelBuy}
      testId="guild-confirm"
      confirmTestId="guild-confirm-ok"
    />
  );
}

// ───────────────────────── cảnh ─────────────────────────

function OfferCard({ row, c }: { row: OfferRow; c: ShopController }): ReactElement {
  const selected = row.def.id === c.selected?.def.id;
  return (
    <li className="gs-grid__cell">
      <button
        type="button"
        className="st-paper gs-offer"
        data-state={row.state}
        data-locked={row.state === 'locked' ? 'true' : undefined}
        aria-current={selected ? 'true' : undefined}
        onClick={() => {
          audio.play('tap');
          c.select(row.def.id);
        }}
        data-testid={`guild-offer-${row.def.id}`}
      >
        <span className="gs-offer__medal" aria-hidden="true"><Icon name={row.icon} size={48} /></span>
        <span className="gs-offer__name">{row.name}</span>
        <span className="gs-offer__contents">{contentsText(row)}</span>
        <span className="gs-offer__cost st-chip st-chip--brass"><Icon name="guild" size={18} />{t('guild.shop.cost', { n: formatNumber(row.def.costContribution) })}</span>
        <span className="gs-offer__limit">{t('guild.shop.limit', { n: row.bought, max: row.def.weeklyLimit })}</span>
        <span className="gs-offer__state">
          {row.state === 'locked' ? <StageLockPlate>{row.reason}</StageLockPlate> : null}
          {row.state === 'soldOut' ? <span className="st-chip st-chip--lock"><Icon name="check" size={18} />{row.reason}</span> : null}
          {row.state === 'short' ? <span className="st-chip st-chip--warn"><Icon name="warning" size={18} />{row.reason}</span> : null}
        </span>
      </button>
    </li>
  );
}

function Detail({ c }: { c: ShopController }): ReactElement {
  const row = c.selected;
  return (
    <aside className="gs-detail st-frame st-frame--paper" data-testid="guild-shop-detail" aria-label={t('guild.shop.title')}>
      {row ? (
        <>
          <div className="gs-detail__body">
            <div className="gs-detail__head">
              <span className="gs-offer__medal gs-detail__medal" aria-hidden="true"><Icon name={row.icon} size={84} /></span>
              <h2 className="gs-detail__name">{row.name}</h2>
            </div>
            <div className="gs-detail__block">
              <p className="gs-detail__label">{t('guild.shop.contents')}</p>
              <ul className="gs-detail__list">
                {rewardParts(row.def.reward).map((part) => (
                  part.kind === 'hero' ? null : (
                    <li key={part.kind}><Icon name={part.kind} size={30} /><span className="st-num-lg">{formatNumber(part.amount)}</span><span>{resourceName(part.kind)}</span></li>
                  )
                ))}
              </ul>
            </div>
            <hr className="st-rule" />
            <p className="gs-detail__cost"><Icon name="guild" size={26} /><span className="st-num-lg">{formatNumber(row.def.costContribution)}</span><span>{t('guild.shop.cost', { n: '' }).trim()}</span></p>
            <p className="gs-detail__limit">{t('guild.shop.limit', { n: row.bought, max: row.def.weeklyLimit })} · {t('guild.shop.remaining', { n: row.left })}</p>
            <div className="gs-detail__status" role="status" aria-live="polite">
              {row.reason ? (
                <p className={`gs-detail__reason gs-detail__reason--${row.state}`} data-testid="guild-shop-reason">
                  <Icon name={row.state === 'locked' || row.state === 'soldOut' ? 'lock' : 'warning'} size={22} />{row.reason}
                </p>
              ) : null}
              {c.bought ? <p className="gs-detail__ok" data-testid="guild-shop-ok" key={c.bought.seq}><Icon name="check" size={22} />{c.bought.text}</p> : null}
              {c.error ? <p className="gs-detail__error" role="alert" data-testid="guild-action-error">{c.error}</p> : null}
            </div>
          </div>
          <div className="gs-detail__foot">
            <p className="gs-detail__have" data-testid="guild-shop-have">{haveText(c)}</p>
            <StageCta
              size="sm"
              icon="gift"
              className="btn--primary gs-buy"
              disabled={row.state !== 'available'}
              busy={c.buying}
              onClick={c.askBuy}
              testId="guild-shop-buy"
            >
              {t('guild.shop.buy')}
            </StageCta>
          </div>
        </>
      ) : (
        <p className="gs-detail__none">{t('guild.shop.select')}</p>
      )}
    </aside>
  );
}

export function ShopScenePanel(): ReactElement {
  const c = useShopController();
  return (
    <div className="gs-scene">
      <header className="gs-head st-panel">
        <h2 className="visually-hidden">{t('guild.shop.title')}</h2>
        <p className="gs-head__points" data-testid="guild-shop-points" data-points={c.points}>
          <Icon name="guild" size={30} />
          <span className="st-num-lg">{t('guild.shop.points', { n: formatNumber(c.points) })}</span>
        </p>
        <span className="st-chip st-chip--brass" data-testid="guild-shop-reset" data-reset-ms={c.resetMs}>
          <Icon name="hourglass" size={18} />
          {t('guild.shop.reset', { time: c.resetText })}
        </span>
      </header>
      <ul className="gs-grid" data-testid="guild-shop" aria-label={t('guild.shop.title')}>
        {c.rows.map((row) => <OfferCard key={row.def.id} row={row} c={c} />)}
      </ul>
      <Detail c={c} />
      <Confirm c={c} />
    </div>
  );
}

// ───────────────────────── màn đáp ứng ─────────────────────────

export function ShopScreenPanel(): ReactElement {
  const c = useShopController();
  const row = c.selected;
  return (
    <Panel title={t('guild.shop.title')} className="gs-rpanel">
      <p className="gs-rpoints" data-testid="guild-shop-points" data-points={c.points}><Icon name="guild" size={18} />{t('guild.shop.points', { n: formatNumber(c.points) })}</p>
      <p className="gs-rreset" data-testid="guild-shop-reset"><Icon name="hourglass" size={16} />{t('guild.shop.reset', { time: c.resetText })}</p>
      <ul className="gs-rlist" data-testid="guild-shop" aria-label={t('guild.shop.title')}>
        {c.rows.map((r) => (
          <li key={r.def.id}>
            <button
              type="button"
              className="gs-roffer"
              data-state={r.state}
              data-locked={r.state === 'locked' ? 'true' : undefined}
              aria-current={r.def.id === row?.def.id ? 'true' : undefined}
              onClick={() => c.select(r.def.id)}
              data-testid={`guild-offer-${r.def.id}`}
            >
              <span className="gs-roffer__name">{r.name}</span>
              <span className="gs-roffer__sub">{contentsText(r)} · {t('guild.shop.cost', { n: formatNumber(r.def.costContribution) })}</span>
              <span className="gs-roffer__sub">{t('guild.shop.limit', { n: r.bought, max: r.def.weeklyLimit })}</span>
              {r.reason ? <span className="gs-roffer__state"><Tag tone={r.state === 'short' ? 'amber' : 'default'}>{r.reason}</Tag></span> : null}
            </button>
          </li>
        ))}
      </ul>
      <div className="gs-rdetail" data-testid="guild-shop-detail">
        {row ? (
          <>
            <h3 className="gs-rdetail__name">{row.name}</h3>
            <p>{t('guild.shop.contents')}: {contentsText(row)}</p>
            <p>{t('guild.shop.cost', { n: formatNumber(row.def.costContribution) })}</p>
            <p>{t('guild.shop.limit', { n: row.bought, max: row.def.weeklyLimit })} · {t('guild.shop.remaining', { n: row.left })}</p>
            <p className="gs-rdetail__have" data-testid="guild-shop-have">{haveText(c)}</p>
            <Button
              variant="primary"
              size="lg"
              block
              icon="gift"
              busy={c.buying}
              disabled={row.state !== 'available'}
              reason={row.reason ?? undefined}
              onClick={c.askBuy}
              data-testid="guild-shop-buy"
            >
              {t('guild.shop.buy')}
            </Button>
            {row.reason ? <p className="gs-rdetail__reason" data-testid="guild-shop-reason">{row.reason}</p> : null}
            <div role="status" aria-live="polite">
              {c.bought ? <p className="gs-rdetail__ok" data-testid="guild-shop-ok"><Icon name="check" size={16} />{c.bought.text}</p> : null}
            </div>
            {c.error ? <InlineError message={c.error} testId="guild-action-error" /> : null}
          </>
        ) : (
          <p>{t('guild.shop.select')}</p>
        )}
      </div>
      <Confirm c={c} />
    </Panel>
  );
}
