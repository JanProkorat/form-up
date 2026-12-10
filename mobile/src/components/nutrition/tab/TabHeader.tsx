import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { NutritionMenu } from '@/components/nutrition/tab/NutritionMenu';

type TabHeaderProps = {
  /** The "more" menu with the plans, recipes and shopping list; shown once a plan is published. */
  withShortcuts?: boolean;
};

/** Title of the Nutrition tab, with the menu button at the end once a plan is published. */
export function TabHeader({ withShortcuts = false }: TabHeaderProps) {
  const { t } = useTranslation();

  return <MixHeader title={t('tabs.nutrition')} trailing={withShortcuts ? <NutritionMenu /> : undefined} offlineBanner={false} />;
}
