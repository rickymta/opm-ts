import { useState } from 'react';
import type { ReactElement } from 'react';
import type { ArenaBotDef } from '../../../../contracts/content';
import { formatNumber, rewardParts, winRate } from '../_shared/format';
import { DetailSheet } from '../_shared/sheet';
import { arenaLockText } from '../_shared/unlock';
import { useBreakpoint } from '../_shared/useBreakpoint';
import {
  Button,
  EmptyState,
  Icon,
  LinkButton,
  Panel,
  Portrait,
  Stat,
  t,
  useContentIndex,
  useProfileView,
} from '../_shared/platform';
import { policyName, slotPositionText, stageCode, unitName } from '../_shared/text';
import { IconTag, MiniGrid, RewardList, ScreenFrame, cx } from '../_shared/ui';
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
import type { ArenaTeamUnit } from './logic';
import { useArenaController, useArenaLocked } from './useArenaController';
import './ArenaScreen.css';

function noop(): void {
  /* nút khoá: chỉ để tới được lý do */
}

export function ArenaScreen(): ReactElement {
  const { derived } = useProfileView();
  return derived.arenaUnlocked ? <ArenaOpen /> : <ArenaLocked />;
}

function ArenaLocked(): ReactElement {
  const content = useContentIndex();
  const view = useProfileView();
  const { derived } = view;
  const progress = useArenaLocked();
  const next = derived.nextStageId ? content.stages[derived.nextStageId] : undefined;
  return (
    <ScreenFrame name="arena" title={t('arena.title')} subtitle={t('arena.subtitle')}>
      <div className="mt-ar__locked" data-testid="arena-locked">
        <Icon name="lock" size={48} />
        <h2 className="mt-ar__locked-title">{t('arena.locked.title')}</h2>
        <p className="mt-ar__locked-reason">{arenaLockText(content, view)}</p>
        <p className="num" data-testid="arena-locked-progress">
          {t('arena.locked.progress', { cleared: progress.cleared, total: progress.total })}
        </p>
        <LinkButton
          variant="primary"
          size="lg"
          data-testid="arena-locked-next"
          to={next && derived.nextStageId ? { name: 'campaign', stageId: derived.nextStageId } : { name: 'campaign' }}
        >
          {next ? t('arena.locked.next', { code: stageCode(content, next) }) : t('arena.locked.action')}
        </LinkButton>
      </div>
    </ScreenFrame>
  );
}

