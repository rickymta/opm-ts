import type { ReactElement } from 'react';
import { t } from '../../i18n';
import { Button } from './Button';
import { Notice } from './Notice';
import './InlineError.css';

export function InlineError({ message, onRetry, testId }: { message: string; onRetry?: () => void; testId?: string }): ReactElement {
  return (
    <Notice
      tone="danger"
      live
      className="inerr"
      testId={testId}
      actions={
        onRetry ? (
          <Button size="sm" variant="secondary" icon="retry" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        ) : undefined
      }
    >
      <span className="inerr__msg">{message}</span>
    </Notice>
  );
}
