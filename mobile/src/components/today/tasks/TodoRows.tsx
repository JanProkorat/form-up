import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { AddMeasurementSheet } from '@/components/measurements/AddMeasurementSheet';
import { Text } from '@/components/Text';
import { useMeasurementHistory } from '@/hooks/useMeasurementHistory';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { TodoRow, todoCopy } from './TodoRow';
import { todoHref, useTodoItems } from './todoItems';
import type { TodoItem, TodoKind } from './todoItems';

type TodoRowsProps = {
  /** Kinds a state already shows elsewhere on the screen. */
  hide?: readonly TodoKind[];
};

/**
 * Today's to-do row. One task is that task's row with its own button; two or more are one counter row
 * that leads on to the full list.
 */
export function TodoRows({ hide }: TodoRowsProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { items: all, isLoading } = useTodoItems();
  const { data: entries } = useMeasurementHistory();
  const [weightOpen, setWeightOpen] = useState(false);

  const items = all.filter((item) => !hide?.includes(item.kind));
  if (isLoading || items.length === 0) return null;

  const open = (item: TodoItem) => {
    const href = todoHref(item);
    if (href) router.push(href);
    else setWeightOpen(true);
  };

  const [first] = items;
  const rest = items.slice(1);

  return (
    <View>
      {items.length === 1 && first ? (
        <TodoRow item={first} onPress={() => open(first)} />
      ) : first ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('todayMix.tasks.count', { count: items.length })}
          // TODO(#2586): switch to /profile/requests
          onPress={() => open(first)}
          style={({ pressed }) => [styles.counter, pressed && styles.pressed]}
        >
          <View style={styles.figure}>
            <Text variant="mixNum" color="done">
              {String(items.length)}
            </Text>
            <Text variant="mixSectionLabel" color="mu">
              {t('todayMix.tasks.toDo')}
            </Text>
          </View>
          <View style={styles.text}>
            <Text variant="mixRowTitle" numberOfLines={1}>
              {todoCopy(t, i18n.language, first).title}
            </Text>
            <Text variant="mixSub" color="mu" numberOfLines={1}>
              {t('todayMix.tasks.more', {
                rest: rest.map((item) => todoCopy(t, i18n.language, item).title).join(', '),
              })}
            </Text>
          </View>
          <SymbolView
            name="chevron.right"
            weight="medium"
            tintColor={theme.colors.mu}
            size={theme.sizes.mixChevron}
          />
        </Pressable>
      ) : null}
      <AddMeasurementSheet visible={weightOpen} entries={entries ?? []} onClose={() => setWeightOpen(false)} />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    counter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.lg,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    figure: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.xxs,
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair / 2,
    },
  });
