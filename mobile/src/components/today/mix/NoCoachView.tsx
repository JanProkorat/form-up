import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { MY_REQUESTS_KEY, cancelClientRequest, isPendingRequest } from '@/api/clientRequests';
import { coachFullName } from '@/api/professionals';
import { firstName } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { Button, Card, SectionLabel } from '@/components/ui';
import { useCoachSearch } from '@/hooks/useCoachSearch';
import { useMyClientRequests } from '@/hooks/useMyClientRequests';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { COACH_ROLES } from '../collaborationRoles';
import type { CoachRole, OfferedInvite } from '../collaborationRoles';
import { TodoRows } from '../tasks/TodoRows';

import { AddRoleRow } from './AddRoleRow';
import { HeroCard } from './HeroCard';
import { MixAvatar } from './MixAvatar';
import { StepsCard } from './StepsCard';
import type { MixStep } from './StepsCard';

/** Board `TodayFresh`: up to two coach initials on each role card. */
const ROLE_PREVIEW_COUNT = 2;

type NoCoachViewProps = {
  /** Roles no coach covers yet. */
  missing: readonly CoachRole[];
  /** Invites that would fill some of those roles. */
  offers: readonly OfferedInvite[];
};

/** Today before any coach is linked: an open invite, a request waiting for an answer, or the find-a-coach start. */
export function NoCoachView({ missing, offers }: NoCoachViewProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { data: requests } = useMyClientRequests();

  const offer = offers[0];
  const waiting = (requests ?? []).find((request) => isPendingRequest(request) && Boolean(request.publicId));

  const search = (role?: CoachRole) =>
    router.push(role ? { pathname: '/coach-search', params: { role } } : '/coach-search');

  const addRows = (covered: readonly CoachRole[]) =>
    COACH_ROLES.filter((role) => missing.includes(role) && !covered.includes(role)).map((role) => (
      <AddRoleRow key={role} role={role} onPress={() => search(role)} />
    ));

  if (offer) {
    const name = offer.invite.coachName?.trim() ?? '';
    const first = firstName(name) || t('today.progress.coachFallback');
    const role = offer.roles.length === 1 ? offer.roles[0] : undefined;
    const steps: MixStep[] = [
      { key: 'accept', title: t('todayMix.invite.accept'), state: 'now', tag: t('todayMix.now') },
      { key: 'about', title: t('todayMix.steps.aboutYou'), state: 'todo' },
      { key: 'payment', title: t('todayMix.steps.payment'), state: 'todo', meta: t('todayMix.steps.qr') },
      { key: 'plan', title: t('todayMix.steps.yourPlan'), state: 'todo', meta: first },
    ];
    const open = () => {
      const id = offer.invite.id;
      if (id) router.push({ pathname: '/invite/[id]', params: { id } });
    };
    const eyebrow = [t('todayMix.invite.label'), ...offer.roles.map((entry) => t(`invites.roles.${entry}`))].join(' · ');
    return (
      <View style={styles.stack}>
        <HeroCard
          avatar={<MixAvatar name={name} role={role} />}
          eyebrow={eyebrow}
          title={name || first}
          action={<Button label={t('todayMix.tasks.actions.view')} onPress={open} />}
        />
        <StepsCard label={t('todayMix.next.title')} steps={steps} />
        {addRows(offer.roles)}
        <TodoRows hide={['invite']} />
      </View>
    );
  }

  if (waiting?.publicId) {
    const requestId = waiting.publicId;
    const name = waiting.professionalName?.trim() ?? '';
    const first = firstName(name) || t('today.progress.coachFallback');
    const cancel = () =>
      Alert.alert(t('todayMix.request.cancelTitle'), t('todayMix.request.cancelBody', { name: first }), [
        { text: t('todayMix.request.keep'), style: 'cancel' },
        {
          text: t('todayMix.request.cancel'),
          style: 'destructive',
          onPress: () => {
            void cancelClientRequest(requestId)
              .catch(() => Alert.alert(t('todayMix.request.cancelFailed')))
              .finally(() => queryClient.invalidateQueries({ queryKey: MY_REQUESTS_KEY }));
          },
        },
      ]);
    const sent = waiting.sentAt ? new Date(waiting.sentAt) : null;
    const sentMeta =
      sent && !Number.isNaN(sent.getTime()) ? sent.toLocaleDateString(undefined, { weekday: 'short' }) : undefined;
    const steps: MixStep[] = [
      { key: 'sent', title: t('todayMix.request.sent'), state: 'done', meta: sentMeta },
      {
        key: 'replies',
        title: t('todayMix.request.replies', { name: first }),
        state: 'now',
        tag: t('todayMix.request.waiting'),
      },
      { key: 'about', title: t('todayMix.steps.aboutYou'), state: 'todo' },
      { key: 'plan', title: t('todayMix.steps.yourPlan'), state: 'todo', meta: first },
    ];
    return (
      <View style={styles.stack}>
        <HeroCard
          avatar={<MixAvatar name={name} />}
          eyebrow={t('todayMix.request.eyebrow')}
          title={name || first}
          action={<Button label={t('todayMix.request.cancel')} variant="outlined" onPress={cancel} />}
        />
        <StepsCard label={t('todayMix.next.title')} steps={steps} />
        {addRows([])}
        <TodoRows />
      </View>
    );
  }

  return <FindCoach missing={missing} onSearch={search} />;
}


