/**
 * Bộ điều khiển DUY NHẤT của màn Hồi kết: báo `endingSeen` một lần khi chiến dịch đã hoàn tất, dựng đoạn truyện
 * (khoá `story.ending.*` hoặc bản dự phòng) và số liệu hành trình. Màn cũ (`EndingScreen`) và cảnh sân khấu
 * (`EndingScene`) dùng chung hook này; hai bên chỉ khác phần VẼ.
 */
import { useEffect, useRef, useState } from 'react';
import { hasKey, t, useContentIndex, useGame, usePending, useProfileView } from '../_shared/platform';
import { errorText, isRetryable, storyParagraphs } from '../_shared/text';
import { journeyStats } from './logic';
import type { JourneyStats } from './logic';
import type { ContentIndex } from '../../../../state/types';

const STORY_PREFIX = 'story.ending';
const FALLBACK_KEYS = ['ending.fallback.1', 'ending.fallback.2'] as const;

export interface EndingModel {
  content: ContentIndex;
  complete: boolean;
  title: string;
  paragraphs: string[];
  stats: JourneyStats;
  cleared: number;
  total: number;
  arenaUnlocked: boolean;
  pending: boolean;
  seenError: string | null;
}

export function useEndingController(): EndingModel {
  const game = useGame();
  const content = useContentIndex();
  const { profile, derived } = useProfileView();
  const pending = usePending('endingSeen');
  const sent = useRef(false);
  const [seenError, setSeenError] = useState<string | null>(null);
  const complete = derived.campaignComplete;
  const seen = profile.endingSeen;

  useEffect(() => {
    if (!complete || seen || sent.current) return;
    sent.current = true;
    // Chỉ gửi lại khi màn mount lại (không lặp vô hạn): lỗi không thử-lại-được thì mở khoá cho lần mount sau.
    void game.commands.endingSeen().then((r) => {
      if (r.ok) {
        setSeenError(null);
      } else if (!isRetryable(r.code)) {
        sent.current = false;
        setSeenError(errorText(r.code));
      }
    });
  }, [complete, seen, game]);

  const title = hasKey(`${STORY_PREFIX}.title`) ? t(`${STORY_PREFIX}.title`) : t('ending.title');
  const story = storyParagraphs(STORY_PREFIX);
  const paragraphs = story.length > 0 ? story : FALLBACK_KEYS.map((key) => t(key));
  const { cleared, total } = derived.campaignProgress;
  return {
    content,
    complete,
    title,
    paragraphs,
    stats: journeyStats(profile),
    cleared,
    total,
    arenaUnlocked: derived.arenaUnlocked,
    pending,
    seenError,
  };
}