function ArenaOpen(): ReactElement {
  const { profile, derived, user } = useProfileView();
  const breakpoint = useBreakpoint();
  const mobile = breakpoint === 'mobile';
  const content = useContentIndex();
  const { bots, bot, editTarget, myTeam, empty, maxAllyUnits, rules, setChosenId, onListKey } = useArenaController();
  const balance = content.catalog.balance.arena;
  const [sheetOpen, setSheetOpen] = useState(false);

  const editButton = editTarget ? (
    <LinkButton
      variant={empty ? 'primary' : 'secondary'}
      size={empty ? 'md' : 'sm'}
      data-testid="arena-edit-team"
      to={{ name: 'formation', mode: 'arena', contentId: editTarget.id }}
    >
      {empty ? t('arena.team.editFirst') : t('arena.team.edit')}
    </LinkButton>
  ) : null;

  const choose = (id: string): void => {
    setChosenId(id);
    if (mobile) setSheetOpen(true);
  };

  const top = (
    <>
      <RecordPanel />
      <Panel title={t('arena.team.title')} testId="arena-my-team">
        {empty ? (
          <div data-testid="arena-team-empty">
            <EmptyState icon="user" title={t('arena.team.empty.title')}>
              <div className="mt-stack">
                <span>{t('arena.team.empty.text')}</span>
                {editButton}
              </div>
            </EmptyState>
          </div>
        ) : (
          <div className="mt-ar__myteam">
            <MiniGrid side="ally" rowLabels units={myTeam} label={t('arena.team.label')} />
            <div className="mt-stack">
              <div className="mt-row">
                <IconTag icon={profile.policies.arena} tone="signal">
                  {t('arena.bot.policyLine', { name: policyName(profile.policies.arena) })}
                </IconTag>
                <IconTag icon="user">{t('arena.team.count', { n: myTeam.length, max: balance.maxAllyUnits })}</IconTag>
              </div>
              <Stat icon="attack" label={t('arena.record.power')} value={formatNumber(derived.teamPower.arena)} />
              {editButton}
            </div>
          </div>
        )}
      </Panel>
    </>
  );

  const ladder = (
    <Panel title={t('arena.ladder.title')} testId="arena-ladder">
      <div className="mt-ar__scroll">
        <table className="mt-ar__table">
          <caption className="visually-hidden">{t('arena.ladder.caption')}</caption>
          <thead>
            <tr>
              <th scope="col" className="mt-ar__num">{t('arena.ladder.rank')}</th>
              <th scope="col">{t('arena.ladder.name')}</th>
              <th scope="col" className="mt-ar__num">{t('arena.ladder.rating')}</th>
              <th scope="col" className="mt-ar__num">{t('arena.ladder.record')}</th>
            </tr>
          </thead>
          <tbody>
            {ladderRows(derived.ladder, user.username).map((row) => (
              <tr
                key={row.id}
                className={cx(row.isPlayer && 'is-player')}
                data-testid={`ladder-row-${row.id}`}
                aria-current={row.isPlayer ? 'true' : undefined}
              >
                <td className="mt-ar__num num">{row.rank}</td>
                <td>
                  <span className="mt-ar__name">
                    {row.nameKey ? t(row.nameKey) : row.name}
                    {row.isPlayer ? (
                      <IconTag icon="user" tone="signal">
                        {t('arena.ladder.you')}
                      </IconTag>
                    ) : null}
                  </span>
                </td>
                <td className="mt-ar__num num">{formatNumber(row.rating)}</td>
                <td className="mt-ar__num num">
                  {t('arena.ladder.recordValue', { wins: row.wins, losses: row.losses })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );

  const list = (
    <div className="mt-ar__listcol">
      <p className="mt-faint mt-small">{t('arena.bots.desc', { n: maxAllyUnits })}</p>
      {bots.length === 0 ? (
        <p className="mt-faint">{t('arena.bots.empty')}</p>
      ) : (
        <ul className="mt-ar__list" aria-label={t('arena.list.label')} onKeyDown={onListKey}>
          {bots.map((b) => (
            <li key={b.id}>
              <BotItem bot={b} selected={bot?.id === b.id} onChoose={() => choose(b.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const fightCluster = bot ? <FightCluster bot={bot} myTeam={myTeam} block={mobile} /> : null;

  return (
    <ScreenFrame
      name="arena"
      title={t('arena.title')}
      subtitle={
        <span data-testid="arena-rating-rules">
          {t('arena.rulesSubtitle', {
            win: rules.win,
            loss: rules.loss,
            draw: rules.draw,
          })}
        </span>
      }
    >
      <div className="mt-layout mt-ar__layout">
        {mobile ? (
          <>
            {top}
            {list}
            {ladder}
          </>
        ) : (
          <>
            {list}
            {bot ? (
              <div className="mt-ar__detailcol">
                <Panel as="section" className="mt-ar__detailpanel">
                  <BotDetail bot={bot} showTitle footer={fightCluster} />
                </Panel>
              </div>
            ) : null}
            <div className="mt-ar__aside">
              {top}
              {ladder}
            </div>
          </>
        )}
      </div>
      {mobile && bot ? (
        <DetailSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={t(bot.nameKey)}
          footer={fightCluster}
          testId="arena-bot-sheet"
        >
          <BotDetail bot={bot} showTitle={false} footer={null} />
        </DetailSheet>
      ) : null}
    </ScreenFrame>
  );
}

function RecordPanel(): ReactElement {
  const { profile, derived } = useProfileView();
  const arena = profile.arena;
  const me = playerEntry(derived.ladder);
  return (
    <Panel title={t('arena.record.title')} testId="arena-record">
      <div className="mt-ar__record">
        <div className="mt-ar__score">
          <span className="mt-faint mt-small">{t('arena.record.rating')}</span>
          <span className="mt-ar__score-num num">{formatNumber(arena.rating)}</span>
        </div>
        <div className="mt-ar__wld">
          <Stat icon="check" label={t('arena.record.wins')} value={formatNumber(arena.wins)} />
          <Stat icon="close" label={t('arena.record.losses')} value={formatNumber(arena.losses)} />
          <Stat icon="minus" label={t('arena.record.draws')} value={formatNumber(arena.draws)} />
        </div>
        <div className="mt-ar__extra">
          <Stat
            icon="flag"
            label={t('arena.record.rank')}
            value={me ? t('arena.record.rankValue', { rank: me.rank, total: derived.ladder.length }) : t('arena.record.rankNone')}
          />
          <Stat
            icon="target"
            label={t('arena.record.winRate')}
            value={t('arena.percent', { n: winRate(arena.wins, arena.losses, arena.draws) })}
          />
        </div>
      </div>
    </Panel>
  );
}

/** Mục danh sách băng: chân dung sm + tên + điểm + thành tích + trạng thái + thưởng thắng lần đầu. */
function BotItem(props: { bot: ArenaBotDef; selected: boolean; onChoose: () => void }): ReactElement {
  const { bot, selected } = props;
  const { profile, derived } = useProfileView();
  const standing = botStanding(derived.ladder, bot.id);
  const beaten = isBeaten(profile.arena, bot.id);
  const record = botRecord(profile.arena, bot.id);
  const lead = botTeamUnits(bot)[0];
  const parts = rewardParts(bot.firstWinReward);
  return (
    <button
      type="button"
      className={cx('mt-ar__item', selected && 'is-selected')}
      data-testid={`arena-bot-${bot.id}`}
      data-beaten={beaten ? 'true' : 'false'}
      data-list-item=""
      aria-current={selected ? 'true' : undefined}
      tabIndex={selected ? 0 : -1}
      onClick={props.onChoose}
    >
      <span className="mt-ar__item-portrait">
        {lead ? <Portrait defId={lead.defId} size="sm" side="enemy" /> : <Icon name="skull" size={24} />}
      </span>
      <span className="mt-ar__item-main">
        <span className="mt-ar__item-name">{t(bot.nameKey)}</span>
        <span className="mt-ar__item-sub">
          <span className="num">{t('arena.bot.rating', { n: formatNumber(bot.rating) })}</span>
          <span className="num">{t('arena.item.record', { wins: record.wins, losses: record.losses })}</span>
        </span>
        <span className="mt-ar__item-tags">
          <IconTag icon={beaten ? 'check' : 'flag'} tone={beaten ? 'ok' : 'default'}>
            {beaten ? t('arena.bot.beaten') : t('arena.bot.notBeaten')}
          </IconTag>
          {standing ? (
            <IconTag
              icon={standing.relation === 'above' ? 'chevronUp' : standing.relation === 'below' ? 'chevronDown' : 'flag'}
              tone={standing.relation === 'above' ? 'amber' : 'default'}
              testId={`arena-bot-rank-${bot.id}`}
            >
              {standing.relation === 'above'
                ? t('arena.bot.rankAbove', { rank: standing.rank })
                : standing.relation === 'below'
                  ? t('arena.bot.rankBelow', { rank: standing.rank })
                  : t('arena.bot.rank', { rank: standing.rank })}
            </IconTag>
          ) : null}
        </span>
        {parts.length > 0 ? (
          <span className="mt-ar__item-reward">
            <span className="mt-faint">{t('arena.item.firstWin')}</span>
            {parts.map((part) =>
              part.kind === 'hero' ? (
                <span key={`hero-${part.heroId}`} className="mt-ar__reward-part">
                  <Icon name="user" size={14} />
                </span>
              ) : (
                <span key={part.kind} className="mt-ar__reward-part">
                  <Icon name={part.kind} size={14} />
                  <span className="num">{formatNumber(part.amount)}</span>
                </span>
              ),
            )}
          </span>
        ) : null}
      </span>
      <span className="mt-ar__item-mark" aria-hidden="true">
        {selected ? <Icon name="check" size={16} /> : null}
      </span>
    </button>
  );
}

/** Cụm hành động của băng đang chọn: so sánh sức mạnh + nút chính (hoặc nút vô hiệu khi đội trống). */
function FightCluster(props: { bot: ArenaBotDef; myTeam: readonly ArenaTeamUnit[]; block: boolean }): ReactElement {
  const { bot, myTeam, block } = props;
  const { derived } = useProfileView();
  const label = t('arena.fightNamed', { name: t(bot.nameKey) });
  return (
    <div className="mt-ar__actions">
      <p className="mt-ar__compare num">
        {t('arena.compare', { power: formatNumber(derived.teamPower.arena), rating: formatNumber(bot.rating) })}
      </p>
      {myTeam.length > 0 ? (
        <LinkButton
          variant="primary"
          size="lg"
          block={block}
          data-testid={`arena-fight-${bot.id}`}
          to={{ name: 'formation', mode: 'arena', contentId: bot.id }}
        >
          {label}
        </LinkButton>
      ) : (
        <Button
          variant="secondary"
          size="lg"
          block={block}
          silent
          locked
          reason={t('arena.fight.needTeam')}
          data-testid={`arena-fight-${bot.id}`}
          onClick={noop}
        >
          {label}
        </Button>
      )}
    </div>
  );
}

/** Chi tiết một băng (nội dung cũ của BotCard, bỏ phần đầu thẻ đã lên danh sách). */
function BotDetail(props: { bot: ArenaBotDef; showTitle: boolean; footer: ReactElement | null }): ReactElement {
  const { bot } = props;
  const content = useContentIndex();
  const { profile } = useProfileView();
  const beaten = isBeaten(profile.arena, bot.id);
  const claimed = firstWinClaimed(profile.claimedTx, bot.id);
  const record = botRecord(profile.arena, bot.id);
  const team = botTeamUnits(bot);
  const name = t(bot.nameKey);
  const gap = ratingGap(bot.rating, profile.arena.rating);

  return (
    <article className="mt-ar__detail" data-testid={`arena-bot-detail-${bot.id}`}>
      {props.showTitle ? (
        <div className="mt-row mt-row--between">
          <h2 className="mt-ar__bot-name">{name}</h2>
          <IconTag icon={beaten ? 'check' : 'flag'} tone={beaten ? 'ok' : 'default'}>
            {beaten ? t('arena.bot.beaten') : t('arena.bot.notBeaten')}
          </IconTag>
        </div>
      ) : (
        <div className="mt-row">
          <IconTag icon={beaten ? 'check' : 'flag'} tone={beaten ? 'ok' : 'default'}>
            {beaten ? t('arena.bot.beaten') : t('arena.bot.notBeaten')}
          </IconTag>
        </div>
      )}
      <p className="mt-ar__style">
        <span className="mt-faint">{t('arena.bot.styleLabel')} </span>
        {t(bot.styleKey)}
      </p>
      <div className="mt-row">
        <IconTag icon="star">{t('arena.bot.rating', { n: formatNumber(bot.rating) })}</IconTag>
        <IconTag icon={bot.policy} tone="signal">
          {t('arena.bot.policyLine', { name: policyName(bot.policy) })}
        </IconTag>
      </div>
      <div className="mt-ar__team">
        <MiniGrid side="enemy" rowLabels units={team} label={t('arena.bot.teamLabel', { name })} />
        <ul className="mt-ar__roster" aria-label={t('arena.bot.team')}>
          {team.map((m) => (
            <li key={m.slot}>
              <LinkButton variant="ghost" size="sm" className="mt-ar__member" to={{ name: 'hero', heroId: m.defId }}>
                {unitName(content, m.defId)}
              </LinkButton>{' '}
              <span className="mt-faint">
                {t('arena.bot.rosterRest', {
                  level: t('common.levelShort', { level: m.level }),
                  position: slotPositionText(m.slot),
                })}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-ar__rewards">
        <span className="mt-faint mt-small">{t('arena.bot.firstWin')}</span>
        <div className="mt-row">
          <RewardList reward={bot.firstWinReward} />
          {claimed ? (
            <IconTag icon="check" tone="ok">
              {t('arena.bot.claimed')}
            </IconTag>
          ) : null}
        </div>
        <span className="mt-faint mt-small">
          {t('arena.bot.repeatLine', { n: formatNumber(content.catalog.balance.arena.repeatWinMaterials) })}
        </span>
      </div>
      <p className="mt-small">
        <span className="mt-faint">{t('arena.bot.versus')} </span>
        {t('arena.bot.versusValue', { wins: record.wins, losses: record.losses, draws: record.draws })}
      </p>
      <p className="mt-ar__hint">
        <Icon name={gap.kind === 'above' ? 'warning' : 'info'} size={14} />{' '}
        {t(`arena.hint.${gap.kind}`, { n: formatNumber(gap.points) })}
      </p>
      {props.footer}
    </article>
  );
}
