import { useEffect, useId, useState } from 'react';
import type { ReactElement } from 'react';
import { SceneHudMute, SceneHudSettings, StagePill, StageTabPanel, StageTabs, StageTile } from '../../../stage';
import { preselectContractsTab } from '../contracts/useContractsController';
import { formatNumber } from '../_shared/format';
import { Icon, t, useMentorId } from '../_shared/platform';
import type { ContentIndex } from '../../../../state/types';
import type { ProfileView } from '../../../../contracts/api';
import { resourceName, stageCode } from '../_shared/text';
import { cx } from '../_shared/ui';
import { formationEditRoute, formationUnits, levelUpReadyCount, openChallengeIds, zoneSummaries } from './logic';
import type { HubObjective } from './logic';
import { ObjectiveBody, ObjectiveLookProvider, ProgressBody, SHORTCUTS, shortcutStatus, useHubModel } from './HubScreen';
import { HubWorld } from './HubWorld';
import { HarborPromenade } from './HarborPromenade';
import { CharacterFace, CharacterPickerDialog } from './CharacterPicker';
import { useLobbyCharacter } from './useLobbyCharacter';
import './HubScene.css';

type PanelTab = 'quest' | 'progress';

/** Một dòng tóm tắt nhiệm vụ chính cho dải người dẫn đường (dùng lại chữ có sẵn của màn cũ). */
function objectiveSummary(objective: HubObjective | null, content: ContentIndex): string {
  if (!objective) return t('hub.next.idle');
  switch (objective.kind) {
    case 'battle':
      return t('hub.battle.title');
    case 'faction':
      return t('hub.faction.title');
    case 'tutorial':
      return t(`hub.card.${objective.card.step}.title`);
    case 'stage': {
      const stage = content.stages[objective.stageId];
      return stage
        ? t('hub.other.stage', { code: stageCode(content, stage), name: t(stage.nameKey) })
        : t('hub.progress.nextUnknown');
    }
    case 'ending':
      return t('hub.next.endingTitle');
    case 'suggestion':
      return objective.suggestion.kind === 'challenges' ? t('hub.next.challengesAction') : t('hub.next.arenaAction');
  }
}

/** Nối các đoạn mô tả bằng khoá i18n (không ghép chuỗi tay). */
function joinNotes(parts: string[]): string {
  return parts.reduce((acc, part) => (acc ? t('hub.stage.join', { a: acc, b: part }) : part), '');
}

/** Mô tả ẩn thị giác cho ô (huy hiệu aria-hidden đưa thông tin vào đây qua aria-describedby). */
function TileNote({ id, children }: { id: string; children: string }): ReactElement {
  return <span id={id} className="visually-hidden">{children}</span>;
}

const PERSONAL_KEY = 'bsb.hub.personal';

function readPersonalOpen(): boolean {
  try {
    return window.sessionStorage.getItem(PERSONAL_KEY) !== 'closed';
  } catch {
    return true;
  }
}

function writePersonalOpen(open: boolean): void {
  try {
    window.sessionStorage.setItem(PERSONAL_KEY, open ? 'open' : 'closed');
  } catch {
    /* sessionStorage bị chặn: chỉ mất việc nhớ trạng thái */
  }
}

