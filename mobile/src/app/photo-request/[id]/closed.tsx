import { StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PhotoDiaryStatus } from '@/api/generated';
import type { PhotoRequest } from '@/api/photoRequests';
import { getErrorStatus } from '@/api/errors';
import { CoachHeader } from '@/components/photoRequest/CoachHeader';
import { DetailRows } from '@/components/photoRequest/DetailRows';
import type { DetailRow } from '@/components/photoRequest/DetailRows';
import { RequestMessage } from '@/components/photoRequest/RequestMessage';
import { coachLabel, formatShortDay, modeLabel } from '@/components/photoRequest/format';
import {
  useBackToToday,
  useLeaveRequest,
  usePhotoRequest,
  useRequestCoach,
  useRequestId,
} from '@/components/photoRequest/hooks';
import { hasEnded, requestEndsAt, requestMode } from '@/components/photoRequest/model';
import { StatusHero } from '@/components/StatusHero';
import { FlowFrame } from '@/components/questionnaire/FlowFrame';
import { Button, Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type ClosedKind = 'cancelled' | 'ended' | 'declined' | 'completed' | 'notFound';

/** Why the request is closed; one that is still open but cannot be answered is shown as not found. */
function closedKind(request: PhotoRequest | undefined): ClosedKind {
  if (!request) return 'notFound';
  switch (request.status) {
    case PhotoDiaryStatus.Cancelled:
      return 'cancelled';
    case PhotoDiaryStatus.Dismissed:
      return 'declined';
    case PhotoDiaryStatus.Completed:
      // An every-day request is completed by the backend once it has ended, not by the client sending it.
      return requestMode(request) === 'everyDay' && hasEnded(request) ? 'ended' : 'completed';
    default:
      return hasEnded(request) ? 'ended' : 'notFound';
  }
}

/** A request that can no longer be answered: cancelled, ended, declined, sent already, or gone. */
export default function PhotoRequestClosedScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const id = useRequestId();
  const leave = useLeaveRequest();
  const backToToday = useBackToToday();
  const query = usePhotoRequest(id);
  const coach = useRequestCoach(query.data);

  if (query.isPending) return <RequestMessage kind="loading" onClose={leave} />;

  const gone = query.isError && getErrorStatus(query.error) === 404;
  if (query.isError && !gone) {
    return (
      <RequestMessage kind="retry" body={t('photoRequest.errors.load')} onRetry={() => void query.refetch()} onClose={leave} />
    );
  }

  const request = query.data;
  const kind = closedKind(request);
  const name = coachLabel(t, coach);
  const language = i18n.language;
  // Cancelling and declining both stamp the update time; an every-day request ends at its own end date.
  const date = formatShortDay(language, kind === 'ended' ? requestEndsAt(request ?? {}) ?? undefined : request?.updatedAt);

  const rows: DetailRow[] = request
    ? [
        {
          key: 'asked',
          label: t('photoRequest.rows.asked'),
          value: formatShortDay(language, request.createdAt),
        },
        {
          key: 'howOften',
          label: t('photoRequest.rows.howOften'),
          value: modeLabel(t, requestMode(request)),
        },
        {
          key: 'status',
          label: t('photoRequest.rows.status'),
          value: kind === 'notFound' ? t('photoRequest.closed.title') : t(`photoRequest.closed.status.${kind}`, { name, date }),
        },
      ]
    : [];

  return (
    <FlowFrame
      header={{ onClose: backToToday, title: t('photoRequest.closed.title') }}
      contentStyle={styles.content}
      footer={<Button size="full" label={t('photoRequest.actions.backToToday')} onPress={backToToday} />}
    >
      <Stack.Screen options={{ gestureEnabled: false }} />
      <StatusHero
        tone="quiet"
        symbol="nosign"
        body={t(`photoRequest.closed.reason.${kind}`, { name, date })}
      />
      {request ? (
        <Card style={styles.card}>
          <CoachHeader coach={coach} />
          <DetailRows rows={rows} />
        </Card>
      ) : null}
    </FlowFrame>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      gap: theme.spacing.huge,
    },
    card: {
      marginHorizontal: theme.spacing.sm,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      gap: theme.spacing.xxs,
    },
  });
