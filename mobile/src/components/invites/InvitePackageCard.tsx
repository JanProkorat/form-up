import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { InvitePackageDto } from '@/api/generated';
import { PackageCard } from '@/components/coach/PackageCard';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type InvitePackageCardProps = {
  pack: InvitePackageDto;
  /** First name of the coach who sends the payment requests. */
  coachFirstName: string;
  /** False while payments are hidden: prices and period units are left out. */
  showPrices: boolean;
};

/** The package an invite assigns on accept, shown at the price after any discount. */
export function InvitePackageCard({ pack, coachFirstName, showPrices }: InvitePackageCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const discount = pack.discountLabel?.trim();

  return (
    <View style={styles.section}>
      <PackageCard
        pack={{
          name: pack.name,
          billing: pack.billing,
          intervalWeeks: pack.intervalWeeks,
          runsForPayments: pack.runsForPayments,
          description: pack.description,
          price: pack.finalPrice,
          currency: pack.currency,
        }}
        showPrices={showPrices}
        discountLabel={discount || undefined}
      />
      <Text variant="mixSub" color="mu">
        {t('invites.detail.package.note', { name: coachFirstName })}
      </Text>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    section: {
      gap: theme.spacing.xs,
    },
  });
