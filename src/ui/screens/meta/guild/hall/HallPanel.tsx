/**
 * Tab SẢNH BANG (`#/guild/hall`, `guild-panel-hall`): hai đường vẽ — `HallScene` (cảnh sân khấu) và `HallScreen` (màn đáp ứng) —
 * dùng chung `useHallTabController`. `panels.ts` chỉ tra tệp này; hai panel KHÔNG nhận props.
 */
import type { ReactElement } from 'react';
import { HallScene } from './HallScene';
import { HallScreen } from './HallScreen';

export function HallScenePanel(): ReactElement {
  return <HallScene />;
}

export function HallScreenPanel(): ReactElement {
  return <HallScreen />;
}
