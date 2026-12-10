import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { planKind } from '@/api/plans';
import { isoDay } from '@/components/nutrition/plan/model';
import { AddMeasurementSheet } from '@/components/measurements/AddMeasurementSheet';
import { useMeasurementHistory } from '@/hooks/useMeasurementHistory';
import { usePayments } from '@/hooks/usePayments';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { usePendingQuestionnaires } from '@/hooks/usePendingQuestionnaires';
import { usePhotos } from '@/hooks/usePhotos';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';


import type { CoachRole, CoveredCollaboration } from '../collaborationRoles';
import { buildGetReadyRows } from '../getReady';
import { TodoRows } from '../tasks/TodoRows';
import type { AreaBlock } from '../todayBlocks';

import { AddRoleRow } from './AddRoleRow';
import { HeroCard } from './HeroCard';
import { MixAvatar } from './MixAvatar';
import { StepsCard } from './StepsCard';
import type { MixStep } from './StepsCard';

type StartsLaterViewProps = {
  blocks: readonly AreaBlock[];
  covering: readonly CoveredCollaboration[];
  missing: readonly CoachRole[];
  onAddCoach: (role: CoachRole) => void;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight of a `yyyy-MM-dd` day. */
const parseIsoDay = (day: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};


/** Board `TodayStartsLater`: the plan that begins soon and what the client can still do before it does. */
export function StartsLaterView({ blocks, covering, missing, onAddCoach }: StartsLaterViewProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [weightOpen, setWeightOpen] = useState(false);
  const pending = usePendingQuestionnaires();
  const history = useMeasurementHistory();
  const photos = usePhotos();
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const payments = usePayments(paymentsEnabled);

  const later = blocks.flatMap((block) => (block.state.kind === 'startsLater' ? [{ role: block.role, plan: block.state.plan }] : []));
  const lead = later[0];
  if (!lead) return null;

  const start = parseIsoDay(isoDay(lead.plan.startDate));
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const daysToGo = start ? Math.max(Math.round((start.getTime() - todayStart.getTime()) / DAY_MS), 0) : undefined;
  const weekday = start ? start.toLocaleDateString(i18n.language, { weekday: 'long' }) : '';
  const weekdayShort = start ? start.toLocaleDateString(i18n.language, { weekday: 'short' }) : undefined;

  const rows = buildGetReadyRows({
    blocks,
    covering,
    paymentsEnabled,
    payments: payments.data,
    pending: pending.data,
    weights: history.data,
    photoMonths: photos.data,
  });

  type Item = { key: string; title: string; done: boolean; meta?: string; action?: { label: string; run: () => void } };
  const items: Item[] = [];
  for (const row of rows.filter((entry) => entry.kind === 'payment')) {
    items.push({
      key: row.key,
      title: t('todayMix.steps.payment'),
      done: row.done,
      meta: t('todayMix.steps.qr'),
      action:
        row.kind === 'payment' && row.due
          ? { label: t('todayMix.tasks.actions.pay'), run: () => router.push('/payments') }
          : undefined,
    });
  }
  items.push({ key: 'published', title: t('todayMix.starts.published'), done: true });
  for (const row of rows.filter((entry) => entry.kind === 'weight')) {
    items.push({
      key: row.key,
      title: t('todayMix.steps.startWeight'),
      done: row.done,
      action: { label: t('todayMix.tasks.actions.log'), run: () => setWeightOpen(true) },
    });
  }
  for (const row of rows) {
    if (row.kind !== 'photos') continue;
    items.push({
      key: row.key,
      title: t('todayMix.steps.startPhotos'),
      done: row.done,
      action: { label: t('todayMix.tasks.actions.add'), run: () => router.push('/profile/photos') },
    });
  }
  // A nutrition-only start has no session: its last step is the plan's first day.
  const startsTraining = later.some((entry) => planKind(entry.plan) === 'training');
  items.push({
    key: 'first',
    title: t(startsTraining ? 'todayMix.starts.firstSession' : 'todayMix.starts.firstDay'),
    done: false,
    meta: weekdayShort,
  });

  const currentIndex = items.findIndex((item) => !item.done);
  const steps: MixStep[] = items.map((item, index) => ({
    key: item.key,
    title: item.title,
    state: item.done ? 'done' : index === currentIndex ? 'now' : 'todo',
    meta: index === currentIndex && item.action ? undefined : item.meta,
    tag: index === currentIndex && item.action ? item.action.label : undefined,
    onPress: index === currentIndex ? item.action?.run : undefined,
  }));

  return (
    <View style={styles.stack}>
      <HeroCard
        avatar={<MixAvatar role={planKind(lead.plan) === 'nutrition' ? 'Nutritionist' : 'Trainer'} />}
        eyebrow={lead.plan.planName ?? t(lead.role === 'Trainer' ? 'todayMix.making.training' : 'todayMix.making.nutrition')}
        title={t('todayMix.starts.title', { weekday })}
        figure={daysToGo !== undefined ? { value: String(daysToGo), unit: t('todayMix.starts.days', { count: daysToGo }) } : undefined}
      />
      <StepsCard label={t('todayMix.starts.getReady')} steps={steps} />
      {missing.map((role) => (
        <AddRoleRow key={role} role={role} onPress={() => onAddCoach(role)} />
      ))}
      <TodoRows hide={['payment', 'photos', 'weight']} />
      <AddMeasurementSheet visible={weightOpen} entries={history.data ?? []} onClose={() => setWeightOpen(false)} />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: {
      gap: theme.spacing.md,
    },
  });

