/**
 * ĐIỂM NỐI DUY NHẤT của các màn meta với nền tảng client (`src/state`, `src/app`, `src/ui/art`,
 * `src/ui/components`, `src/audio`, `src/i18n`). Các màn chỉ import nền tảng qua tệp này — nền
 * tảng đổi đường dẫn/tên thì sửa một chỗ.
 */
export {
  useGame,
  useStore,
  useAuth,
  useContentIndex,
  useProfileView,
  usePrefs,
  useBattle,
  usePending,
  useMentorId,
} from '../../../../state/hooks';
export { mentorIdFor, MENTOR_IDS } from '../../../../state/mentor';
export type { MentorId } from '../../../../state/mentor';
export { navigate, useRoute, formatRoute } from '../../../../app/router';
export { Portrait } from '../../../art/Portrait';
export { GameMark } from '../../../art/Backdrop';
export { Icon } from '../../../art/Icon';
export type { IconName } from '../../../art/Icon';
export { audio } from '../../../../audio';
export { t, hasKey, allKeys, getLocale, setLocale } from '../../../../i18n';
export type { LocaleId } from '../../../../i18n';
export {
  Button,
  LinkButton,
  IconButton,
  Dialog,
  ConfirmDialog,
  BottomSheet,
  Panel,
  SectionTitle,
  Tag,
  RoleBadge,
  ResourceChip,
  Meter,
  Stat,
  EmptyState,
  InlineError,
  SlotGrid,
  GridGroup,
  UnitChip,
  Spinner,
} from '../../../components';
export { IconTag as PlatformIconTag } from '../../../components';
export type { SlotCellState, ButtonVariant, TagTone, NoticeTone } from '../../../components';

export type { Route } from '../../../../app/route';
export type {
  AuthState,
  BattleState,
  CommandName,
  CommandResult,
  ContentIndex,
  Game,
  PrefsState,
} from '../../../../state/types';
export type { ClientErrorCode, FormationKind } from '../../../../api/transport';