/** Cảnh sảnh (Bến cảng) trong sân khấu: thế giới Foosha ở lớp nền, HUD neo theo mép sân khấu. */
export function HubScene(): ReactElement {
  const { view, content, main, primaryObjective, otherObjectives, announce } = useHubModel();
  const mentorId = useMentorId();
  const { character, choose } = useLobbyCharacter();
  const [pickerOpen, setPickerOpen] = useState(false);
  const { profile, derived } = view;

  const [tab, setTab] = useState<PanelTab>('quest');
  const [collapsed, setCollapsed] = useState(false);
  const [personalOpen, setPersonalOpen] = useState(readPersonalOpen);
  useEffect(() => writePersonalOpen(personalOpen), [personalOpen]);
  const panelId = useId();

  const zones = zoneSummaries(content, view);
  const units = formationUnits(profile.formations.campaign, profile.roster);
  const maxUnits = content.catalog.balance.campaign.maxAllyUnits;
  const progress = derived.campaignProgress;
  const formationNote = t('hub.formation.count', { n: units.length, max: maxUnits });
  const voyageNote = t('hub.stage.voyageTitle', { cleared: progress.cleared, total: progress.total });
  const summary = objectiveSummary(primaryObjective, content);
  const mentorName = t(`mentor.${mentorId}.name`);
  const hasTutorial = [primaryObjective, ...otherObjectives].some((entry) => entry?.kind === 'tutorial');

  const openTab = (next: PanelTab): void => {
    setTab(next);
    setCollapsed(false);
  };

  const tabs = [
    { id: 'quest', label: t('hub.stage.tabQuest') },
    { id: 'progress', label: t('hub.stage.tabProgress') },
  ] as const;

  return (
    <div className="hub-scene" data-testid="screen-hub">
      <p className="visually-hidden" role="status">
        {announce ? t('hub.next.updated') : ''}
      </p>

      {/* Lớp HUD (đứng trước trong DOM để Tab đi qua nhiệm vụ / lối vào trước, điều khiển nhân vật cuối cùng). */}
      <div className="hub-scene__hud">
        {/* 1. Thẻ người chơi (trên trái) */}
        <div className="hub-scene__player" role="group" aria-label={t('hub.stage.player')}>
          <div className="hub-scene__avatar">
            <button
              type="button"
              className="hub-scene__avatar-btn"
              aria-haspopup="dialog"
              aria-expanded={pickerOpen}
              aria-label={t('hub.stage.character.change', { name: character.name })}
              title={t('hub.stage.character.change', { name: character.name })}
              data-testid="hub-avatar"
              onClick={() => setPickerOpen(true)}
            >
              <CharacterFace character={character} className="hub-scene__face" />
              <span className="hub-scene__swap" aria-hidden="true"><Icon name="swap" size={18} /></span>
            </button>
            <span
              className="hub-scene__cleared"
              role="img"
              aria-label={t('hub.stage.cleared', { n: progress.cleared })}
            >
              {progress.cleared}
            </span>
          </div>
          <div className="hub-scene__who">
            <p className="hub-scene__username st-outline" title={view.user.username}>{view.user.username}</p>
            <p className="hub-scene__power" role="group" aria-label={t('hub.power.campaign')}>
              <Icon name="attack" size={26} />
              <span className="num">{formatNumber(derived.teamPower.campaign)}</span>
            </p>
            <p className="hub-scene__info st-outline">
              {profile.faction ? t('hub.stage.join', { a: t(`faction.${profile.faction}.name`), b: t('hub.harbor.foosha') }) : t('hub.harbor.foosha')}
            </p>
          </div>
        </div>

        {/* 2. Tài nguyên + dải chào (trên phải) */}
        <ul className="hub-scene__pills" aria-label={t('hub.resources.mobile')}>
          <li>
            <StagePill
              icon="materials"
              label={resourceName('materials')}
              value={formatNumber(profile.resources.materials)}
              title={t('hub.resource.materials')}
              testId="res-materials"
            />
          </li>
          <li>
            <StagePill
              icon="tokens"
              label={resourceName('tokens')}
              value={formatNumber(profile.resources.tokens)}
              title={t('hub.resource.tokens')}
              testId="res-tokens"
            />
          </li>
          <li>
            <StagePill
              icon="arena"
              label={t('hub.power.arena')}
              value={formatNumber(derived.teamPower.arena)}
              testId="hub-power-arena"
            />
          </li>
        </ul>
        <div className="hub-scene__location">
          <h1 className="st-plate hub-scene__plate">{t('hub.harbor.foosha')}</h1>
          <span className="st-chip st-chip--brass">{t('hub.harbor.region')}</span>
        </div>

        {/* 6. Bảng nhiệm vụ / hải trình */}
        <section
          className={cx('hub-scene__panel st-frame st-frame--dark st-frame--sm', collapsed && 'is-collapsed')}
          aria-label={t('hub.stage.panel')}
        >
          <div className="hub-scene__panel-head">
            {collapsed ? (
              <span className="hub-scene__panel-title st-h2">
                {tabs.find((entry) => entry.id === tab)?.label}
              </span>
            ) : (
              <StageTabs
                tabs={tabs}
                value={tab}
                onChange={(id) => setTab(id as PanelTab)}
                label={t('hub.stage.panel')}
                idBase={panelId}
              />
            )}
            <button
              type="button"
              className="st-btn st-btn--sm hub-scene__collapse"
              aria-expanded={!collapsed}
              aria-label={collapsed ? t('hub.stage.expand') : t('hub.stage.collapse')}
              title={collapsed ? t('hub.stage.expand') : t('hub.stage.collapse')}
              onClick={() => setCollapsed((value) => !value)}
            >
              <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={28} />
            </button>
          </div>

          <ObjectiveLookProvider value="stage">
            <StageTabPanel
              idBase={panelId}
              id="quest"
              value={collapsed ? '' : tab}
              className="hub-scene__body st-scroll"
              testId="hub-next-objective"
            >
              <h2 className="visually-hidden">{t('hub.next.title')}</h2>
              <ObjectiveBody
                primary={primaryObjective}
                others={otherObjectives}
                content={content}
                view={view}
                announce={false}
                showTitle={false}
                status={false}
              />
            </StageTabPanel>
            <StageTabPanel
              idBase={panelId}
              id="progress"
              value={collapsed ? '' : tab}
              className="hub-scene__body st-scroll"
              testId="hub-progress"
            >
              <h2 className="visually-hidden">{t('hub.progress.title')}</h2>
              <ProgressBody view={view} content={content} zones={zones} main={main} endingReview={false} />
            </StageTabPanel>
          </ObjectiveLookProvider>
        </section>

        {/* Huy chương hải trình (dưới thẻ người chơi): mở tab Hải trình */}
        <button
          type="button"
          className="hub-scene__medal"
          aria-expanded={!collapsed && tab === 'progress'}
          aria-controls={`${panelId}-panel-progress`}
          aria-describedby={`${panelId}-voyage-note`}
          title={voyageNote}
          data-testid="hub-voyage"
          onClick={() => openTab('progress')}
        >
          <span className="hub-scene__medal-count" aria-hidden="true">
            <b className="num">{progress.cleared}</b>
            <i>/{progress.total}</i>
          </span>
          <span className="hub-scene__medal-label st-outline">{t('hub.stage.voyage')}</span>
        </button>
        <TileNote id={`${panelId}-voyage-note`}>{voyageNote}</TileNote>

        {/* 2b. Hàng hoạt động (dưới dải chào) */}
        <ul className="hub-scene__activities">
          <li>
            <ActivityChallenges view={view} />
          </li>
          {main.kind === 'ending' && main.seen ? (
            <li>
              <StageTile icon="book" label={t('hub.ending.review')} to={{ name: 'ending' }} testId="hub-ending-review" />
            </li>
          ) : null}
          {hasTutorial ? (
            <li>
              <StageTile
                icon="star"
                label={t('hub.stage.tutorial')}
                dot
                title={summary}
                onClick={() => openTab('quest')}
                testId="hub-activity-tutorial"
              />
            </li>
          ) : null}
        </ul>
      </div>

      {/* Thế giới: toà nhà (Tab theo thứ tự trái → phải), rồi hàng cá nhân / tiện ích, rồi điều khiển nhân vật */}
      <div className="hub-scene__world">
        <HarborPromenade
          destinations={SHORTCUTS}
          character={character}
          variant="stage"
          world={<HubWorld view={view} content={content} />}
          after={(
            <>
              {/* 4. Chức năng cá nhân (dưới phải) */}
              <nav className={cx('hub-scene__personal st-panel', !personalOpen && 'is-folded')} aria-label={t('hub.shortcuts.title')}>
                <ul>
                  <li>
                    <StageTile
                      icon="quest"
                      label={t('hub.stage.tabQuest')}
                      title={summary}
                      onClick={() => openTab('quest')}
                      testId="hub-personal-quest"
                    />
                  </li>
                  <li>
                    <StageTile
                      icon="swap"
                      label={t('hub.formation.edit')}
                      to={formationEditRoute(view)}
                      badge={<span aria-hidden="true">{`${units.length}/${maxUnits}`}</span>}
                      title={formationNote}
                      aria-describedby={`${panelId}-formation-note`}
                      data-destination="formation"
                      testId="hub-shortcut-formation"
                    />
                    <TileNote id={`${panelId}-formation-note`}>{formationNote}</TileNote>
                  </li>
                  <RosterTile view={view} content={content} />
                  <CampaignTile view={view} content={content} />
                </ul>
              </nav>
              <button
                type="button"
                className="st-btn hub-scene__fold"
                aria-expanded={personalOpen}
                aria-label={personalOpen ? t('hub.stage.personalCollapse') : t('hub.stage.personalExpand')}
                title={personalOpen ? t('hub.stage.personalCollapse') : t('hub.stage.personalExpand')}
                data-testid="hub-personal-fold"
                onClick={() => setPersonalOpen((value) => !value)}
              >
                <Icon name={personalOpen ? 'chevronRight' : 'chevronLeft'} size={28} />
              </button>

              {/* 5. Góc dưới trái: ô tiện ích + dải người dẫn đường */}
              <div className="hub-scene__utility" role="group" aria-label={t('hub.stage.utility')}>
                <SceneHudMute />
                <SceneHudSettings />
              </div>
              <button
                type="button"
                className="hub-scene__mentor"
                aria-label={t('hub.stage.mentorStrip', { text: t('hub.stage.mentorLine', { name: mentorName, text: summary }) })}
                onClick={() => openTab('quest')}
              >
                <span className="hub-scene__mentor-text">
                  <span className="hub-scene__mentor-name st-outline">{mentorName}</span>
                  <span className="hub-scene__mentor-line" aria-hidden="true">{summary}</span>
                </span>
                <Icon name="chevronUp" size={26} className="hub-scene__mentor-chev" />
              </button>
            </>
          )}
        />
      </div>
      <CharacterPickerDialog open={pickerOpen} onClose={() => setPickerOpen(false)} current={character} onChoose={choose} />
    </div>
  );
}

