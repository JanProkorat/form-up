import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AddMeasurementSheet } from '@/components/measurements/AddMeasurementSheet';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { RequestRow } from '@/components/requests/RequestRow';
import { useDoneLately } from '@/components/requests/doneLately';
import { todoHref, useTodoItems } from '@/components/today/tasks/todoItems';
import type { TodoItem } from '@/components/today/tasks/todoItems';
import { Card } from '@/components/ui';
import { useMeasurementHistory } from '@/hooks/useMeasurementHistory';
import { usePendingQuestionnaires } from '@/hooks/usePendingQuestionnaires';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Everything the client is asked to do, one card each, with a "Done lately" count under them. */
export default function RequestsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { items, isLoading } = useTodoItems();
  const pending = usePendingQuestionnaires();
  const doneLately = useDoneLately();
  const { data: entries } = useMeasurementHistory();
  const [weightOpen, setWeightOpen] = useState(false);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  // The weight has no screen of its own: it opens the measurement sheet, as it does on Today.
  const open = (item: TodoItem) => {
    const href = todoHref(item);
    if (href) router.push(href);
    else setWeightOpen(true);
  };

  const failed = showsError(pending);

  return (
    <Screen
      scroll
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={theme.spacing.huge}
      contentStyle={styles.content}
    >
      <MixHeader
        title={t('requests.title')}
        backLabel={t('requests.back')}
        onBack={leave}
        trailing={
          items.length > 0 ? (
            <Text variant="mixH1" color="done" accessibilityLabel={t('requests.count', { count: items.length })}>
              {String(items.length)}
            </Text>
          ) : null
        }
      />
      {isLoading ? <ActivityIndicator color={theme.colors.mu} style={styles.loading} accessibilityLabel={t('requests.loading')} /> : null}
      {failed ? (
        <Pressable accessibilityRole="button" onPress={() => void pending.refetch()}>
          <Text variant="mixBody" color="mu">
            {isOfflineEmpty(pending) ? `${t('offline.notSaved.title')}. ${t('offline.notSaved.body')}` : t('requests.error')}
          </Text>
        </Pressable>
      ) : null}
      {!isLoading && !failed && items.length === 0 ? (
        <Text variant="mixBody" color="mu">
          {t('requests.empty')}
        </Text>
      ) : null}
      {items.map((item) => (
        <RequestRow key={item.key} item={item} onPress={() => open(item)} />
      ))}
      {doneLately !== null ? (
        <Card padded style={styles.done}>
          <Text variant="mixRowTitle">{t('requests.doneLately')}</Text>
          <Text variant="mixSubStrong" color="mu" accessibilityLabel={t('requests.doneLatelyCount', { count: doneLately })}>
            {String(doneLately)}
          </Text>
        </Card>
      ) : null}
      <AddMeasurementSheet visible={weightOpen} entries={entries ?? []} onClose={() => setWeightOpen(false)} />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    loading: {
      alignSelf: 'flex-start',
    },
    done: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: theme.spacing.xxl,
    },
  });
