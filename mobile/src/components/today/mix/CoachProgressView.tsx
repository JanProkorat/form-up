import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { Collaboration } from '@/api/collaborations';
import { firstName } from '@/components/invites/format';
import { usePhotoStatus } from '@/components/photoRequest/hooks';
import { statusRoute } from '@/components/photoRequest/model';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { usePendingQuestionnaires } from '@/hooks/usePendingQuestionnaires';
import { useSubmittedQuestionnaires } from '@/hooks/useSubmittedQuestionnaires';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { paymentPhase } from '../coachSteps';
import type { CoachRole } from '../collaborationRoles';
import { fillRoute } from '../pendingForms';
import { questionnaireStatus } from '../progressForms';
import { TodoRows } from '../tasks/TodoRows';
import { checkInDaysLabel } from '../todayFormat';

import { AddRoleRow } from './AddRoleRow';
import { ChatButton } from './ChatButton';
import { HeroCard } from './HeroCard';
import { MixAvatar } from './MixAvatar';
import { StepsCard } from './StepsCard';
import type { MixStep } from './StepsCard';

export type ProgressEntry = {
  collaboration: Collaboration;
  /** Every role the collaboration covers. */
  roles: CoachRole[];
};

type CoachProgressViewProps = {
  entries: readonly ProgressEntry[];
  /** Roles no coach covers yet. */
  missing: readonly CoachRole[];
  onAddCoach: (role: CoachRole) => void;
};

