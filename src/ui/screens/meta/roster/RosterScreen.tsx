import type { ReactElement } from 'react';
import { LinkButton, t, useProfileView } from '../_shared/platform';
import { Notice } from '../_shared/ui';
import { RosterFrame } from './RosterFrame';

/**
 * `#/roster` — danh sách thuỷ thủ. ≥ 1200: danh sách (cột 1–4) + khối giữ chỗ chi tiết (cột 5–12),
 * KHÔNG chọn sẵn ai và KHÔNG đổi URL (đặc tả 4.5 chỉ yêu cầu khối giữ chỗ). Dưới 1200: danh sách toàn trang.
 */
export function RosterScreen(): ReactElement {
  const { profile, derived } = useProfileView();
  const tutorial = profile.tutorial;
  return (
    <RosterFrame
      name="roster"
      notices={(listEmpty) => (
        <>
          {tutorial === 'levelUp' ? (
            <Notice tone="amber" role="status">
              {t('roster.tutorial.levelUp')}
            </Notice>
          ) : null}
          {tutorial === 'recruit' ? (
            <Notice tone="amber" role="status">
              <span>{t('roster.tutorial.recruit')}</span>
              {derived.nextStageId ? (
                <span>
                  <LinkButton
                    to={{ name: 'formation', mode: 'stage', contentId: derived.nextStageId }}
                    variant={listEmpty ? 'secondary' : 'primary'}
                    size="sm"
                    icon="swap"
                  >
                    {t('roster.tutorial.recruitAction')}
                  </LinkButton>
                </span>
              ) : null}
            </Notice>
          ) : null}
        </>
      )}
    />
  );
}
