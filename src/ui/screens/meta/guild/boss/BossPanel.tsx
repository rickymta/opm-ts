/**
 * Tab BOSS BANG (`#/guild/boss`, `guild-panel-boss`) — docs/DAC-TA-BANG-HOI.md 2.9, 2.10, 6.4 "Tab Boss bang", 6.5, 6.6, 6.7.
 * Cảnh: hang ổ boss bên trái (hình boss + hộ vệ, thanh máu CHUNG, đội ra trận, nút chính), cột phải: kết quả lượt vừa rồi,
 * bảng sát thương, thưởng chờ nhận. Trận đánh được máy chủ tự giải quyết: ở đây chỉ có tóm tắt kết quả (không có trận tương tác).
 * Màn đáp ứng: một cột. Cả hai dùng MỘT controller (`useBossController`); không có logic ở đây.
 */
import { useRef } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import { formatRoute } from '../../../../../app/router';
import { formatNumber } from '../../_shared/format';
import { Button, Icon, InlineError, Panel, Portrait, Tag, audio, t } from '../../_shared/platform';
import { resourceName } from '../../_shared/text';
import { MiniGrid } from '../../_shared/ui';
import { StageCta, StageFigure, useScrollFade } from '../../../../stage';
import { BossLairArt, ChestArt } from './BossArt';
import { useBossController } from './useBossController';
import type { BossController } from './useBossController';
import './Boss.css';

type Claimable = BossController['claimables'][number];

function rewardChips(c: Pick<Claimable, 'contribution' | 'materials' | 'tokens'>): { key: string; icon: 'guild' | 'materials' | 'tokens'; text: string }[] {
  const out: { key: string; icon: 'guild' | 'materials' | 'tokens'; text: string }[] = [];
  if (c.contribution > 0) out.push({ key: 'ch', icon: 'guild', text: t('guild.shop.cost', { n: formatNumber(c.contribution) }) });
  if (c.materials > 0) out.push({ key: 'mat', icon: 'materials', text: `${formatNumber(c.materials)} ${resourceName('materials')}` });
  if (c.tokens > 0) out.push({ key: 'tok', icon: 'tokens', text: `${formatNumber(c.tokens)} ${resourceName('tokens')}` });
  return out;
}

// ───────────────────────── cảnh ─────────────────────────

function HpBar({ c }: { c: BossController }): ReactElement {
  const { boss } = c;
  const left = formatNumber(boss.hpLeft);
  const max = formatNumber(boss.hpMax);
  return (
    <div className="gb-hp">
      <div className="gb-hp__head">
        <span className="gb-hp__label"><Icon name="hp" size={22} />{t('guild.boss.shared')}</span>
        <span
          className="gb-hp__num"
          data-testid="guild-boss-hp"
          data-hp-left={boss.hpLeft}
          data-hp-max={boss.hpMax}
        >
          {t('guild.boss.hp', { left, max })}
        </span>
      </div>
      <div
        className={`st-meter gb-hp__bar${c.hpLow ? ' st-meter--coral' : ''}`}
        style={{ '--value': c.hpFraction } as CSSProperties}
        role="meter"
        aria-label={t('guild.boss.shared')}
        aria-valuemin={0}
        aria-valuemax={boss.hpMax}
        aria-valuenow={boss.hpLeft}
        aria-valuetext={t('guild.boss.hp', { left, max })}
      />
    </div>
  );
}

function Escorts({ side, c }: { side: 'left' | 'right'; c: BossController }): ReactElement {
  const list = c.escorts[side];
  return (
    <div className={`gb-escorts gb-escorts--${side}`}>
      {list.map((e) => (
        <StageFigure key={`${e.enemyId}-${e.slot}`} defId={e.enemyId} w={104} side="enemy" frame="bare" level={e.level} className="gb-escort" />
      ))}
    </div>
  );
}

function TeamBlock({ c }: { c: BossController }): ReactElement {
  return (
    <div className="gb-team" data-testid="guild-boss-team">
      <p className="gb-team__title st-h3">{t('guild.boss.team')}</p>
      {c.team.length > 0 ? (
        <div className="gb-team__body">
          <MiniGrid side="ally" units={c.team} label={t('guild.boss.team')} size="sm" />
          <div className="gb-team__side">
            <p className="gb-team__power"><Icon name="atk" size={20} />{t('guild.boss.teamPower', { n: formatNumber(c.teamPower) })}</p>
            <a className="gb-team__link" href={formatRoute(c.teamRoute)} onClick={() => audio.play('tap')} data-testid="guild-boss-edit-team">{t('guild.boss.editTeam')}</a>
          </div>
        </div>
      ) : (
        <div className="gb-team__body">
          <p className="gb-team__empty"><Icon name="warning" size={20} />{t('guild.boss.teamEmpty')}</p>
          <a className="gb-team__link" href={formatRoute(c.teamRoute)} onClick={() => audio.play('tap')} data-testid="guild-boss-edit-team">{t('guild.boss.editTeam')}</a>
        </div>
      )}
    </div>
  );
}

