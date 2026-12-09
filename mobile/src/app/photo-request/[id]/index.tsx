import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { classifyPhotoRequestError } from '@/api/photoRequests';
import { PhotoDiaryStatus } from '@/api/generated';
import { planKind } from '@/api/plans';
import { getErrorStatus } from '@/api/errors';
import { Text } from '@/components/Text';
import { CoachHeader } from '@/components/photoRequest/CoachHeader';
import { DeclineSheet } from '@/components/photoRequest/DeclineSheet';
import { DetailRows } from '@/components/photoRequest/DetailRows';
import type { DetailRow } from '@/components/photoRequest/DetailRows';
import { RequestMessage } from '@/components/photoRequest/RequestMessage';
import { coachLabel, daysLabel, formatRequestDay } from '@/components/photoRequest/format';
import {
  useAcceptPhotoRequest,
  useDismissPhotoRequest,
  useLeaveRequest,
  usePhotoRequest,
  useRefreshPhotoRequests,
  useRequestCoach,
  useRequestId,
} from '@/components/photoRequest/hooks';
import {
  closedRoute,
  flowRoute,
  isAnswerable,
  requestDays,
  requestEndsAt,
  requestMode,
} from '@/components/photoRequest/model';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { Button, Card } from '@/components/ui';
import { useClientPlans } from '@/hooks/useClientPlans';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** A coach's photo request, every-day or once: what is asked, then Start (or Add photos) or Not now. */
export default function PhotoRequestScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const id = useRequestId();
  const leave = useLeaveRequest();
  const query = usePhotoRequest(id);
  const request = query.data;
  const coach = useRequestCoach(request);
  const plans = useClientPlans();
  const refresh = useRefreshPhotoRequests();
  const accept = useAcceptPhotoRequest();
  const dismiss = useDismissPhotoRequest();
  const [declining, setDeclining] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  if (query.isPending) return <RequestMessage kind="loading" onClose={leave} />;

  if (query.isError) {
    // A request that is gone (or not the caller's) is a closed request, not a failure.
    if (getErrorStatus(query.error) === 404) return <Redirect href={closedRoute(id)} />;
    return (
      <RequestMessage kind="retry" body={t('photoRequest.errors.load')} onRetry={() => void query.refetch()} onClose={leave} />
    );
  }

  // Narrowed once here: the handlers below run later and must not depend on the query's union.
  const current = query.data;
  if (!isAnswerable(current)) return <Redirect href={closedRoute(id)} />;

  const mode = requestMode(current);
  const everyDay = mode === 'everyDay';
  const pending = current.status === PhotoDiaryStatus.Pending;
  const name = coachLabel(t, coach);
  const days = daysLabel(t, requestDays(current));
  const endsAt = requestEndsAt(current);
  const plan = plans.data?.find((item) => item.planId?.toLowerCase() === current.planId?.toLowerCase());
  const message = current.message?.trim();

  const rows: DetailRow[] = [
    {
      key: 'howOften',
      label: t('photoRequest.rows.howOften'),
      value: t(everyDay ? 'photoRequest.rows.everyDay' : 'photoRequest.rows.once'),
    },
    everyDay
      ? {
          key: 'until',
          label: t('photoRequest.rows.until'),
          value: t('photoRequest.rows.untilValue', { date: formatRequestDay(i18n.language, endsAt ?? undefined), days }),
        }
      : {
          key: 'deadline',
          label: t('photoRequest.rows.deadline'),
          value: t('photoRequest.rows.noDeadline'),
        },
  ];
  if (everyDay) {
    rows.push({
      key: 'reminder',
      label: t('photoRequest.rows.reminder'),
      value: t('photoRequest.rows.reminderValue'),
    });
  }
  if (plan?.planName) {
    const planSymbol: SFSymbol = planKind(plan) === 'nutrition' ? 'leaf' : 'dumbbell';
    rows.push({ key: 'plan', label: t('photoRequest.rows.showsWith'), value: plan.planName, symbol: planSymbol });
  }

  const toClosed = async () => {
    // The request changed under the client (cancelled, ended): reload it, then explain.
    await refresh(current.id);
    router.replace(closedRoute(current.id));
  };

  const start = async () => {
    if (accept.isPending) return;
    setStartError(null);
    try {
      if (pending) await accept.mutateAsync(current.id);
      await refresh(current.id);
      // Push, not replace: Back from the flow screen returns to this intro.
      router.push(flowRoute(current.id, mode));
    } catch (error) {
      const failure = classifyPhotoRequestError(error);
      if (failure === 'closed') {
        await toClosed();
        return;
      }
      setStartError(t(failure === 'network' ? 'photoRequest.errors.network' : 'photoRequest.errors.accept'));
    }
  };

  const decline = async (reason: string) => {
    if (dismiss.isPending) return;
    setDeclineError(null);
    try {
      await dismiss.mutateAsync({ id: current.id, reason });
      await refresh(current.id);
      setDeclining(false);
      leave();
    } catch (error) {
      const failure = classifyPhotoRequestError(error);
      if (failure === 'closed') {
        setDeclining(false);
        await toClosed();
        return;
      }
      if (failure === 'invalidReason') setDeclineError(t('photoRequest.decline.errors.invalidReason'));
      else setDeclineError(t(failure === 'network' ? 'photoRequest.decline.errors.network' : 'photoRequest.decline.errors.generic'));
    }
  };

  return (
    <>
      <FlowFrame
        header={{ onBack: leave, title: t('photoRequest.title', { name }) }}
        footer={
          <>
            {startError ? (
              <Text variant="mixSub" color="redI" accessibilityRole="alert" style={styles.centered}>
                {startError}
              </Text>
            ) : null}
            <View style={styles.actions}>
              {pending ? (
                <Button
                  size="full"
                  variant="soft"
                  label={t('photoRequest.actions.notNow')}
                  disabled={accept.isPending}
                  onPress={() => {
                    setDeclineError(null);
                    setDeclining(true);
                  }}
                  style={styles.notNow}
                />
              ) : null}
              <Button
                size="full"
                label={t(!pending ? 'photoRequest.actions.continue' : everyDay ? 'photoRequest.actions.start' : 'photoRequest.actions.addPhotos')}
                onPress={() => void start()}
                disabled={accept.isPending}
                style={styles.primary}
                icon={
                  everyDay && pending ? undefined : (
                    <SymbolView name="photo.badge.plus" weight="medium" tintColor={theme.colors.onAct} size={theme.sizes.rowGlyph} />
                  )
                }
              />
            </View>
          </>
        }
      >
        <View style={styles.intro}>
          <CoachHeader coach={coach} />
          <Text variant="mixBody" color="mu">
            {t(everyDay ? 'photoRequest.subtitle.everyDay' : 'photoRequest.subtitle.once', { name, days })}
          </Text>
        </View>
        {message ? (
          <Card padded style={styles.note}>
            <Text variant="mixSectionLabel" color="mu">
              {t('photoRequest.note', { name })}
            </Text>
            <Text variant="mixCardTitle">{message}</Text>
          </Card>
        ) : null}
        <Card padded style={styles.card}>
          <DetailRows rows={rows} />
        </Card>
      </FlowFrame>
      <DeclineSheet
        visible={declining}
        name={name}
        busy={dismiss.isPending}
        error={declineError}
        onSubmit={(reason) => void decline(reason)}
        onClose={() => setDeclining(false)}
      />
    </>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    intro: {
      gap: theme.spacing.md,
    },
    note: {
      gap: theme.spacing.xxs,
    },
    card: {
      paddingVertical: theme.spacing.xxs,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    notNow: {
      flex: 1,
    },
    primary: {
      flex: 2,
    },
    centered: {
      textAlign: 'center',
    },
  });
