/**
 * Tab THÀNH VIÊN (`#/guild/members`, `guild-panel-members`): hai đường vẽ — `MembersScene` (cảnh sân khấu) và `MembersScreen`
 * (màn đáp ứng) — dùng chung `useMembersController`. `panels.ts` chỉ tra tệp này; hai panel KHÔNG nhận props.
 */
import type { ReactElement } from 'react';
import { MembersScene } from './MembersScene';
import { MembersScreen } from './MembersScreen';

export function MembersScenePanel(): ReactElement {
  return <MembersScene />;
}

export function MembersScreenPanel(): ReactElement {
  return <MembersScreen />;
}
