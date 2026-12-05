import { useProfileView } from '../state/hooks';

export interface ResourceChipValues {
  materials: number;
  tokens: number;
}

/** Giá trị hai tài nguyên hiển thị trên thanh trên (Shell) và khung cảnh (SceneFrame). */
export function useResourceChips(): ResourceChipValues {
  const { profile } = useProfileView();
  return { materials: profile.resources.materials, tokens: profile.resources.tokens };
}
