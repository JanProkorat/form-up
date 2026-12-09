import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { BillRow } from '@/components/payments/BillRow';
import { billKey, paidBills, toPayBills } from '@/components/payments/bills';
import type { Bill } from '@/components/payments/bills';
import { Card, SectionLabel } from '@/components/ui';
import { useCollaborations } from '@/hooks/useCollaborations';
import { usePayments } from '@/hooks/usePayments';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** What the client owes and has paid: unpaid bills first, the oldest one open with its QR code, then the paid ones folded. */
export default function PaymentsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { enabled, settled } = usePaymentsEnabled();
  const paymentsQuery = usePayments(enabled);
  const { data: coaches, isPending, refetch } = paymentsQuery;
  const collaborations = useCollaborations();
  // Only one bill is open at a time. Undefined means "not chosen yet": the oldest unpaid bill is open.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);

  // Deep links and push taps can land here with payments switched off: leave instead of showing anything.
  useEffect(() => {
    if (settled && !enabled) router.replace('/');
  }, [settled, enabled, router]);

  const toPay = useMemo(() => toPayBills(coaches ?? []), [coaches]);
  const paid = useMemo(() => paidBills(coaches ?? []), [coaches]);
  const roleByProfessional = useMemo(
    () => new Map((collaborations.data ?? []).map((item) => [item.professionalPublicId, item.role])),
    [collaborations.data],
  );

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (!enabled) {
    return <View style={styles.blank} />;
  }

  const firstUnpaid = toPay[0] ? billKey(toPay[0], 0) : null;
  const openKey = chosen === undefined ? firstUnpaid : chosen;
  const toggle = (key: string) => setChosen(openKey === key ? null : key);

  const renderCard = (bills: Bill[], isPaid: boolean, offset: number) => (
    <Card>
      {bills.map((bill, index) => {
        const key = billKey(bill, offset + index);
        return (
          <BillRow
            key={key}
            bill={bill}
            role={roleByProfessional.get(bill.coachId)}
            paid={isPaid}
            open={openKey === key}
            onToggle={() => toggle(key)}
            divider={index > 0}
          />
        );
      })}
    </Card>
  );

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <MixHeader title={t('payments.title')} backLabel={t('payments.back')} onBack={leave} />
      {isPending ? <ActivityIndicator color={theme.colors.mu} style={styles.loading} /> : null}
      {isOfflineEmpty(paymentsQuery) ? (
        <Text variant="mixBody" color="mu">
          {t('offline.notSaved.title')}. {t('offline.notSaved.body')}
        </Text>
      ) : showsError(paymentsQuery) ? (
        <Pressable accessibilityRole="button" onPress={() => void refetch()}>
          <Text variant="mixBody" color="mu">
            {t('payments.error')}
          </Text>
        </Pressable>
      ) : null}
      {coaches && toPay.length === 0 && paid.length === 0 ? (
        <Text variant="mixBody" color="mu">
          {t('payments.empty')}
        </Text>
      ) : null}
      {toPay.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel>{t('payments.toPayCount', { count: toPay.length })}</SectionLabel>
          {renderCard(toPay, false, 0)}
        </View>
      ) : null}
      {paid.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel>{t('payments.paidCount', { count: paid.length })}</SectionLabel>
          {renderCard(paid, true, toPay.length)}
        </View>
      ) : null}
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    blank: {
      flex: 1,
      backgroundColor: theme.colors.ground,
    },
    content: {
      gap: theme.spacing.xl,
    },
    section: {
      gap: theme.spacing.snug,
    },
    loading: {
      alignSelf: 'flex-start',
    },
  });
