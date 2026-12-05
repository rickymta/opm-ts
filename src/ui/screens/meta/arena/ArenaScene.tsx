/**
 * Cảnh Đấu trường trên "cửa sổ game" (sân khấu 1600 × 900–1000). Logic dùng chung với màn cũ qua
 * `useArenaController`; ở đây chỉ VẼ: cột thẻ đối thủ bên trái, sân đối đầu ở giữa (đội ta đứng
 * bên trái, đội địch bên phải, nút Thách đấu ghim đáy), hồ sơ + đội + bảng hạng bên phải.
 * Chỉ `position: absolute`, đơn vị px thiết kế.
 */
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { Slot } from '../../../../contracts/battle';
import type { ArenaBotDef } from '../../../../contracts/content';
import { formatNumber, rewardParts, winRate } from '../_shared/format';
import { rowOf } from '../_shared/grid';
import { arenaLockText } from '../_shared/unlock';
import {
  Icon,
  audio,
  formatRoute,
  t,
  useContentIndex,
  useProfileView,
} from '../_shared/platform';
import type { IconName, Route } from '../_shared/platform';
import { policyName, rowName, stageCode, unitName } from '../_shared/text';
import { cx } from '../_shared/ui';
import { SceneFrame, StageCta, StageFigure, useScrollFade } from '../../../stage';
import {
  botRecord,
  botStanding,
  botTeamUnits,
  firstWinClaimed,
  isBeaten,
  ladderRows,
  playerEntry,
  ratingGap,
} from './logic';
import type { ArenaTeamUnit, BotTeamUnit } from './logic';
import { useArenaController, useArenaLocked } from './useArenaController';
import './ArenaScene.css';

export function ArenaScene(): ReactElement {
  const { derived } = useProfileView();
  return derived.arenaUnlocked ? <OpenScene /> : <LockedScene />;
}

/** Liên kết kiểu nút (có tiếng chạm) tới một route. */
function RouteLink(props: { to: Route; className?: string; testId?: string; children: ReactNode }): ReactElement {
  return (
    <a className={props.className} href={formatRoute(props.to)} data-testid={props.testId} onClick={() => audio.play('tap')}>
      {props.children}
    </a>
  );
}

// ───────────────────────── Chưa mở ─────────────────────────

function LockedScene(): ReactElement {
  const content = useContentIndex();
  const view = useProfileView();
  const progress = useArenaLocked();
  const next = progress.nextStageId ? content.stages[progress.nextStageId] : undefined;
  return (
    <SceneFrame name="arena" title={t('arena.title')} backdrop="deck" tone="dusk" className="ar-scene">
      <div className="ar-dim" aria-hidden="true" />
      <div className="st-window ar-locked" data-testid="arena-locked">
        <h2 className="st-plate st-window__title ar-locked__plate">{t('arena.locked.title')}</h2>
        <Icon name="lock" size={56} className="ar-locked__lock" />
        <p className="ar-locked__sub">{t('arena.subtitle')}</p>
        <p className="ar-locked__reason">{arenaLockText(content, view)}</p>
        <p className="st-chip st-chip--brass num" data-testid="arena-locked-progress">
          {t('arena.locked.progress', { cleared: progress.cleared, total: progress.total })}
        </p>
        <StageCta
          className="btn--primary ar-locked__cta"
          icon="campaign"
          testId="arena-locked-next"
          to={next && progress.nextStageId ? { name: 'campaign', stageId: progress.nextStageId } : { name: 'campaign' }}
        >
          {next ? t('arena.locked.next', { code: stageCode(content, next) }) : t('arena.locked.action')}
        </StageCta>
      </div>
    </SceneFrame>
  );
}

// ───────────────────────── Đã mở ─────────────────────────

