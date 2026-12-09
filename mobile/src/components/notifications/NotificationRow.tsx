import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { isCheckInReminderType } from '@/api/checkIns';
import type { ClientInvite } from '@/api/invites';
import {
  getNotificationInviteId,
  getNotificationPayload,
  getNotificationRequestId,
  isNutritionPlanPayload,
} from '@/api/notifications';
import type { AppNotification } from '@/api/notifications';
import { isPaymentRequestedType } from '@/api/payments';
import { relativeTime } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type NotificationRowProps = {
  notification: AppNotification;
  /** The matching pending invite, when the notification is an invitation that is still open. */
  invite: ClientInvite | undefined;
  /** Draws the hairline above the row; the first row of a card leaves it off. */
  divider?: boolean;
  onPress: () => void;
  onViewInvite: (inviteId: string) => void;
};

/** What a notification is about: its glyph and whether it belongs to the nutrition area (green tile). */
function look(notification: AppNotification): { symbol: SFSymbol; nutrition: boolean } {
  const payload = getNotificationPayload(notification);
  if (isCheckInReminderType(notification.type)) return { symbol: 'list.clipboard', nutrition: false };
  if (isNutritionPlanPayload(payload)) return { symbol: 'fork.knife', nutrition: true };
  if (isPaymentRequestedType(notification.type)) return { symbol: 'qrcode', nutrition: false };
  if (getNotificationInviteId(notification)) return { symbol: 'flag', nutrition: false };
  if (getNotificationRequestId(notification)) return { symbol: 'person', nutrition: false };
  return { symbol: 'bell', nutrition: false };
}

/** One notification as a card row: icon tile, title, time, unread dot and, for an open invite, View invite. */
export function NotificationRow({ notification, invite, divider = false, onPress, onViewInvite }: NotificationRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const unread = notification.read !== true;
  const inviteId = getNotificationInviteId(notification);
  const preview = invite?.message?.trim() || notification.body;
  const { symbol, nutrition } = look(notification);
  const time = relativeTime(t, notification.timestamp);

  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${unread ? `${t('notifications.unread')}. ` : ''}${notification.title ?? ''}`}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={[styles.tile, { backgroundColor: nutrition ? theme.colors.gT : theme.colors.rT }]}>
          <SymbolView
            name={symbol}
            weight="medium"
            tintColor={nutrition ? theme.colors.gI : theme.colors.rI}
            size={theme.sizes.mixIconTileGlyph}
          />
        </View>
        <View style={styles.copy}>
          <Text variant="mixCardTitle" numberOfLines={2}>
            {notification.title}
          </Text>
          <Text variant="mixSub" color="mu" numberOfLines={1}>
            {[preview, time].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {unread ? <View style={styles.dot} /> : null}
      </Pressable>
      {invite && inviteId ? (
        <View style={styles.action}>
          <Button
            label={t('notifications.viewInvite')}
            size="small"
            onPress={() => onViewInvite(inviteId)}
          />
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      paddingVertical: theme.spacing.md,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    main: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    tile: {
      width: theme.sizes.coachAvatarSmall,
      height: theme.sizes.coachAvatarSmall,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    dot: {
      width: theme.sizes.unreadDot,
      height: theme.sizes.unreadDot,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.red,
    },
    action: {
      alignItems: 'flex-start',
      paddingLeft: theme.sizes.coachAvatarSmall + theme.spacing.md,
      paddingTop: theme.spacing.xs,
    },
  });
