import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isPendingRequest } from '@/api/clientRequests';
import { BowlBadge } from '@/components/nutrition/day/BowlBadge';
import { RoundButton } from '@/components/nutrition/day/RoundButton';
import { Timeline } from '@/components/nutrition/day/Timeline';
import type { TimelineRow } from '@/components/nutrition/day/Timeline';
import { Text } from '@/components/Text';
import { Button, Card, ListRow } from '@/components/ui';
import { useCancelClientRequest, useMyClientRequests } from '@/hooks/useMyClientRequests';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days since an ISO time; undefined when the time is unusable. */
const daysSince = (iso: string | undefined): number | undefined => {
  const then = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(then) ? undefined : Math.max(0, Math.floor((Date.now() - then) / DAY_MS));
};

type NutritionNoCoachProps = {
  /** Set when a nutritionist is linked but has not published a plan yet. */
  linked?: { firstName: string };
};

/**
 * The Nutrition tab before there is a plan: no request yet, a request waiting for a reply, or a linked
 * nutritionist who is still building the plan.
 */
export function NutritionNoCoach({ linked }: NutritionNoCoachProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const requests = useMyClientRequests();
  const cancel = useCancelClientRequest();
  const pending = linked ? [] : (requests.data ?? []).filter(isPendingRequest);
  const phase: 'none' | 'pending' | 'linked' = linked ? 'linked' : pending.length > 0 ? 'pending' : 'none';

  const states: Record<typeof phase, TimelineRow['state'][]> = {
    none: ['now', 'todo', 'todo'],
    pending: ['done', 'now', 'todo'],
    linked: ['done', 'done', 'now'],
  };
  const keys = ['find', 'request', 'plan'] as const;
  const rows: TimelineRow[] = keys.map((key, index) => ({
    key,
    state: states[phase][index] ?? 'todo',
    title: t(`nutritionDay.noCoach.steps.${key}`),
  }));

  const title =
    phase === 'linked'
      ? t('nutritionDay.noCoach.linked.title')
      : phase === 'pending'
        ? t('nutritionDay.noCoach.pending.title')
        : t('nutritionDay.noCoach.none.title');
  const body =
    phase === 'linked'
      ? linked?.firstName
        ? t('nutritionDay.noCoach.linked.body', { name: linked.firstName })
        : t('nutritionDay.noCoach.linked.bodyGeneric')
      : phase === 'pending'
        ? t('nutritionTab.empty.limit')
        : undefined;

  const sentLabel = (iso: string | undefined) => {
    const days = daysSince(iso);
    if (days === undefined) return t('nutritionTab.empty.waiting');
    const when = days === 0 ? t('nutritionTab.empty.sentToday') : t('nutritionTab.empty.sentDaysAgo', { count: days });
    return `${when} · ${t('nutritionTab.empty.waiting')}`;
  };

  const askCancel = (publicId: string, name: string) => {
    Alert.alert(t('nutritionTab.empty.cancelTitle', { name }), undefined, [
      { text: t('nutritionTab.empty.cancelKeep'), style: 'cancel' },
      {
        text: t('nutritionTab.empty.cancel'),
        style: 'destructive',
        onPress: () =>
          cancel.mutate(publicId, { onError: () => Alert.alert(t('nutritionTab.errors.cancelRequest')) }),
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <Card padded style={styles.hero}>
        <View style={styles.head}>
          <BowlBadge />
          <Text variant="mixSectionLabel" color="mu" style={styles.grow}>
            {t(`nutritionDay.noCoach.eyebrow.${phase}`)}
          </Text>
        </View>
        <View style={styles.titleRow}>
          <Text variant="mixDl" accessibilityRole="header" style={styles.grow}>
            {title}
          </Text>
          {phase === 'none' ? (
            <RoundButton
              symbol="magnifyingglass"
              tone="ink"
              size="large"
              label={t('nutritionTab.empty.find')}
              onPress={() => router.push({ pathname: '/coach-search', params: { role: 'Nutritionist' } })}
            />
          ) : null}
        </View>
        {body ? (
          <Text variant="mixBody" color="mu">
            {body}
          </Text>
        ) : null}
      </Card>

      <Timeline rows={rows} />

      {phase === 'pending' ? (
        <Card>
          {pending.map((request, index) => {
            const name = request.professionalName ?? '';
            const publicId = request.publicId;
            return (
              <ListRow
                key={publicId ?? name}
                icon="person"
                iconTone="nutrition"
                title={name}
                subtitle={sentLabel(request.sentAt)}
                divider={index > 0}
                trailing={
                  publicId ? (
                    <Button
                      label={t('nutritionTab.empty.cancel')}
                      variant="outlined"
                      size="small"
                      disabled={cancel.isPending}
                      onPress={() => askCancel(publicId, name)}
                    />
                  ) : undefined
                }
              />
            );
          })}
        </Card>
      ) : null}

      {phase === 'linked' ? (
        <Card>
          <ListRow
            icon="list.clipboard"
            iconTone="nutrition"
            title={t('nutritionTab.waiting.preferences.title')}
            subtitle={
              linked?.firstName
                ? t('nutritionTab.waiting.preferences.body', { name: linked.firstName })
                : t('nutritionTab.waiting.preferences.bodyGeneric')
            }
            onPress={() => router.push('/profile')}
          />
        </Card>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.xl,
    },
    hero: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.cardInset,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    grow: {
      flex: 1,
      minWidth: 0,
    },
  });
