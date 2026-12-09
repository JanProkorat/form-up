import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PackageBillingInterval } from '@/api/generated';
import type { PublicProfilePackageDto } from '@/api/generated';
import { billingChip, billingUnit, formatMoney } from '@/components/payments/format';
import { Text } from '@/components/Text';
import { Card, ListRow } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type PackageCardProps = {
  pack: PublicProfilePackageDto;
  /** Fixed width for a carousel card; omit to fill the parent. */
  width?: number;
  /** False while payments are hidden: the price and its period unit are left out. */
  showPrices: boolean;
  /** A discount name shown as a pill; the price then reads as the discounted one. */
  discountLabel?: string;
  /** Leaves out the "runs for" row, for a package whose length is not known. */
  hideRuns?: boolean;
};

/** One package: name and price, what it includes, how it is billed and how long it runs. */
export function PackageCard({ pack, width, showPrices, discountLabel, hideRuns = false }: PackageCardProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const description = pack.description?.trim();
  const oneOff = pack.billing === PackageBillingInterval.OneOff;
  const runsFor = pack.runsForPayments
    ? t('packages.runsFor.payments', { count: pack.runsForPayments })
    : t('packages.runsFor.untilCancelled');

  return (
    <Card padded style={[styles.card, { width }]}>
      <View style={styles.head}>
        <Text variant="mixRowTitle" numberOfLines={3} style={styles.name}>
          {pack.name}
        </Text>
        {showPrices ? (
          <View style={styles.price}>
            <Text variant="mixDlSmall" style={styles.amount}>
              {formatMoney(pack.price, pack.currency, i18n.language)}
            </Text>
            <Text variant="mixSectionLabel" color="mu">
              {billingUnit(t, pack.billing, pack.intervalWeeks)}
            </Text>
          </View>
        ) : null}
      </View>
      {discountLabel ? (
        <View style={styles.pill}>
          <Text variant="mixPill" color="gI">
            {discountLabel}
          </Text>
        </View>
      ) : null}
      {description ? (
        <View style={styles.description}>
          <Text variant="mixSub" color="mu">
            {description}
          </Text>
        </View>
      ) : null}
      <View>
        <ListRow
          icon="arrow.clockwise"
          title={t('packages.billingLabel')}
          value={billingChip(t, pack.billing, pack.intervalWeeks)}
        />
        {oneOff || hideRuns ? null : <ListRow divider icon="flag" title={t('packages.runsFor.label')} value={runsFor} />}
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      gap: theme.spacing.md,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      paddingBottom: theme.spacing.md,
      borderBottomWidth: theme.sizes.border,
      borderBottomColor: theme.colors.line,
    },
    name: {
      flex: 1,
      minWidth: 0,
    },
    price: {
      alignItems: 'flex-end',
      gap: theme.spacing.hair,
    },
    amount: {
      textTransform: 'none',
    },
    pill: {
      alignSelf: 'flex-start',
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.gT,
    },
    description: {
      paddingBottom: theme.spacing.xxs,
    },
  });
