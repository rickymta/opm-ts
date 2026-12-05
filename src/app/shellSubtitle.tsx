import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from 'react';

export interface ShellSubtitleCtx {
  subtitle: string | null;
  setSubtitle: Dispatch<SetStateAction<string | null>>;
}

export const ShellSubtitleContext = createContext<ShellSubtitleCtx | null>(null);

/** Đặt phụ đề trên thanh trên cùng khi màn đang mount; xoá khi unmount. */
export function useShellSubtitle(text: string | null): void {
  const ctx = useContext(ShellSubtitleContext);
  const setSubtitle = ctx?.setSubtitle;
  useEffect(() => {
    if (!setSubtitle) return;
    setSubtitle(text);
    return () => setSubtitle(null);
  }, [setSubtitle, text]);
}
