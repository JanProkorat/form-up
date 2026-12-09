import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { isCheckInReminderType } from '@/api/checkIns';
import {
  getNotificationInviteId,
  getNotificationPayload,
  getNotificationRequestId,
  isNutritionPlanPayload,
  NOTIFICATIONS_QUERY_KEY,
} from '@/api/notifications';
import type { AppNotification } from '@/api/notifications';
import { isPaymentRequestedType } from '@/api/payments';
import { NotificationRow } from '@/components/notifications/NotificationRow';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Text } from '@/components/Text';
import { Card, Sheet } from '@/components/ui';
import { useInvites } from '@/hooks/useInvites';
import { useMarkNotificationsRead, useNotifications } from '@/hooks/useNotifications';
import { useOpenCheckIn } from '@/hooks/usePendingQuestionnaires';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { isOfflineEmpty, showsError } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The sheet's slide-out animation, so the route is popped only once the sheet is off screen. */
const CLOSE_MS = 280;
/** Share of the screen height the list may use before it scrolls. */
const LIST_HEIGHT_SHARE = 0.6;

function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** Notifications sheet over Today: slides up, closes by tap-away and X; mark read, mark all read, View invite. */
export default function NotificationsSheet() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { height } = useWindowDimensions();
  const queryClient = useQueryClient();
  const notificationsQuery = useNotifications();
  const { data: page, isPending, refetch } = notificationsQuery;
  const { data: invites } = useInvites();
  const { markOne, markAll } = useMarkNotificationsRead();
  const payments = usePaymentsEnabled();
  const openCheckIn = useOpenCheckIn();
  const [visible, setVisible] = useState(true);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Opening the sheet always shows fresh data.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
  }, [queryClient]);

  useEffect(
    () => () => {
      if (closing.current) clearTimeout(closing.current);
    },
    [],
  );

  const items = page?.items ?? [];
  const unreadCount = page?.unreadCount ?? 0;
  const todayStart = startOfToday();
  const today = items.filter((item) => isOnOrAfter(item, todayStart));
  const earlier = items.filter((item) => !isOnOrAfter(item, todayStart));

  const close = () => {
    setVisible(false);
    closing.current = setTimeout(() => router.back(), CLOSE_MS);
  };

  const open = (notification: AppNotification) => {
    if (notification.id && notification.read !== true) markOne(notification.id);
    const requestId = getNotificationRequestId(notification);
    if (isCheckInReminderType(notification.type)) {
      // Close the sheet first so the form (or the notice) opens over Today, not over the sheet.
      router.back();
      void openCheckIn(getNotificationPayload(notification).responseId);
    } else if (isPaymentRequestedType(notification.type) && payments.enabled) router.replace('/payments');
    else if (requestId) router.replace({ pathname: '/request/[id]', params: { id: requestId } });
    else if (isNutritionPlanPayload(getNotificationPayload(notification))) router.replace('/nutrition');
  };

  const viewInvite = (notification: AppNotification, inviteId: string) => {
    if (notification.id && notification.read !== true) markOne(notification.id);
    router.replace({ pathname: '/invite/[id]', params: { id: inviteId } });
  };

  const renderGroup = (label: string, group: AppNotification[], withMarkAll: boolean) =>
    group.length === 0 ? null : (
      <View key={label} style={styles.group}>
        <View style={styles.groupHead}>
          <Text variant="mixSubStrong" color="mu">
            {label}
          </Text>
          {withMarkAll && unreadCount > 0 ? (
            <Pressable accessibilityRole="button" hitSlop={theme.spacing.xs} onPress={() => markAll()}>
              <Text variant="mixSubStrong" style={styles.markAll}>
                {t('notifications.markAllRead')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Card>
          {group.map((notification, index) => {
            const inviteId = getNotificationInviteId(notification);
            const invite = inviteId ? invites?.find((candidate) => candidate.id === inviteId) : undefined;
            return (
              <NotificationRow
                key={notification.id}
                notification={notification}
                invite={invite}
                divider={index > 0}
                onPress={() => open(notification)}
                onViewInvite={(id) => viewInvite(notification, id)}
              />
            );
          })}
        </Card>
      </View>
    );

  return (
    <Sheet visible={visible} title={t('notifications.title')} onClose={close}>
      <OfflineBanner />
      <ScrollView
        style={{ maxHeight: height * LIST_HEIGHT_SHARE }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {isOfflineEmpty(notificationsQuery) ? (
          <Text variant="mixBody" color="mu">
            {t('offline.notSaved.title')}. {t('offline.notSaved.body')}
          </Text>
        ) : showsError(notificationsQuery) ? (
          <Pressable accessibilityRole="button" onPress={() => void refetch()}>
            <Text variant="mixBody" color="mu">
              {t('notifications.error')}
            </Text>
          </Pressable>
        ) : null}
        {!isPending && page !== undefined && items.length === 0 ? (
          <Text variant="mixBody" color="mu">
            {t('notifications.empty')}
          </Text>
        ) : null}
        {renderGroup(t('notifications.groupToday'), today, true)}
        {renderGroup(t('notifications.groupEarlier'), earlier, today.length === 0)}
      </ScrollView>
    </Sheet>
  );
}

function isOnOrAfter(notification: AppNotification, start: number): boolean {
  const at = notification.timestamp ? Date.parse(notification.timestamp) : Number.NaN;
  return !Number.isNaN(at) && at >= start && at < start + DAY_MS;
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    listContent: {
      gap: theme.spacing.xl,
    },
    group: {
      gap: theme.spacing.xs,
    },
    groupHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    markAll: {
      textDecorationLine: 'underline',
    },
  });