function Lair({ c }: { c: BossController }): ReactElement {
  const { boss, bossDef, moment } = c;
  return (
    <section
      className="gb-lair st-frame st-frame--dark"
      data-testid="guild-boss"
      data-raiding={c.raiding ? 'true' : undefined}
      aria-label={t('guild.boss.lair', { boss: c.bossName })}
    >
      <div className="gb-lair__stage">
        <BossLairArt />
        <header className="gb-lair__title">
          <h2 className="gb-lair__name st-outline" data-testid="guild-boss-name">{c.bossName}</h2>
          <p className="gb-lair__chips" data-testid="guild-boss-tier">
            <span className="st-chip st-chip--warn"><Icon name="skull" size={18} />{t('guild.boss.tier', { tier: boss.tier })}</span>
            <span className="st-chip st-chip--brass">{t('guild.boss.cycle', { n: boss.cycle })}</span>
          </p>
        </header>
        <div className="gb-lair__cast" key={boss.id} data-arriving={moment ? 'true' : undefined}>
          <Escorts side="left" c={c} />
          {bossDef ? <StageFigure defId={bossDef.enemyId} w={262} side="enemy" frame="bare" boss level={bossDef.level} className="gb-boss" /> : null}
          <Escorts side="right" c={c} />
        </div>
        {moment ? (
          <div className="gb-moment" role="status" data-testid="guild-boss-moment">
            <span className="st-ribbon st-ribbon--ok gb-moment__ribbon">{t('guild.boss.fell', { boss: moment.fellName })}</span>
            <p className="gb-moment__next st-outline">{t('guild.log.kind.bossSpawned', { boss: moment.nextName, tier: moment.nextTier })}</p>
          </div>
        ) : null}
        {c.raiding ? (
          <p className="gb-inflight st-outline" role="status" data-testid="guild-boss-inflight">
            <Icon name="attack" size={24} />
            {t('guild.boss.inFlight', { boss: c.bossName })}
          </p>
        ) : null}
      </div>
      <HpBar c={c} />
      <div className="gb-foot st-frame--paper">
        <TeamBlock c={c} />
        <div className="gb-act">
          <p className="gb-act__left" data-testid="guild-boss-raids-left">
            {t('guild.boss.raidsLeft', { n: c.raidsLeft, max: c.personal.today.raidsMax })}
          </p>
          <StageCta
            size="sm"
            icon="attack"
            className="btn--primary gb-raid"
            disabled={!c.canRaid}
            busy={c.raiding}
            onClick={() => void c.raid()}
            testId="guild-boss-raid"
          >
            {c.raiding ? t('guild.boss.raidBusy') : t('guild.boss.raid')}
          </StageCta>
          <div className="gb-act__note" role="status" aria-live="polite">
            {c.reason ? (
              <p className="gb-act__reason" data-testid="guild-boss-raid-reason"><Icon name="lock" size={18} />{c.reason}</p>
            ) : c.bossChanged ? (
              <p className="gb-act__reason gb-act__reason--info" data-testid="guild-boss-changed"><Icon name="info" size={18} />{t('guild.boss.changed')}</p>
            ) : (
              <p className="gb-act__auto">{t('guild.boss.auto')}</p>
            )}
            {c.error ? <p className="gb-error" role="alert" data-testid="guild-action-error">{c.error}</p> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function ResultCard({ c }: { c: BossController }): ReactElement {
  const { lastRaid } = c;
  return (
    <section className="gb-result st-paper" aria-labelledby="gb-result-title">
      <h2 className="st-h2" id="gb-result-title">{t('guild.boss.result.title')}</h2>
      <div className="gb-result__live" aria-live="polite">
        {c.raiding ? (
          <p className="gb-result__wait"><Icon name="hourglass" size={24} />{t('guild.boss.inFlight', { boss: c.bossName })}</p>
        ) : lastRaid ? (
          <div className="gb-result__body" data-testid="guild-raid-result" data-raid-id={lastRaid.raidId} data-damage={lastRaid.damage}>
            <p className="gb-result__damage st-num-xl">{t('guild.boss.result.damage', { n: formatNumber(lastRaid.damage) })}</p>
            <div className="gb-result__chips">
              <span className={`st-chip ${lastRaid.outcome === 'victory' ? 'st-chip--ok' : lastRaid.outcome === 'defeat' ? 'st-chip--warn' : 'st-chip--lock'}`}>
                <Icon name={lastRaid.outcome === 'victory' ? 'check' : lastRaid.outcome === 'defeat' ? 'shield' : 'hourglass'} size={18} />
                {t(`guild.boss.result.outcome.${lastRaid.outcome}`)}
              </span>
              <span className="st-chip">{t('guild.boss.result.rounds', { n: lastRaid.rounds })}</span>
              <span className="st-chip st-chip--brass"><Icon name="guild" size={18} />{t('guild.boss.result.reward', { ch: lastRaid.contribution })}</span>
            </div>
            <p className="gb-result__boss dim">{c.lastRaidBossName} · {t('guild.boss.tier', { tier: lastRaid.tier })}</p>
            {lastRaid.killedBoss ? (
              <p className="gb-result__kill" data-testid="guild-raid-kill"><Icon name="skull" size={22} />{t('guild.boss.result.kill')}</p>
            ) : null}
          </div>
        ) : (
          <p className="gb-result__none">{t('guild.boss.result.none')}</p>
        )}
      </div>
    </section>
  );
}

function Ranking({ c }: { c: BossController }): ReactElement {
  const listRef = useRef<HTMLOListElement>(null);
  const overflow = useScrollFade(listRef, c.ranking.length);
  return (
    <section className="gb-rank st-panel" data-testid="guild-boss-ranking" aria-labelledby="gb-rank-title">
      <div className="gb-rank__head">
        <h2 className="st-h2" id="gb-rank-title">{t('guild.boss.ranking.title')}</h2>
        {c.myRank !== null ? <span className="st-chip st-chip--brass" data-testid="guild-boss-myrank">{t('guild.boss.ranking.you', { rank: c.myRank })}</span> : null}
      </div>
      {c.ranking.length === 0 ? (
        <p className="gb-rank__empty">{t('guild.boss.ranking.empty')}</p>
      ) : (
        <ol className="gb-rank__list st-scroll st-scroll--fade" ref={listRef} tabIndex={overflow ? 0 : undefined} aria-label={t('guild.boss.ranking.title')}>
          {c.ranking.map((row) => {
            const mine = row.rank === c.myRank;
            return (
              <li
                key={row.userId}
                className="gb-rank__row"
                aria-current={mine ? 'true' : undefined}
                data-testid={`guild-rank-${row.userId}`}
              >
                <span className={`gb-rank__pos${row.rank <= 3 ? ` gb-rank__pos--${row.rank}` : ''}`} aria-label={t('guild.boss.rank', { rank: row.rank })}>{row.rank}</span>
                <span className="gb-rank__name">{row.username}</span>
                <span className="gb-rank__dmg">{t('guild.boss.ranking.row', { damage: formatNumber(row.damage), raids: row.raids })}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function ClaimItem({ item, c }: { item: Claimable; c: BossController }): ReactElement {
  const busy = c.claimingId === item.id;
  return (
    <li className="gb-claim" data-testid={`guild-claimable-${item.id}`}>
      <ChestArt size={56} />
      <div className="gb-claim__main">
        <p className="gb-claim__title">{t('guild.claim.item', { boss: item.bossName, tier: item.tier, guild: item.guildName })}</p>
        <p className="gb-claim__rewards">
          {rewardChips(item).map((r) => <span key={r.key} className="gb-claim__r"><Icon name={r.icon} size={18} />{r.text}</span>)}
        </p>
        <p className="gb-claim__exp"><Icon name="hourglass" size={16} />{t('guild.claim.expires', { time: item.expiresText })}</p>
      </div>
      <button
        type="button"
        className="st-btn st-btn--sm gb-claim__btn"
        aria-disabled={c.claimingId !== null || item.expired ? 'true' : undefined}
        aria-busy={busy ? 'true' : undefined}
        onClick={() => {
          if (c.claimingId !== null || item.expired) return;
          audio.play('tap');
          void c.claim(item.id);
        }}
        data-testid={`guild-claimable-claim-${item.id}`}
      >
        {t('guild.claim.button')}
      </button>
    </li>
  );
}

function BottomBlock({ c }: { c: BossController }): ReactElement {
  const has = c.claimables.length > 0;
  const listRef = useRef<HTMLUListElement>(null);
  const overflow = useScrollFade(listRef, c.claimables.length);
  return (
    <section className="gb-bottom st-panel" data-testid={has ? 'guild-claimables' : undefined} aria-labelledby="gb-bottom-title">
      <h2 className="st-h3 gb-bottom__title" id="gb-bottom-title">{t('guild.claim.title')}</h2>
      {has ? (
        <ul className="gb-claims st-scroll st-scroll--fade" ref={listRef} tabIndex={overflow ? 0 : undefined} aria-label={t('guild.claim.title')}>
          {c.claimables.map((item) => <ClaimItem key={item.id} item={item} c={c} />)}
        </ul>
      ) : null}
      <div className="gb-live" role="status" aria-live="polite">
        {c.claimedNote ? <p className="gb-claimed" data-testid="guild-claim-ok"><Icon name="check" size={18} />{t('guild.claim.ok')}</p> : null}
        {c.claimError ? <p className="gb-error" role="alert">{c.claimError}</p> : null}
      </div>
      <p className="gb-bottom__last" data-testid="guild-boss-last">{c.lastDefeatedText ?? ''}</p>
      <p className="gb-bottom__note">{t('guild.boss.killNote')}</p>
    </section>
  );
}

export function BossScenePanel(): ReactElement {
  const c = useBossController();
  return (
    <div className="gb-scene">
      <Lair c={c} />
      <div className="gb-side">
        <ResultCard c={c} />
        <Ranking c={c} />
        <BottomBlock c={c} />
      </div>
    </div>
  );
}

// ───────────────────────── màn đáp ứng ─────────────────────────

export function BossScreenPanel(): ReactElement {
  const c = useBossController();
  const { boss, bossDef, lastRaid } = c;
  return (
    <div className="gb-rwrap" data-testid="guild-boss" data-raiding={c.raiding ? 'true' : undefined}>
      <Panel>
        <div className="gb-rhead">
          {bossDef ? <Portrait defId={bossDef.enemyId} size="lg" side="enemy" boss /> : null}
          <div className="gb-rhead__info">
            <p className="gb-rchips" data-testid="guild-boss-tier">
              <Tag tone="danger">{t('guild.boss.tier', { tier: boss.tier })}</Tag>
              <Tag>{t('guild.boss.cycle', { n: boss.cycle })}</Tag>
            </p>
            <h3 className="gb-rname" data-testid="guild-boss-name">{c.bossName}</h3>
          </div>
        </div>
        {c.moment ? (
          <p className="gb-rmoment" role="status" data-testid="guild-boss-moment">
            <Icon name="skull" size={18} />{t('guild.boss.fell', { boss: c.moment.fellName })} {t('guild.log.kind.bossSpawned', { boss: c.moment.nextName, tier: c.moment.nextTier })}
          </p>
        ) : null}
        <p className="gb-rhp" data-testid="guild-boss-hp" data-hp-left={boss.hpLeft} data-hp-max={boss.hpMax}>
          {t('guild.boss.hp', { left: formatNumber(boss.hpLeft), max: formatNumber(boss.hpMax) })}
        </p>
        <div
          className={`gb-rbar${c.hpLow ? ' is-low' : ''}`}
          role="meter"
          aria-label={t('guild.boss.shared')}
          aria-valuemin={0}
          aria-valuemax={boss.hpMax}
          aria-valuenow={boss.hpLeft}
        >
          <span className="gb-rbar__fill" style={{ width: `${Math.round(c.hpFraction * 100)}%` }} />
        </div>
        <p className="gb-rsub">{t('guild.boss.shared')}</p>
        <p className="gb-rraids" data-testid="guild-boss-raids-left">{t('guild.boss.raidsLeft', { n: c.raidsLeft, max: c.personal.today.raidsMax })}</p>
        <div className="gb-rteam" data-testid="guild-boss-team">
          <strong>{t('guild.boss.team')}</strong>
          {c.team.length > 0 ? (
            <>
              <MiniGrid side="ally" units={c.team} label={t('guild.boss.team')} size="sm" />
              <p className="gb-rsub">{t('guild.boss.teamPower', { n: formatNumber(c.teamPower) })}</p>
            </>
          ) : (
            <p className="gb-rsub">{t('guild.boss.teamEmpty')}</p>
          )}
          <a className="gb-rlink" href={formatRoute(c.teamRoute)} data-testid="guild-boss-edit-team">{t('guild.boss.editTeam')}</a>
        </div>
        <Button
          variant="primary"
          size="lg"
          block
          icon="attack"
          busy={c.raiding}
          disabled={!c.canRaid}
          reason={c.reason ?? undefined}
          onClick={() => void c.raid()}
          data-testid="guild-boss-raid"
        >
          {c.raiding ? t('guild.boss.raidBusy') : t('guild.boss.raid')}
        </Button>
        {c.reason ? <p className="gb-rsr" data-testid="guild-boss-raid-reason">{c.reason}</p> : null}
        {c.bossChanged ? <p className="gb-rsr" role="status" data-testid="guild-boss-changed">{t('guild.boss.changed')}</p> : null}
        <p className="gb-rsub">{t('guild.boss.auto')}</p>
        {c.error ? <InlineError message={c.error} testId="guild-action-error" /> : null}
      </Panel>
      <Panel title={t('guild.boss.result.title')}>
        <div aria-live="polite">
          {c.raiding ? (
            <p>{t('guild.boss.inFlight', { boss: c.bossName })}</p>
          ) : lastRaid ? (
            <div className="gb-rresult" data-testid="guild-raid-result" data-raid-id={lastRaid.raidId} data-damage={lastRaid.damage}>
              <p className="gb-rdamage">{t('guild.boss.result.damage', { n: formatNumber(lastRaid.damage) })}</p>
              <p>{t(`guild.boss.result.outcome.${lastRaid.outcome}`)} · {t('guild.boss.result.rounds', { n: lastRaid.rounds })}</p>
              <p>{t('guild.boss.result.reward', { ch: lastRaid.contribution })}</p>
              {lastRaid.killedBoss ? <p className="gb-rkill" data-testid="guild-raid-kill">{t('guild.boss.result.kill')}</p> : null}
            </div>
          ) : (
            <p>{t('guild.boss.result.none')}</p>
          )}
        </div>
      </Panel>
      <Panel title={t('guild.boss.ranking.title')} testId="guild-boss-ranking">
        {c.myRank !== null ? <p className="gb-rsub" data-testid="guild-boss-myrank">{t('guild.boss.ranking.you', { rank: c.myRank })}</p> : null}
        {c.ranking.length === 0 ? (
          <p>{t('guild.boss.ranking.empty')}</p>
        ) : (
          <ol className="gb-rrank">
            {c.ranking.map((row) => (
              <li key={row.userId} aria-current={row.rank === c.myRank ? 'true' : undefined} data-testid={`guild-rank-${row.userId}`}>
                <span className="gb-rrank__pos">{row.rank}</span>
                <span className="gb-rrank__name">{row.username}</span>
                <span className="gb-rrank__dmg">{t('guild.boss.ranking.row', { damage: formatNumber(row.damage), raids: row.raids })}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
      <Panel title={t('guild.claim.title')} testId={c.claimables.length > 0 ? 'guild-claimables' : undefined}>
        {c.claimables.length > 0 ? (
          <ul className="gb-rclaims">
            {c.claimables.map((item) => (
              <li key={item.id} className="gb-rclaim" data-testid={`guild-claimable-${item.id}`}>
                <p className="gb-rclaim__title">{t('guild.claim.item', { boss: item.bossName, tier: item.tier, guild: item.guildName })}</p>
                <p className="gb-rsub">{rewardChips(item).map((r) => r.text).join(' · ')}</p>
                <p className="gb-rsub">{t('guild.claim.expires', { time: item.expiresText })}</p>
                <Button
                  variant="secondary"
                  size="md"
                  block
                  busy={c.claimingId === item.id}
                  disabled={(c.claimingId !== null && c.claimingId !== item.id) || item.expired}
                  onClick={() => void c.claim(item.id)}
                  data-testid={`guild-claimable-claim-${item.id}`}
                >
                  {t('guild.claim.button')}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <div role="status" aria-live="polite">
          {c.claimedNote ? <p className="gb-rok" data-testid="guild-claim-ok"><Icon name="check" size={16} />{t('guild.claim.ok')}</p> : null}
        </div>
        {c.claimError ? <InlineError message={c.claimError} /> : null}
        <p className="gb-rsub" data-testid="guild-boss-last">{c.lastDefeatedText ?? ''}</p>
        <p className="gb-rsub">{t('guild.boss.killNote')}</p>
      </Panel>
    </div>
  );
}
