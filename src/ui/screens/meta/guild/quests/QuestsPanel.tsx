/**
 * Tab NHIỆM VỤ (`#/guild/quests`, `guild-panel-quests`) — docs/DAC-TA-BANG-HOI.md 2.8, 6.4 "Tab Nhiệm vụ", 6.7.
 * Cảnh: đầu "Nhiệm vụ hằng ngày" + đếm ngược, năm tờ giấy ghim lưới 5 cột 296, dải tổng hợp / trạng thái xong hết ở chân.
 * Màn đáp ứng: danh sách thẻ một cột. Cả hai dùng MỘT controller (`useQuestsController`); không có logic ở đây.
 */
import type { CSSProperties, ReactElement } from 'react';
import { formatRoute } from '../../../../../app/router';
import { Button, Icon, InlineError, Panel, Tag, LinkButton, audio, t } from '../../_shared/platform';
import type { IconName } from '../../_shared/platform';
import { StageCta } from '../../../../stage';
import { questFill } from './logic';
import { useQuestsController } from './useQuestsController';
import type { QuestRow, QuestsController } from './useQuestsController';
import './Quests.css';

const COUNTER_ICON: Record<string, IconName> = {
  stageWins: 'campaign', arenaWins: 'arena', challengeClears: 'contracts', donations: 'materials', raids: 'boss',
};

function ErrorLine({ error }: { error: string | null }): ReactElement {
  return (
    <div className="gq-live" role="status" aria-live="polite">
      {error ? <p className="gq-error" role="alert" data-testid="guild-action-error">{error}</p> : null}
    </div>
  );
}

// ───────────────────────── cảnh ─────────────────────────

