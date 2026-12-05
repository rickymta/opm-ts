import type { ReactElement } from 'react';
import { t } from '../i18n';
import { useConnection } from '../state/hooks';
import { Icon } from '../ui/art/Icon';
import { Spinner } from '../ui/components';
import './ConnectionBanner.css';

export function ConnectionBanner(): ReactElement | null {
  const { state, everConnected } = useConnection();
  const lost = everConnected && (state === 'reconnecting' || state === 'disconnected');
  const never = !everConnected && state === 'disconnected';
  if (!lost && !never) return null;
  return (
    <div className="connbanner" role="status" data-testid="conn-banner">
      <Spinner size={16} />
      <Icon name="signalOff" size={16} />
      <span>{t(lost ? 'conn.bannerLost' : 'conn.bannerNever')}</span>
    </div>
  );
}
