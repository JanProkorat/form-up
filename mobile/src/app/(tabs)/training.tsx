import { useTranslation } from 'react-i18next';

import { TabFade } from '@/components/TabFade';
import { TabPlaceholder } from '@/components/today/TabPlaceholder';

export default function TrainingScreen() {
  const { t } = useTranslation();

  return (
    <TabFade>
      <TabPlaceholder title={t('tabs.training')} body={t('placeholder.training')} />
    </TabFade>
  );
}