function OpenScene(): ReactElement {
  const c = useArenaController();
  const { bot } = c;
  return (
    <SceneFrame
      name="arena"
      title={t('arena.title')}
      subtitle={
        <span className="ar-rules" data-testid="arena-rating-rules">
          <span className="st-chip st-chip--ok"><Icon name="check" size={18} />{t('arena.stage.rule.win', { n: c.rules.win })}</span>
          <span className="st-chip st-chip--warn"><Icon name="close" size={18} />{t('arena.stage.rule.loss', { n: c.rules.loss })}</span>
          <span className="st-chip"><Icon name="minus" size={18} />{t('arena.stage.rule.draw', { n: c.rules.draw })}</span>
        </span>
      }
      backdrop="deck"
      tone="dusk"
      className="ar-scene"
    >
      <Opponents c={c} />
      {bot ? <Ground bot={bot} c={c} /> : <p className="ar-ground ar-ground--none st-outline">{t('arena.bots.empty')}</p>}
      <Standings c={c} />
    </SceneFrame>
  );
}

type Controller = ReturnType<typeof useArenaController>;

// ── Trái: thẻ đối thủ ──

function Opponents({ c }: { c: Controller }): ReactElement {
  const listRef = useRef<HTMLDivElement>(null);
  useScrollFade(listRef, c.bots.length);
  // Cuộn cột tới thẻ đang chọn khi vào cảnh (chỉ trong khung cuộn, không đụng tới sân khấu).
  useEffect(() => {
    const box = listRef.current;
    const sel = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (box && sel) box.scrollTop = Math.max(0, sel.offsetTop - (box.clientHeight - sel.offsetHeight) / 2);
  }, []);
  return (
    <section className="ar-opp" aria-labelledby="ar-opp-title">
      <header className="ar-opp__head">
        <h2 id="ar-opp-title" className="st-plate ar-opp__title">{t('arena.bots.title')}</h2>
        <p className="ar-opp__desc st-outline">{t('arena.bots.desc', { n: c.maxAllyUnits })}</p>
      </header>
      {c.bots.length === 0 ? (
        <p className="st-outline ar-opp__empty">{t('arena.bots.empty')}</p>
      ) : (
        <div ref={listRef} className="ar-opp__scroll st-scroll st-scroll--fade">
          <ul className="ar-opp__list" aria-label={t('arena.list.label')} onKeyDown={c.onListKey}>
            {c.bots.map((b) => (
              <li key={b.id}>
                <OpponentCard bot={b} selected={c.bot?.id === b.id} onChoose={() => c.setChosenId(b.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function ResourceBits({ reward, size = 18 }: { reward: ArenaBotDef['firstWinReward']; size?: number }): ReactElement | null {
  const content = useContentIndex();
  const parts = rewardParts(reward);
  if (parts.length === 0) return null;
  return (
    <>
      {parts.map((part) =>
        part.kind === 'hero' ? (
          <span key={`hero-${part.heroId}`} className="ar-bit" title={unitName(content, part.heroId)}>
            <Icon name="user" size={size} />
            <span>{unitName(content, part.heroId)}</span>
          </span>
        ) : (
          <span key={part.kind} className="ar-bit">
            <Icon name={part.kind} size={size} />
            <span className="num">{formatNumber(part.amount)}</span>
          </span>
        ),
      )}
    </>
  );
}

function OpponentCard(props: { bot: ArenaBotDef; selected: boolean; onChoose: () => void }): ReactElement {
  const { bot, selected } = props;
  const { profile, derived } = useProfileView();
  const standing = botStanding(derived.ladder, bot.id);
  const beaten = isBeaten(profile.arena, bot.id);
  const record = botRecord(profile.arena, bot.id);
  const lead = botTeamUnits(bot)[0];
  const hasReward = rewardParts(bot.firstWinReward).length > 0;
  const rankIcon: IconName = standing?.relation === 'above' ? 'chevronUp' : standing?.relation === 'below' ? 'chevronDown' : 'flag';
  return (
    <button
      type="button"
      className={cx('st-paper ar-card', selected && 'is-selected')}
      data-testid={`arena-bot-${bot.id}`}
      data-beaten={beaten ? 'true' : 'false'}
      data-list-item=""
      aria-current={selected ? 'true' : undefined}
      tabIndex={selected ? 0 : -1}
      onClick={props.onChoose}
    >
      <span className="ar-card__art">
        {lead ? <StageFigure defId={lead.defId} w={82} side="enemy" tall /> : <Icon name="skull" size={44} />}
      </span>
      <span className="ar-card__main">
        <span className="ar-card__name">{t(bot.nameKey)}</span>
        <span className="ar-card__sub num">
          <span>{t('arena.bot.rating', { n: formatNumber(bot.rating) })}</span>
          <span>{t('arena.item.record', { wins: record.wins, losses: record.losses })}</span>
        </span>
        <span className="ar-card__tags">
          <span className={cx('st-chip', beaten ? 'st-chip--ok' : 'st-chip--lock')}>
            <Icon name={beaten ? 'check' : 'flag'} size={18} />
            {beaten ? t('arena.bot.beaten') : t('arena.bot.notBeaten')}
          </span>
          {standing ? (
            <span
              className={cx('st-chip', standing.relation === 'above' && 'st-chip--brass')}
              data-testid={`arena-bot-rank-${bot.id}`}
            >
              <Icon name={rankIcon} size={18} />
              {standing.relation === 'above'
                ? t('arena.bot.rankAbove', { rank: standing.rank })
                : standing.relation === 'below'
                  ? t('arena.bot.rankBelow', { rank: standing.rank })
                  : t('arena.bot.rank', { rank: standing.rank })}
            </span>
          ) : null}
        </span>
        {hasReward ? (
          <span className="ar-card__reward">
            <span className="dim">{t('arena.item.firstWin')}</span>
            <ResourceBits reward={bot.firstWinReward} size={18} />
          </span>
        ) : null}
      </span>
      {selected ? (
        <span className="ar-card__mark" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
      ) : null}
    </button>
  );
}

// ── Giữa: sân đối đầu ──

/** Vị trí khối nhân vật (góc trên-trái, px trong tableau 704 × 322): hàng trước gần giữa, hàng sau ngoài; cột = làn dọc. */
const BLOCK_W = 156;
const FRONT_X = 162;
const BACK_X = 6;
const TABLEAU_W = 704;

/** Làn dọc đã dùng (cột của hai đội) → chỉ số làn; các làn được căn giữa thảm bằng CSS (`--li`, `--ln`). */
function laneIndex(units: readonly { slot: Slot }[]): { of: (slot: Slot) => number; count: number } {
  const cols = [...new Set(units.map((u) => u.slot % 3))].sort((a, b) => a - b);
  return { of: (slot) => Math.max(0, cols.indexOf(slot % 3)), count: Math.max(1, cols.length) };
}

function Standee(props: {
  unit: ArenaTeamUnit | BotTeamUnit;
  side: 'ally' | 'enemy';
  name: string;
  lanes: { of: (slot: Slot) => number; count: number };
}): ReactElement {
  const { unit, side } = props;
  const dx = rowOf(unit.slot) === 'front' ? FRONT_X : BACK_X;
  const pos = {
    left: side === 'ally' ? dx : TABLEAU_W - dx - BLOCK_W,
    '--li': props.lanes.of(unit.slot),
    '--ln': props.lanes.count,
  } as CSSProperties;
  return (
    <div className={cx('ar-unit', `ar-unit--${side}`)} style={pos} data-slot={unit.slot}>
      <span className="ar-unit__art" aria-hidden="true">
        <span className="ar-unit__pad" />
        <span className="ar-unit__fig">
          <StageFigure defId={unit.defId} w={54} side={side} frame="bare" tall />
        </span>
      </span>
      <span className="ar-unit__text">
        <span className="ar-unit__name">{props.name}</span>
        <span className="ar-unit__lv num">{t('common.levelShort', { level: unit.level })}</span>
        <span className="ar-unit__row">{rowName(rowOf(unit.slot))}</span>
      </span>
    </div>
  );
}

function Ground({ bot, c }: { bot: ArenaBotDef; c: Controller }): ReactElement {
  const content = useContentIndex();
  const { profile, derived } = useProfileView();
  const beaten = isBeaten(profile.arena, bot.id);
  const claimed = firstWinClaimed(profile.claimedTx, bot.id);
  const record = botRecord(profile.arena, bot.id);
  const team = botTeamUnits(bot);
  const name = t(bot.nameKey);
  const gap = ratingGap(bot.rating, profile.arena.rating);
  const reasonId = useId();
  const label = t('arena.fightNamed', { name });
  const fightTo: Route = { name: 'formation', mode: 'arena', contentId: bot.id };
  const power = formatNumber(derived.teamPower.arena);
  const lanes = laneIndex([...c.myTeam, ...team]);
  return (
    <article className="ar-ground" data-testid={`arena-bot-detail-${bot.id}`}>
      <header className="ar-ground__head">
        <div className="ar-ground__titlerow">
          <h2 className="st-plate ar-ground__name">{name}</h2>
          <span className={cx('st-chip', beaten ? 'st-chip--ok' : 'st-chip--lock')}>
            <Icon name={beaten ? 'check' : 'flag'} size={18} />
            {beaten ? t('arena.bot.beaten') : t('arena.bot.notBeaten')}
          </span>
        </div>
        <p className="ar-ground__style st-outline">
          <span className="dim">{t('arena.bot.styleLabel')} </span>
          {t(bot.styleKey)}
        </p>
        <div className="ar-ground__chips">
          <span className="st-chip st-chip--brass"><Icon name="star" size={18} />{t('arena.bot.rating', { n: formatNumber(bot.rating) })}</span>
          <span className="st-chip st-chip--info"><Icon name={bot.policy} size={18} />{t('arena.bot.policyLine', { name: policyName(bot.policy) })}</span>
        </div>
      </header>

      <div className="ar-tableau" role="group" aria-label={t('arena.bot.teamLabel', { name })}>
        <div className="ar-tableau__mat" aria-hidden="true" />
        <div className="ar-tableau__area">
        {c.empty ? (
          <div className="ar-tableau__noteam st-outline">
            <Icon name="user" size={30} />
            <span>{t('arena.stage.noTeam')}</span>
          </div>
        ) : null}
        {c.myTeam.map((u) => (
          <Standee key={`a${u.slot}`} unit={u} side="ally" name={unitName(content, u.defId)} lanes={lanes} />
        ))}
        {team.map((u) => (
          <Standee key={`e${u.slot}`} unit={u} side="enemy" name={unitName(content, u.defId)} lanes={lanes} />
        ))}
        <span className="ar-vs" aria-hidden="true">
          <span className="ar-vs__text">{t('arena.stage.vs')}</span>
        </span>
        </div>
        <span className="ar-tableau__cap ar-tableau__cap--ally">{t('arena.stage.yourSide')}</span>
        <span className="ar-tableau__cap ar-tableau__cap--enemy">{t('arena.stage.theirSide')}</span>
      </div>

      <div className="st-paper ar-info st-scroll">
        <div className="ar-info__cols">
          <div className="ar-info__col">
            <ul className="ar-units" aria-label={t('arena.bot.team')}>
              {team.map((m) => (
                <li key={m.slot}>
                  <RouteLink to={{ name: 'hero', heroId: m.defId }} className="ar-units__link">
                    {unitName(content, m.defId)}
                  </RouteLink>{' '}
                  <span className="dim">
                    {t('arena.bot.rosterRest', {
                      level: t('common.levelShort', { level: m.level }),
                      position: rowName(rowOf(m.slot)),
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="ar-info__col">
            <div className="ar-rew">
              <span className="dim">{t('arena.bot.firstWin')}</span>
              <span className="ar-rew__line">
                {rewardParts(bot.firstWinReward).length > 0 ? <ResourceBits reward={bot.firstWinReward} size={20} /> : <span className="dim">{t('meta.reward.none')}</span>}
                {claimed ? (
                  <span className="st-chip st-chip--ok"><Icon name="check" size={18} />{t('arena.bot.claimed')}</span>
                ) : null}
              </span>
              <span className="dim">
                {t('arena.bot.repeatLine', { n: formatNumber(content.catalog.balance.arena.repeatWinMaterials) })}
              </span>
            </div>
            <p className="ar-versus">
              <span className="dim">{t('arena.bot.versus')} </span>
              {t('arena.bot.versusValue', { wins: record.wins, losses: record.losses, draws: record.draws })}
            </p>
          </div>
        </div>
        <p className={cx('ar-hint', gap.kind === 'above' && 'is-above')}>
          <Icon name={gap.kind === 'above' ? 'warning' : 'info'} size={20} />
          <span>{t(`arena.hint.${gap.kind}`, { n: formatNumber(gap.points) })}</span>
        </p>
      </div>

      <footer className="ar-actions">
        <p className="ar-compare num st-outline">
          {t('arena.compare', { power, rating: formatNumber(bot.rating) })}
        </p>
        {c.myTeam.length > 0 ? (
          <StageCta size="sm" className="btn--primary ar-cta" icon="play" testId={`arena-fight-${bot.id}`} to={fightTo}>
            {label}
          </StageCta>
        ) : (
          <>
            <p id={reasonId} className="ar-reason st-outline">{t('arena.fight.needTeam')}</p>
            <StageCta
              size="sm"
              className="ar-cta"
              icon="lock"
              testId={`arena-fight-${bot.id}`}
              disabled
              silent
              data-locked=""
              aria-describedby={reasonId}
            >
              {label}
            </StageCta>
          </>
        )}
      </footer>
    </article>
  );
}

// ── Phải: hồ sơ, đội, bảng hạng ──

function Standings({ c }: { c: Controller }): ReactElement {
  const content = useContentIndex();
  const { profile, derived, user } = useProfileView();
  const arena = profile.arena;
  const me = playerEntry(derived.ladder);
  const rows = ladderRows(derived.ladder, user.username);
  const boardRef = useRef<HTMLDivElement>(null);
  useScrollFade(boardRef, rows.length);
  // Thân bảng cao đúng bội số hàng (không có hàng bị cắt nửa); cuộn tới hàng của bạn kèm một hàng đệm.
  useLayoutEffect(() => {
    const box = boardRef.current;
    const table = box?.parentElement;
    if (!box || !table) return undefined;
    const ROW = 40;
    const fit = (): void => {
      const free = table.clientHeight - (box.previousElementSibling?.clientHeight ?? 0);
      box.style.height = `${Math.max(1, Math.floor(free / ROW)) * ROW}px`;
    };
    fit();
    const mine = box.querySelector<HTMLElement>('[aria-current="true"]');
    if (mine) {
      const top = mine.offsetTop;
      const bottom = top + mine.offsetHeight;
      if (top - ROW < box.scrollTop) box.scrollTop = Math.max(0, top - ROW);
      else if (bottom + ROW > box.scrollTop + box.clientHeight) box.scrollTop = bottom + ROW - box.clientHeight;
    }
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(table);
    return () => ro?.disconnect();
  }, [rows.length]);
  const editTarget = c.editTarget;
  const editLink = editTarget ? (
    <RouteLink
      to={{ name: 'formation', mode: 'arena', contentId: editTarget.id }}
      testId="arena-edit-team"
      className={cx('st-btn ar-edit', c.empty ? 'btn--primary' : 'st-btn--sm')}
    >
      <Icon name="play" />
      {c.empty ? t('arena.team.editFirst') : t('arena.team.edit')}
    </RouteLink>
  ) : null;
  const bySlot = new Map<Slot, ArenaTeamUnit>(c.myTeam.map((u) => [u.slot, u]));
  const slots: readonly Slot[] = [0, 1, 2, 3, 4, 5];
  return (
    <aside className="ar-side" aria-label={t('arena.record.title')}>
      <section className="st-frame st-frame--dark st-frame--sm ar-panel ar-record" data-testid="arena-record" aria-labelledby="ar-record-title">
        <h2 id="ar-record-title" className="st-h2 ar-panel__title">{t('arena.record.title')}</h2>
        <div className="ar-record__body">
          <div className="ar-record__score">
            <span className="dim">{t('arena.record.rating')}</span>
            <span className="st-num-xl ar-record__num num">{formatNumber(arena.rating)}</span>
          </div>
          <ul className="ar-record__wld">
            <li className="is-win"><Icon name="check" size={20} /><span className="dim">{t('arena.record.wins')}</span><b className="num">{formatNumber(arena.wins)}</b></li>
            <li className="is-loss"><Icon name="close" size={20} /><span className="dim">{t('arena.record.losses')}</span><b className="num">{formatNumber(arena.losses)}</b></li>
            <li><Icon name="minus" size={20} /><span className="dim">{t('arena.record.draws')}</span><b className="num">{formatNumber(arena.draws)}</b></li>
          </ul>
        </div>
        <div className="ar-record__extra">
          <span className="st-chip st-chip--brass">
            <Icon name="flag" size={18} />
            <b className="num">
              {me ? t('arena.record.rankValue', { rank: me.rank, total: derived.ladder.length }) : t('arena.record.rankNone')}
            </b>
          </span>
          <span className="st-chip st-chip--info">
            <Icon name="target" size={18} />
            {t('arena.record.winRate')}{' '}
            <b className="num">{t('arena.percent', { n: winRate(arena.wins, arena.losses, arena.draws) })}</b>
          </span>
        </div>
      </section>

      <section className="st-frame st-frame--dark st-frame--sm ar-panel ar-team" data-testid="arena-my-team" aria-labelledby="ar-team-title">
        <h2 id="ar-team-title" className="st-h2 ar-panel__title">{t('arena.team.title')}</h2>
        {c.empty ? (
          <div className="ar-team__empty" data-testid="arena-team-empty">
            <Icon name="user" size={34} />
            <strong>{t('arena.team.empty.title')}</strong>
            <span className="dim">{t('arena.team.empty.text')}</span>
            {editLink}
          </div>
        ) : (
          <>
            <div className="ar-team__chips">
              <span className="st-chip st-chip--info">
                <Icon name={profile.policies.arena} size={18} />
                {t('arena.bot.policyLine', { name: policyName(profile.policies.arena) })}
              </span>
              <span className="st-chip"><Icon name="user" size={18} />{t('arena.team.count', { n: c.myTeam.length, max: c.maxAllyUnits })}</span>
            </div>
            <div className="ar-team__body">
              <div className="ar-mini" role="group" aria-label={t('arena.team.label')}>
                {slots.map((slot) => {
                  const u = bySlot.get(slot);
                  return (
                    <span key={slot} className={cx('ar-mini__cell', u && 'is-filled', rowOf(slot) === 'front' ? 'is-front' : 'is-back')} title={u ? unitName(content, u.defId) : undefined}>
                      {u ? <StageFigure defId={u.defId} w={52} side="ally" tall /> : null}
                    </span>
                  );
                })}
              </div>
              <div className="ar-team__info">
                <span className="ar-power">
                  <span className="ar-power__label"><Icon name="attack" size={18} /> {t('arena.record.power')}</span>
                  <span className="st-num-lg ar-power__value num">{formatNumber(derived.teamPower.arena)}</span>
                </span>
                {editLink}
              </div>
            </div>
          </>
        )}
      </section>

      <section className="st-paper ar-board" data-testid="arena-ladder" aria-labelledby="ar-board-title">
        <h2 id="ar-board-title" className="st-h2 ar-board__title">{t('arena.ladder.title')}</h2>
        <div className="ar-table" role="table" aria-label={t('arena.ladder.caption')}>
          <div role="rowgroup">
            <div role="row" className="ar-table__row ar-table__row--head">
              <span role="columnheader" className="ar-num">{t('arena.ladder.rank')}</span>
              <span role="columnheader">{t('arena.ladder.name')}</span>
              <span role="columnheader" className="ar-num">{t('arena.ladder.rating')}</span>
              <span role="columnheader" className="ar-num">{t('arena.ladder.record')}</span>
            </div>
          </div>
          <div ref={boardRef} role="rowgroup" className="ar-table__body st-scroll st-scroll--fade">
            {rows.map((row) => (
              <div
                key={row.id}
                role="row"
                className={cx('ar-table__row', row.isPlayer && 'is-player')}
                data-testid={`ladder-row-${row.id}`}
                aria-current={row.isPlayer ? 'true' : undefined}
              >
                <span role="cell" className="ar-num num">{row.rank}</span>
                <span role="cell" className="ar-table__name">
                  <span className="ar-table__nametext">{row.nameKey ? t(row.nameKey) : row.name}</span>
                  {row.isPlayer ? (
                    <span className="st-chip st-chip--brass ar-you">{t('arena.ladder.you')}</span>
                  ) : null}
                </span>
                <span role="cell" className="ar-num num">{formatNumber(row.rating)}</span>
                <span role="cell" className="ar-num num">{t('arena.ladder.recordValue', { wins: row.wins, losses: row.losses })}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </aside>
  );
}