/** Today while coaches are still building plans: one coach with a to-do list, or one card per plan. */
export function CoachProgressView({ entries, missing, onAddCoach }: CoachProgressViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const cards = entries.flatMap((entry) => entry.roles.map((role) => ({ entry, role })));
  const only = cards.length === 1 ? cards[0] : undefined;
  const add = missing.map((role) => <AddRoleRow key={role} role={role} onPress={() => onAddCoach(role)} />);

  if (only) {
    return (
      <View style={styles.stack}>
        <SingleCoach
          collaboration={only.entry.collaboration}
          role={only.role}
          covered={only.entry.roles}
        />
        {add}
        <TodoRows hide={['form', 'photos', 'payment']} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <Text variant="mixH1" accessibilityRole="header">
        {t('todayMix.making.title')}
      </Text>
      {cards.map(({ entry, role }) => (
        <PlanCard key={`${entry.collaboration.publicId ?? entry.collaboration.professionalName}-${role}`} collaboration={entry.collaboration} role={role} />
      ))}
      {add}
      <TodoRows />
    </View>
  );
}

type SingleCoachProps = {
  collaboration: Collaboration;
  role: CoachRole;
  covered: readonly CoachRole[];
};

type Item = MixStep & { done: boolean; action?: { label: string; run: () => void } };

/** Board `TodayCoachLinked` / `TodayWaiting`: the coach, what is waiting on the client, and the plan being built. */
function SingleCoach({ collaboration, role, covered }: SingleCoachProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { data: pending } = usePendingQuestionnaires();
  const { data: submitted } = useSubmittedQuestionnaires();
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const photoStatus = usePhotoStatus(collaboration, true);

  const fullName = collaboration.professionalName?.trim() ?? '';
  const first = firstName(fullName) || t('today.progress.coachFallback');
  const since = collaboration.since ? new Date(collaboration.since) : null;
  const sinceMeta =
    since && !Number.isNaN(since.getTime()) ? since.toLocaleDateString(i18n.language, { weekday: 'short' }) : undefined;

  const items: Item[] = [{ key: 'accepted', title: t('todayMix.progress.accepted'), state: 'done', done: true, meta: sinceMeta }];

  const form = questionnaireStatus(pending, submitted, collaboration.publicId, covered.length === 1 ? undefined : null);
  const formRoute = form.pending ? fillRoute(form.pending) : null;
  if (form.pending) {
    items.push({
      key: 'about',
      title: t('todayMix.steps.aboutYou'),
      state: 'todo',
      done: false,
      action: formRoute ? { label: t('todayMix.tasks.actions.start'), run: () => router.push(formRoute) } : undefined,
    });
  } else if (form.sent) {
    items.push({ key: 'about', title: t('todayMix.steps.aboutYou'), state: 'done', done: true });
  }

  const firstPayment = paymentsEnabled ? collaboration.firstPayment : undefined;
  const { upcoming, due } = paymentPhase(firstPayment);
  if (upcoming || due) {
    items.push({
      key: 'payment',
      title: t('todayMix.steps.payment'),
      state: 'todo',
      done: false,
      meta: t('todayMix.steps.qr'),
      action: due ? { label: t('todayMix.tasks.actions.pay'), run: () => router.push('/payments') } : undefined,
    });
  }

  if (photoStatus?.kind === 'onceSent') {
    items.push({ key: 'photos', title: t('todayMix.steps.startPhotos'), state: 'done', done: true });
  } else if (photoStatus) {
    const route = statusRoute(photoStatus);
    items.push({
      key: 'photos',
      title: photoStatus.kind === 'running' ? t('todayMix.steps.photos') : t('todayMix.steps.startPhotos'),
      state: 'todo',
      done: false,
      action: route ? { label: t('todayMix.tasks.actions.add'), run: () => router.push(route) } : undefined,
    });
  }

  items.push({ key: 'plan', title: t('todayMix.steps.yourPlan'), state: 'todo', done: false, meta: first });
  const checkInDay = checkInDaysLabel(i18n.language, collaboration.checkIns);
  items.push({
    key: 'firstWeek',
    title: t('todayMix.steps.firstWeek'),
    state: 'todo',
    done: false,
    meta: checkInDay ? t('todayMix.steps.checkInDay', { day: checkInDay }) : undefined,
  });

  // The first open step is the current one; its action sits on the hero card.
  const currentIndex = items.findIndex((item) => !item.done);
  const steps: MixStep[] = items.map((item, index) => ({
    key: item.key,
    title: item.key === 'plan' && index === currentIndex ? t('todayMix.steps.planInProgress') : item.title,
    state: index === currentIndex ? 'now' : item.state,
    meta: index === currentIndex ? undefined : item.meta,
    tag: index === currentIndex ? t('todayMix.now') : undefined,
  }));

  const current = items[currentIndex];
  const asked = items.filter((item) => item.key === 'about' || item.key === 'payment' || item.key === 'photos');
  const doneAsked = asked.filter((item) => item.done).length;

  const hero =
    current?.action !== undefined ? (
      <HeroCard
        avatar={<MixAvatar name={fullName} role={role} />}
        eyebrow={t('todayMix.progress.step', {
          step: doneAsked + 1,
          total: asked.length,
          name: first.toUpperCase(),
        })}
        title={current.title}
        action={<Button label={current.action.label} onPress={current.action.run} />}
      />
    ) : (
      <HeroCard
        avatar={<MixAvatar name={fullName} role={role} />}
        eyebrow={t('todayMix.progress.building', { name: first })}
        title={t('todayMix.steps.yourPlan')}
        action={<ChatButton collaboration={collaboration} name={first} />}
      />
    );

  return (
    <>
      {hero}
      <StepsCard label={current?.action ? t('todayMix.progress.gettingStarted') : undefined} steps={steps} />
    </>
  );
}

type PlanCardProps = { collaboration: Collaboration; role: CoachRole };

/** One plan in the making (board `TodayBothPreparing`): the coach, the plan and where it stands. */
function PlanCard({ collaboration, role }: PlanCardProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const fullName = collaboration.professionalName?.trim() ?? '';
  const first = firstName(fullName) || t('today.progress.coachFallback');
  const since = collaboration.since ? new Date(collaboration.since) : null;
  const sinceMeta =
    since && !Number.isNaN(since.getTime()) ? since.toLocaleDateString(i18n.language, { weekday: 'short' }) : undefined;
  const steps: MixStep[] = [
    { key: 'setup', title: t('todayMix.making.setup'), state: 'done', meta: sinceMeta },
    { key: 'building', title: t('todayMix.making.building'), state: 'now', tag: t('todayMix.now') },
    { key: 'firstWeek', title: t('todayMix.steps.firstWeek'), state: 'todo' },
  ];

  return (
    <Card padded>
      <View style={styles.cardHead}>
        <MixAvatar name={fullName} role={role} />
        <View style={styles.cardTitles}>
          <Text variant="mixSectionLabel" color="mu" numberOfLines={1}>
            {t('todayMix.progress.building', { name: first })}
          </Text>
          <Text variant="mixDlSmall" numberOfLines={1}>
            {t(role === 'Trainer' ? 'todayMix.making.training' : 'todayMix.making.nutrition')}
          </Text>
        </View>
        <ChatButton collaboration={collaboration} name={first} />
      </View>
      <View style={styles.divider} />
      <StepsCard bare steps={steps} />
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: {
      gap: theme.spacing.md,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    cardTitles: {
      flex: 1,
      minWidth: 0,
    },
    divider: {
      height: theme.sizes.border,
      marginVertical: theme.spacing.md,
      backgroundColor: theme.colors.line,
    },
  });