function ActivityChallenges({ view }: { view: ProfileView }): ReactElement {
  const challenges = openChallengeIds(view).length;
  const note = challenges > 0 ? t('hub.shortcut.challengesOpen', { n: challenges }) : t('hub.stage.challenges');
  return (
    <StageTile
      icon="flag"
      label={t('hub.stage.challenges')}
      to={{ name: 'contracts' }}
      onClick={() => preselectContractsTab('challenges')}
      badge={challenges > 0 ? <span aria-hidden="true">{challenges}</span> : undefined}
      title={note}
      data-destination="challenges"
      testId="hub-activity-challenges"
    />
  );
}

function RosterTile({ view, content }: { view: ProfileView; content: ContentIndex }): ReactElement {
  const ready = levelUpReadyCount(view);
  const status = shortcutStatus('roster', content, view);
  const full = joinNotes(ready > 0 ? [status, t('hub.shortcut.rosterReady', { n: ready })] : [status]);
  const noteId = useId();
  return (
    <li>
      <StageTile
        icon="roster"
        label={t('hub.shortcut.roster')}
        to={{ name: 'roster' }}
        badge={ready > 0 ? (
          <span data-testid="hub-shortcut-roster-badge" aria-hidden="true">+{ready}</span>
        ) : undefined}
        title={full}
        aria-describedby={noteId}
        data-destination="roster"
        testId="hub-shortcut-roster"
      />
      <TileNote id={noteId}>{full}</TileNote>
    </li>
  );
}

function CampaignTile({ view, content }: { view: ProfileView; content: ContentIndex }): ReactElement {
  const nextStage = view.derived.nextStageId ? content.stages[view.derived.nextStageId] : undefined;
  const note = shortcutStatus('campaign', content, view);
  const noteId = useId();
  return (
    <li>
      <StageTile
        icon="campaign"
        size="lg"
        label={t('hub.shortcut.campaign')}
        to={{ name: 'campaign' }}
        bubble={nextStage ? <span aria-hidden="true">{stageCode(content, nextStage)}</span> : undefined}
        title={note}
        aria-describedby={noteId}
        data-destination="campaign"
        testId="hub-shortcut-campaign"
      />
      <TileNote id={noteId}>{note}</TileNote>
    </li>
  );
}
