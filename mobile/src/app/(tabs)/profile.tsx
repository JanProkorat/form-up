import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { countOpenPayments } from '@/api/payments';
import { ROLE_NUTRITIONIST } from '@/api/profile';
import { coachFullName, primaryRole } from '@/api/professionals';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { StatsStrip } from '@/components/profile/StatsStrip';
import { countLabel, weightLabel } from '@/components/profile/format';
import { Screen } from '@/components/Screen';
import { TabFade } from '@/components/TabFade';
import { Text } from '@/components/Text';
import { MixHeader } from '@/components/MixHeader';
import { Button, Card, ListRow, RoundButton } from '@/components/ui';
import { useTodoItems } from '@/components/today/tasks/todoItems';
import { useCollaborations } from '@/hooks/useCollaborations';
import { usePayments } from '@/hooks/usePayments';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { useProfile } from '@/hooks/useProfile';
import { useProfileSummary } from '@/hooks/useProfileSummary';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const MINUS = '−';

/** Signed kg change without the unit, such as "−3.7"; the unit is the stat's own label. */
function kgChangeNumber(language: string, kg: number | undefined): string {
  if (kg === undefined || !Number.isFinite(kg)) return '—';
  const rounded = Math.round(kg * 10) / 10;
  const value = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(Math.abs(rounded));
  if (rounded === 0) return value;
  return `${rounded < 0 ? MINUS : '+'}${value}`;
}

/** The client's own profile tab: headline numbers, progress entry points, requests and their coaches. */
export default function ProfileScreen() {
  return (
    <TabFade>
      <ProfileContent />
    </TabFade>
  );
}

function ProfileContent() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const language = i18n.language;
  const { data: profile } = useProfile();
  const summaryQuery = useProfileSummary();
  const coachesQuery = useCollaborations();
  const summary = summaryQuery.data;
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const { items: todos } = useTodoItems();
  // Same list the Requests screen opens (proposals and every other task), so the two counts agree.
  const requestCount = todos.length;
  const { data: payments } = usePayments(paymentsEnabled);
  const unpaidCount = countOpenPayments(payments ?? []);
  const barClearance = theme.sizes.tabBar + theme.sizes.tabBarBottom + theme.spacing.xxl;

  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
  const coaches = coachesQuery.data ?? [];

  return (
    <Screen
      scroll
      collapseTabBar
      gutter={theme.spacing.xl}
      topGap={theme.spacing.safeAreaGap}
      bottomInset={barClearance}
      contentStyle={styles.content}
    >
      <MixHeader
        title={t('mixProfile.title')}
        trailing={
          <RoundButton icon="gearshape" label={t('profile.settings')} onPress={() => router.push('/profile/settings')} />
        }
      />

      <Card padded>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <ProfileHeader
              firstName={profile?.firstName}
              lastName={profile?.lastName}
              avatarBlobUrl={profile?.avatarBlobUrl}
              name={name}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profile.edit')}
              hitSlop={theme.spacing.md}
              onPress={() => router.push('/profile/edit')}
            >
              <SymbolView name="pencil" tintColor={theme.colors.mu} size={theme.sizes.backIcon} />
            </Pressable>
          </View>
          {summaryQuery.isPending ? (
            <View style={styles.state}>
              <ActivityIndicator color={theme.colors.mu} />
            </View>
          ) : summary ? (
            <StatsStrip
              stats={[
                {
                  key: 'sinceStart',
                  value: kgChangeNumber(language, summary.weightChangeSinceStartKg),
                  label: t('mixProfile.kg'),
                },
                {
                  key: 'workouts',
                  value: countLabel(language, summary.completedWorkoutCount),
                  label: t('profile.stats.workouts'),
                },
                { key: 'plans', value: countLabel(language, summary.planCount), label: t('profile.stats.plans') },
              ]}
            />
          ) : (
            <SectionError
              message={t('profile.error.summary')}
              retryLabel={t('profile.error.retry')}
              onRetry={() => void summaryQuery.refetch()}
            />
          )}
        </View>
      </Card>

      {summary ? (
        <Card>
          <ListRow
            icon="chart.line.uptrend.xyaxis"
            title={t('mixProfile.rows.journey')}
            onPress={() => router.push('/profile/journey')}
          />
          <ListRow
            divider
            icon="scalemass"
            title={t('mixProfile.rows.body')}
            value={weightLabel(t, language, summary.latestWeightKg)}
            onPress={() => router.push('/profile/measurements')}
          />
          <ListRow
            divider
            icon="camera"
            title={t('mixProfile.rows.photos')}
            value={countLabel(language, summary.progressPhotoCount)}
            onPress={() => router.push('/profile/photos')}
          />
          <ListRow
            divider
            icon="list.clipboard"
            title={t('mixProfile.rows.checkIns')}
            value={countLabel(language, summary.checkInCount)}
            onPress={() => router.push('/profile/check-ins')}
          />
        </Card>
      ) : null}

      {requestCount > 0 ? (
        <Card>
          <ListRow
            icon="tray"
            title={t('requests.title')}
            accessibilityLabel={`${t('requests.title')}, ${t('requests.count', { count: requestCount })}`}
            trailing={
              <Text variant="mixNumSmall" color="redI">
                {requestCount}
              </Text>
            }
            onPress={() => router.push('/requests')}
          />
        </Card>
      ) : null}

      <Card>
        {coachesQuery.isPending ? (
          <View style={styles.state}>
            <ActivityIndicator color={theme.colors.mu} />
          </View>
        ) : coachesQuery.data === undefined ? (
          <SectionError
            message={t('profile.error.coaches')}
            retryLabel={t('profile.error.retry')}
            onRetry={() => void coachesQuery.refetch()}
          />
        ) : coaches.length === 0 ? (
          <View style={styles.empty}>
            <Text variant="mixBody" color="mu">
              {t('profile.coaches.empty')}
            </Text>
          </View>
        ) : (
          coaches.map((coach, index) => {
            const role = primaryRole([coach.role ?? '']);
            const coachName = coach.professionalName ?? '';
            const [firstName = '', ...rest] = coachName.trim().split(/\s+/);
            const publicId = coach.professionalPublicId;
            return (
              <ListRow
                key={coach.publicId ?? publicId ?? coachName}
                divider={index > 0}
                icon="person"
                iconTone={role === ROLE_NUTRITIONIST ? 'nutrition' : 'training'}
                title={coachFullName({ firstName, lastName: rest.join(' ') })}
                subtitle={role ? t(`coachSearch.roles.${role}`) : undefined}
                onPress={publicId ? () => router.push(`/coach/${publicId}`) : undefined}
              />
            );
          })
        )}
        {paymentsEnabled ? (
          <ListRow
            divider
            icon="qrcode"
            title={t('profile.payments')}
            value={unpaidCount > 0 ? t('mixProfile.toPay', { count: unpaidCount }) : undefined}
            onPress={() => router.push('/payments')}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

function SectionError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.error}>
      <Text variant="mixBody" color="mu" style={styles.centered}>
        {message}
      </Text>
      <Button label={retryLabel} variant="soft" onPress={onRetry} />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.md,
    },
    hero: {
      gap: theme.spacing.lg,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    state: {
      alignItems: 'center',
      paddingVertical: theme.spacing.xxl,
    },
    empty: {
      paddingVertical: theme.spacing.lg,
    },
    error: {
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.xl,
    },
    centered: {
      textAlign: 'center',
    },
  });
