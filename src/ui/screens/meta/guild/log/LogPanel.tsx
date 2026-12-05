/**
 * Tab NHẬT KÝ (`#/guild/log`, `guild-panel-log`): hai đường vẽ — `LogScene` (cảnh sân khấu) và `LogScreen` (màn đáp ứng) —
 * dùng chung `useLogController`. `panels.ts` chỉ tra tệp này; hai panel KHÔNG nhận props. Tab này KHÔNG có nút chính.
 */
import type { ReactElement } from 'react';
import { LogScene } from './LogScene';
import { LogScreen } from './LogScreen';

export function LogScenePanel(): ReactElement {
  return <LogScene />;
}

export function LogScreenPanel(): ReactElement {
  return <LogScreen />;
}
