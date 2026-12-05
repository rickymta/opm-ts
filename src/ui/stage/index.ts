export { Stage, type StageProps } from './Stage';
export { useStageMode, STAGE_QUERY } from './useStageMode';
export {
  StageTile, StagePill, StageTitle, StageRoundButton, StageCta, StageSwitch,
  type StageTileProps, type StagePillProps, type StageTitleProps, type StageRoundButtonProps, type StageCtaProps, type StageSwitchProps,
} from './kit';
export { useStageMetrics, computeStageMetrics, type StageMetrics } from './useStageMetrics';
export { StagePage, type StagePageProps } from './StagePage';
export { useInStagePage, stagePageOf, resetStagePageScroll } from './pageContext';
export { StageBackdrop, type BackdropKind, type BackdropTone, type StageBackdropProps } from './StageBackdrop';
export { SceneFrame, SCENE_HEADER_H, type SceneFrameProps } from './SceneFrame';
export { SceneHud, SceneHudMute, SceneHudSettings, SceneHudHome, SceneHudBack, type SceneHudProps } from './SceneHud';
export { useScrollFade } from './useScrollFade';
export {
  StageTabs, StageTabPanel, stageTabIds, StagePopover, StageBadge, StageRoleBadge, StageLockPlate, StageFigure,
  type StageTabItem, type StageTabsProps, type StageTabPanelProps, type StagePopoverProps, type StagePopoverTriggerProps,
  type StageBadgeProps, type StageRoleBadgeProps, type StageLockPlateProps, type StageFigureProps,
} from './kitExtra';