function SceneCard({ row, c, index }: { row: QuestRow; c: QuestsController; index: number }): ReactElement {
  const { def } = row;
  const primary = def.id === c.firstClaimableId;
  const fill = questFill(row.progress, row.target);
  const shown = Math.min(row.progress, row.target);
  const busy = c.claimingId === def.id;
  const claim = (): void => void c.claim(def.id, def.contribution);
  return (
    <li
      className={`st-paper st-paper--note gq-card${row.state === 'claimed' ? ' is-claimed' : ''}`}
      style={{ '--tilt': `${index % 2 === 0 ? -1.2 : 0.9}deg` } as CSSProperties}
      data-state={row.state}
      data-testid={`guild-quest-${def.id}`}
    >
      <span className="gq-medal" aria-hidden="true">
        <Icon name={row.state === 'claimed' ? 'check' : (COUNTER_ICON[def.counter] ?? 'quest')} size={34} />
      </span>
      <h3 className="gq-card__name">{row.name}</h3>
      <p className="gq-card__desc">{row.desc}</p>
      <div className="gq-card__prog">
        <div
          className="st-meter gq-meter"
          style={{ '--value': fill } as CSSProperties}
          role="meter"
          aria-label={row.name}
          aria-valuemin={0}
          aria-valuemax={row.target}
          aria-valuenow={shown}
        />
        <span className="gq-card__num" data-testid={`guild-quest-progress-${def.id}`}>{t('guild.quests.progress', { n: shown, target: row.target })}</span>
      </div>
      <p className="gq-card__reward">
        <Icon name="guild" size={20} />
        <span>{t('guild.quests.reward', { ch: def.contribution, xp: def.guildXp })}</span>
      </p>
      <div className="gq-card__foot">
        {row.state === 'claimable' ? (
          primary ? (
            <StageCta size="sm" icon="gift" className="btn--primary gq-claim" disabled={c.busy && !busy} busy={busy} onClick={claim} testId={`guild-quest-claim-${def.id}`}>
              {t('guild.quests.claim')}
            </StageCta>
          ) : (
            <button
              type="button"
              className="st-btn gq-claim"
              aria-disabled={c.busy ? 'true' : undefined}
              aria-busy={busy ? 'true' : undefined}
              onClick={() => {
                if (c.busy) return;
                audio.play('tap');
                claim();
              }}
              data-testid={`guild-quest-claim-${def.id}`}
            >
              <Icon name="gift" size={22} />
              {t('guild.quests.claim')}
            </button>
          )
        ) : row.state === 'claimed' ? (
          <span className="st-chip st-chip--ok"><Icon name="check" size={18} />{t('guild.quests.claimed')}</span>
        ) : (
          <>
            <span className="st-chip st-chip--info"><Icon name="hourglass" size={18} />{t('guild.quests.inProgress')}</span>
            {row.go ? (
              <a className="st-btn st-btn--sm gq-go" href={formatRoute(row.go.to)} onClick={() => audio.play('tap')} data-testid={`guild-quest-go-${def.id}`}>
                {row.go.label}
                <Icon name="forward" size={20} />
              </a>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}

export function QuestsScenePanel(): ReactElement {
  const c = useQuestsController();
  const { totals } = c;
  return (
    <div className="gq-scene">
      <header className="gq-head st-panel" data-testid="guild-quests-reset">
        <h2 className="st-h2">{t('guild.quests.title')}</h2>
        <span className="st-chip st-chip--brass" data-reset-ms={c.resetMs}>
          <Icon name="hourglass" size={18} />
          {t('guild.quests.reset', { time: c.resetText })}
        </span>
        <p className="gq-head__note">{t('guild.quests.note')}</p>
      </header>
      <ul className="gq-board" data-testid="guild-quests" aria-label={t('guild.quests.title')}>
        {c.rows.map((row, i) => <SceneCard key={row.def.id} row={row} c={c} index={i} />)}
      </ul>
      <footer className="gq-foot st-panel" data-testid="guild-quests-summary" data-all-done={totals.allDone ? 'true' : undefined}>
        {totals.allDone ? (
          <div className="gq-foot__done" role="status">
            <span className="st-ribbon st-ribbon--ok gq-ribbon">{t('guild.quests.allDone')}</span>
            <span className="gq-foot__hint">{t('guild.quests.allDoneHint', { time: c.resetText })}</span>
          </div>
        ) : (
          <>
            <p className="gq-foot__sum">
              <Icon name="quest" size={24} />
              {t('guild.quests.summary', { n: totals.claimed, max: totals.total })}
            </p>
            {totals.claimable > 0 ? (
              <p className="gq-foot__pending">{t('guild.quests.pending', { ch: totals.pendingCh, xp: totals.pendingXp })}</p>
            ) : null}
          </>
        )}
        <ErrorLine error={c.error} />
      </footer>
    </div>
  );
}

// ───────────────────────── màn đáp ứng ─────────────────────────

function ScreenCard({ row, c }: { row: QuestRow; c: QuestsController }): ReactElement {
  const { def } = row;
  const primary = def.id === c.firstClaimableId;
  const busy = c.claimingId === def.id;
  const shown = Math.min(row.progress, row.target);
  return (
    <li className="gq-rcard" data-state={row.state} data-testid={`guild-quest-${def.id}`}>
      <div className="gq-rcard__head">
        <strong className="gq-rcard__name">{row.name}</strong>
        {row.state === 'claimed' ? <Tag tone="ok">{t('guild.quests.claimed')}</Tag> : null}
        {row.state === 'progress' ? <Tag tone="signal">{t('guild.quests.inProgress')}</Tag> : null}
      </div>
      <p className="gq-rcard__desc">{row.desc}</p>
      <div className="gq-rbar" role="meter" aria-label={row.name} aria-valuemin={0} aria-valuemax={row.target} aria-valuenow={shown}>
        <span className="gq-rbar__fill" style={{ width: `${Math.round(questFill(row.progress, row.target) * 100)}%` }} />
      </div>
      <p className="gq-rcard__num" data-testid={`guild-quest-progress-${def.id}`}>{t('guild.quests.progress', { n: shown, target: row.target })}</p>
      <p className="gq-rcard__reward"><Icon name="guild" size={16} />{t('guild.quests.reward', { ch: def.contribution, xp: def.guildXp })}</p>
      {row.state === 'claimable' ? (
        <Button
          variant={primary ? 'primary' : 'secondary'}
          size="md"
          block
          icon="gift"
          busy={busy}
          disabled={c.busy && !busy}
          onClick={() => void c.claim(def.id, def.contribution)}
          data-testid={`guild-quest-claim-${def.id}`}
        >
          {t('guild.quests.claim')}
        </Button>
      ) : null}
      {row.go ? <LinkButton to={row.go.to} variant="ghost" size="md" block icon="forward" data-testid={`guild-quest-go-${def.id}`}>{row.go.label}</LinkButton> : null}
    </li>
  );
}

export function QuestsScreenPanel(): ReactElement {
  const c = useQuestsController();
  const { totals } = c;
  return (
    <Panel title={t('guild.quests.title')} className="gq-rpanel" testId="guild-quests-reset">
      <p className="gq-rpanel__reset"><Icon name="hourglass" size={16} />{t('guild.quests.reset', { time: c.resetText })}</p>
      <p className="gq-rpanel__note">{t('guild.quests.note')}</p>
      {totals.allDone ? (
        <p className="gq-rpanel__done" role="status" data-testid="guild-quests-summary" data-all-done="true">
          <Icon name="check" size={18} />{t('guild.quests.allDone')} {t('guild.quests.allDoneHint', { time: c.resetText })}
        </p>
      ) : (
        <p className="gq-rpanel__sum" data-testid="guild-quests-summary">{t('guild.quests.summary', { n: totals.claimed, max: totals.total })}</p>
      )}
      <ul className="gq-rlist" data-testid="guild-quests" aria-label={t('guild.quests.title')}>
        {c.rows.map((row) => <ScreenCard key={row.def.id} row={row} c={c} />)}
      </ul>
      {c.error ? <InlineError message={c.error} testId="guild-action-error" /> : null}
    </Panel>
  );
}