type FindCoachProps = {
  missing: readonly CoachRole[];
  onSearch: (role: CoachRole) => void;
};

/** Board `TodayFresh`: pick a trainer or a nutritionist, and a short "how it works". */
function FindCoach({ missing, onSearch }: FindCoachProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const how = [
    { key: 'pick', title: t('todayMix.how.pick'), meta: t('todayMix.how.pickMeta') },
    { key: 'plan', title: t('todayMix.how.plan'), meta: t('todayMix.how.planMeta') },
    { key: 'train', title: t('todayMix.how.train'), meta: t('todayMix.how.trainMeta') },
  ];

  return (
    <View style={styles.stack}>
      <Text variant="mixH1" accessibilityRole="header">
        {t('todayMix.fresh.title')}
      </Text>
      {COACH_ROLES.filter((role) => missing.includes(role)).map((role) => (
        <RoleCard key={role} role={role} onPress={() => onSearch(role)} />
      ))}
      <Card padded>
        <SectionLabel>{t('todayMix.how.title')}</SectionLabel>
        {how.map((entry, index) => (
          <View key={entry.key} style={styles.howRow}>
            <View style={styles.number}>
              <Text variant="mixStep" color="rI">
                {String(index + 1)}
              </Text>
            </View>
            <Text variant="mixRowTitle" numberOfLines={2} style={styles.howTitle}>
              {entry.title}
            </Text>
            <Text variant="mixSectionLabel" color="mu">
              {entry.meta}
            </Text>
          </View>
        ))}
      </Card>
      <TodoRows />
    </View>
  );
}

function RoleCard({ role, onPress }: { role: CoachRole; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const title = t(`today.findCoach.${role === 'Trainer' ? 'trainer' : 'nutritionist'}.title`);
  // Same query as Find a coach, so opening it afterwards is already cached.
  const { items } = useCoachSearch({
    role,
    search: '',
    specialization: undefined,
    online: false,
    acceptingOnly: false,
  });
  const preview = items.slice(0, ROLE_PREVIEW_COUNT);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={t(`today.findCoach.${role === 'Trainer' ? 'trainer' : 'nutritionist'}.hint`)}
      onPress={onPress}
      style={({ pressed }) => [styles.role, pressed && styles.pressed]}
    >
      <MixAvatar role={role} size={theme.sizes.mixButtonFull + theme.spacing.xs} />
      <Text
        variant="mixDl"
        style={styles.roleTitle}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {title}
      </Text>
      {preview.length > 0 ? (
        <View style={styles.previewRow}>
          {preview.map((coach, index) => (
            <View key={coach.publicId ?? index} style={[styles.previewRing, index > 0 && styles.previewOverlap]}>
              <MixAvatar name={coachFullName(coach)} role={role} tone="soft" size={theme.sizes.mixIconTile} />
            </View>
          ))}
        </View>
      ) : null}
      <SymbolView name="chevron.right" weight="medium" tintColor={theme.colors.mu} size={theme.sizes.mixChevron} />
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: {
      gap: theme.spacing.md,
    },
    role: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xl,
      padding: theme.spacing.xl,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    roleTitle: {
      flex: 1,
      minWidth: 0,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    previewRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    previewRing: {
      borderRadius: theme.radii.pill,
      boxShadow: `0 0 0 ${theme.spacing.xxs / 2}px ${theme.colors.sf}`,
    },
    previewOverlap: {
      marginLeft: -theme.spacing.xs,
    },
    howRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.xs,
    },
    number: {
      width: theme.sizes.mixStatusDot,
      height: theme.sizes.mixStatusDot,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.rT,
    },
    howTitle: {
      flex: 1,
      minWidth: 0,
    },
  });
