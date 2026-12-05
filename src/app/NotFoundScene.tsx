import type { ReactElement } from 'react';
import { t } from '../i18n';
import { Icon } from '../ui/art/Icon';
import { SceneFrame, StageCta } from '../ui/stage';
import { useRoute } from './router';
import './NotFoundScene.css';

/** Cảnh "lạc ngoài hải đồ": ghi chú giấy ghim trên hải đồ, hiện đường dẫn lạ và nút về bến cảng. */
export function NotFoundScene(): ReactElement {
  const route = useRoute();
  const path = route.name === 'notFound' ? route.path : '';

  return (
    <SceneFrame name="notfound" title={t('app.notFound')} backdrop="chart" resources={false} back={null} className="nfs-scene">
      <div className="st-paper st-paper--note nfs-note">
        <div className="nfs-stamp" aria-hidden="true"><Icon name="campaign" size={54} /></div>
        <h2 className="nfs-heading">{t('app.stage.offChart')}</h2>
        <p className="nfs-body">{t('app.notFoundBody')}</p>
        {path ? (
          <p className="nfs-path">
            <span className="st-chip st-chip--warn"><Icon name="warning" size={18} />{t('app.stage.pathLabel')}</span>
            <code>{path}</code>
          </p>
        ) : null}
        <div className="nfs-actions">
          <StageCta to={{ name: 'hub' }} icon="hub" className="btn--primary nfs-cta" testId="notfound-home">
            {t('common.backToHub')}
          </StageCta>
        </div>
      </div>
    </SceneFrame>
  );
}
