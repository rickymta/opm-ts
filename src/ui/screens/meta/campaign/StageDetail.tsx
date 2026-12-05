import type { ReactElement } from 'react';
import type { StageDef } from '../../../../contracts/content';
import {
  Button,
  Icon,
  LinkButton,
  Portrait,
  RoleBadge,
  t,
} from '../_shared/platform';
import { policyName, slotPositionText, stageCode, unitName } from '../_shared/text';
import { DetailSheet } from '../_shared/sheet';
import { IconTag, MiniGrid, RewardList, cx } from '../_shared/ui';
import { useBreakpoint } from '../_shared/useBreakpoint';
import { lockReasonText } from '../_shared/unlock';
import { formatDecimal, nodeIcon, waveUnits } from './logic';
import { useStageDetailModel } from './useCampaignController';

const STATE_TONE = { locked: 'default', open: 'signal', cleared: 'ok' } as const;

export function StageDetail({ stage }: { stage: StageDef }): ReactElement {
  const breakpoint = useBreakpoint();
  const inSheet = breakpoint === 'mobile';
  // Đổi màn (≥ 768): chuyển focus tới tiêu đề chi tiết. Ở mobile bảng trượt tự hiện và tự lo focus.
  const {
    content,
    profile,
    state,
    code,
    clears,
    progress,
    boss,
    summonIds,
    lockReason,
    lockTarget,
    lockTargetDef,
    team,
    firstClaimed,
    titleRef,
    lockId,
    closeDetail,
    onKeyDown,
  } = useStageDetailModel(stage, !inSheet);

  const bodyNode = (
    <div className="mt-stack">
        <div className="mt-row">
          <IconTag icon={nodeIcon(state, false)} tone={STATE_TONE[state]}>
            {t(`campaign.stage.state.${state}`)}
          </IconTag>
          {stage.isBoss ? (
            <IconTag icon="skull" tone="amber">
              {t('common.boss')}
            </IconTag>
          ) : null}
        </div>

        <p>{t(stage.briefingKey)}</p>
        <ul className="mt-camp__facts">
          <li>
            <span className="mt-faint">{t('campaign.detail.archetype', { value: t(stage.archetypeKey) })}</span>
          </li>
          <li>{t('common.recommendedLevel', { level: stage.recommendedLevel })}</li>
          {stage.enemyPolicy ? (
            <li>
              <span className="mt-faint">{t('campaign.detail.policy', { value: policyName(stage.enemyPolicy) })}</span>
            </li>
          ) : null}
        </ul>

        <section className="mt-stack" aria-labelledby={`${lockId}-waves`}>
          <h3 id={`${lockId}-waves`} className="mt-camp__sub">
            {t('campaign.detail.waves')}
          </h3>
          {stage.waves.map((wave, i) => (
            <div key={i} className="mt-camp__wave">
              <p className="mt-camp__wavelabel">{t('common.wave', { n: i + 1 })}</p>
              <MiniGrid
                side="enemy"
                label={t('common.wave', { n: i + 1 })}
                units={waveUnits(wave, content.enemies)}
                rowLabels
              />
              <ul className="mt-camp__enemies">
                {wave.map((p) => {
                  const enemy = content.enemies[p.enemyId];
                  return (
                    <li key={`${p.slot}-${p.enemyId}`}>
                      <span className="mt-camp__ename">{unitName(content, p.enemyId)}</span>
                      <span className="num mt-faint">{t('common.levelShort', { level: p.level })}</span>
                      <span className="mt-faint">{slotPositionText(p.slot)}</span>
                      {enemy ? <RoleBadge role={enemy.role} /> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {summonIds.length > 0 ? (
            <p className="mt-small mt-faint">
              {t('campaign.detail.summons', { names: summonIds.map((id) => unitName(content, id)).join(t('campaign.list.sep')) })}
            </p>
          ) : null}
        </section>

        {boss ? (
          <section className="mt-camp__boss" data-testid="stage-boss" aria-labelledby={`${lockId}-boss`}>
            <h3 id={`${lockId}-boss`} className="mt-camp__sub">
              {t('campaign.detail.boss')}
            </h3>
            <div className="mt-camp__bosshead">
              <Portrait defId={boss.id} size="lg" boss />
              <div className="mt-stack">
                <strong>{unitName(content, boss.id)}</strong>
                <p>{t(boss.descKey)}</p>
              </div>
            </div>
            {boss.patternKey ? (
              <div className="mt-camp__tip mt-camp__tip--amber" data-testid="stage-boss-pattern">
                <h4>
                  <Icon name="warning" size={16} />
                  {t('campaign.detail.pattern')}
                </h4>
                <p>{t(boss.patternKey)}</p>
              </div>
            ) : null}
            {boss.counterKey ? (
              <div className="mt-camp__tip mt-camp__tip--ok" data-testid="stage-boss-counter">
                <h4>
                  <Icon name="shield" size={16} />
                  {t('campaign.detail.counter')}
                </h4>
                <p>{t(boss.counterKey)}</p>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="mt-stack" aria-labelledby={`${lockId}-rewards`}>
          <h3 id={`${lockId}-rewards`} className="mt-camp__sub">
            {t('campaign.detail.replayRewards')}
          </h3>
          <RewardList reward={stage.replayReward} />
        </section>

        <section className="mt-stack" aria-labelledby={`${lockId}-stats`}>
          <h3 id={`${lockId}-stats`} className="mt-camp__sub">
            {t('campaign.detail.stats')}
          </h3>
          <ul className="mt-camp__facts">
            <li>{t('campaign.detail.clears', { n: clears })}</li>
            {clears > 0 && progress ? <li>{t('campaign.detail.bestRounds', { n: progress.bestRounds })}</li> : null}
          </ul>
        </section>
    </div>
  );

  const footNode = (
    <div className="mt-camp__foot">
        <div className="mt-camp__team" data-testid="stage-team-check" data-status={team.status}>
          {team.status === 'empty' ? (
            <>
              <p>{t('campaign.team.empty')}</p>
              <LinkButton
                to={{ name: 'formation', mode: 'stage', contentId: stage.id }}
                variant="secondary"
                size="sm"
                icon="swap"
              >
                {t('campaign.team.setup')}
              </LinkButton>
            </>
          ) : (
            <>
              <p>
                {t('campaign.team.check', {
                  max: team.max,
                  avg: formatDecimal(team.avg),
                  rec: stage.recommendedLevel,
                })}
              </p>
              {team.status === 'below' ? (
                <div className="mt-row">
                  <IconTag icon="warning" tone="amber">
                    {t('campaign.team.below')}
                  </IconTag>
                  <LinkButton to={{ name: 'roster' }} variant="secondary" size="sm" icon="roster">
                    {t('campaign.team.levelUp')}
                  </LinkButton>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="mt-camp__reward">
          <div className="mt-row">
            <span className="mt-faint">{t('common.firstClear')}</span>
            {firstClaimed ? (
              <IconTag icon="check" tone="ok">
                {t('campaign.detail.claimed')}
              </IconTag>
            ) : null}
          </div>
          <RewardList reward={stage.firstClearReward} />
        </div>

        {state === 'locked' ? (
          <>
            <Button
              variant="primary"
              size="lg"
              block
              aria-disabled="true"
              silent
              data-testid="stage-deploy"
              aria-describedby={lockId}
              icon="lock"
              onClick={(event) => event.preventDefault()}
            >
              {t('campaign.detail.deploy')}
            </Button>
            <p id={lockId} className="mt-camp__why" data-testid="stage-lock-reason">
              {lockReason ? lockReasonText(lockReason, content) : t('meta.unlock.generic')}
            </p>
            {lockTarget && lockTargetDef ? (
              <div>
                <LinkButton
                  to={{ name: 'campaign', stageId: lockTarget }}
                  variant="secondary"
                  size="sm"
                  icon="forward"
                  data-testid="stage-lock-goto"
                >
                  {t('campaign.lock.goto', { code: stageCode(content, lockTargetDef) })}
                </LinkButton>
              </div>
            ) : null}
          </>
        ) : (
          <LinkButton
            variant="primary"
            size="lg"
            block
            icon="play"
            to={{ name: 'formation', mode: 'stage', contentId: stage.id }}
            data-testid="stage-deploy"
          >
            {t('campaign.detail.deploy')}
          </LinkButton>
        )}
    </div>
  );

  const titleText = `${code} ${t(stage.nameKey)}`;

  if (inSheet) {
    return (
      <DetailSheet open onClose={closeDetail} title={titleText} footer={footNode} testId="stage-detail">
        {bodyNode}
      </DetailSheet>
    );
  }

  return (
    <section
      className={cx('mt-camp__detail', stage.isBoss && 'is-boss')}
      data-testid="stage-detail"
      aria-labelledby={`${lockId}-title`}
      onKeyDown={onKeyDown}
    >
      <header className="mt-camp__dhead">
        <h2 id={`${lockId}-title`} ref={titleRef} tabIndex={-1} className="mt-camp__dtitle">
          <span className="num">{code}</span> {t(stage.nameKey)}
        </h2>
        <Button variant="ghost" size="sm" icon="close" onClick={closeDetail}>
          {t('campaign.detail.close')}
        </Button>
      </header>
      <div className="mt-camp__dbody">{bodyNode}</div>
      <footer className="mt-camp__dfoot">{footNode}</footer>
    </section>
  );
}
