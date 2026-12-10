import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { PaymentCurrency } from '@/api/generated';
import { CoachInitials } from '@/components/CoachInitials';
import { firstName } from '@/components/invites/format';
import { formatMoney, shortDay } from '@/components/payments/format';
import { Text } from '@/components/Text';
import type { TodoItem } from '@/components/today/tasks/todoItems';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const DAY_MS = 24 * 60 * 60 * 1000;

type RequestCopy = {
  title: string;
  caption?: string;
  /** Red caption: only for an overdue payment. */
  alarm?: boolean;
  action: string;
};

const join = (parts: readonly (string | undefined)[]): string | undefined => {
  const text = parts.filter((part): part is string => Boolean(part)).join(' · ');
  return text === '' ? undefined : text;
};

/** Title, caption and button label of one request; a new kind of to-do fails to compile until it is added here. */
export function requestCopy(t: TFunction, language: string, item: TodoItem): RequestCopy {
  const coach = firstName(item.coachName?.trim());
  switch (item.kind) {
    case 'checkIn': {
      const due = item.dueAt ? new Date(item.dueAt) : null;
      const when = due && !Number.isNaN(due.getTime()) ? due.toLocaleDateString(language, { weekday: 'short' }) : '';
      return {
        title: t('requests.kind.checkIn'),
        caption: join([coach, when ? t('requests.by', { when }) : undefined]),
        action: t('requests.actions.fillIn'),
      };
    }
    case 'form': {
      const total = item.questionCount ?? 0;
      const started = (item.answeredCount ?? 0) > 0 && total > 0;
      return {
        title: t('requests.kind.form'),
        caption: join([
          coach,
          started
            ? t('requests.progress', { done: item.answeredCount, total })
            : total > 0
              ? t('requests.questions', { count: total })
              : undefined,
        ]),
        action: t(started ? 'requests.actions.goOn' : 'requests.actions.start'),
      };
    }
    case 'photos': {
      const running = item.mode === 'everyDay' && item.day !== undefined && item.total !== undefined;
      return {
        title: t('requests.kind.photos'),
        caption: join([
          coach,
          running
            ? t('requests.dayOf', { day: item.day, total: item.total })
            : item.mode === 'everyDay'
              ? item.days
                ? t('requests.days', { count: item.days })
                : t('requests.everyDay')
              : t('requests.once'),
        ]),
        action: t(running && item.sentToday ? 'requests.actions.view' : 'requests.actions.add'),
      };
    }
    case 'payment': {
      const date = shortDay(item.dueDate, language);
      const amount = formatMoney(item.amount, item.currency as PaymentCurrency | undefined, language);
      return {
        title: t('requests.kind.payment'),
        caption: item.overdue
          ? join([t('requests.overdue'), coach])
          : join([coach, amount, date ? t('requests.byDate', { date }) : undefined]),
        alarm: item.overdue,
        action: t('requests.actions.pay'),
      };
    }
    case 'invite': {
      const expires = item.expiresAt ? Date.parse(item.expiresAt) : Number.NaN;
      const days = Number.isNaN(expires) ? undefined : Math.max(Math.ceil((expires - Date.now()) / DAY_MS), 0);
      return {
        title: t('requests.kind.invite'),
        caption: join([coach, days !== undefined ? t('requests.daysLeft', { count: days }) : undefined]),
        action: t('requests.actions.view'),
      };
    }
    case 'proposal':
      return {
        title: t('requests.kind.proposal'),
        caption: coach || undefined,
        action: t('requests.actions.view'),
      };
    case 'weight':
      return {
        title: t('requests.kind.weight'),
        caption: t('requests.weightSub'),
        action: t('requests.actions.log'),
      };
  }
}

type RequestRowProps = {
  item: TodoItem;
  onPress: () => void;
};

/** One request as a card: tinted icon, title, caption and an ink pill button (board `Requests`). */
export function RequestRow({ item, onPress }: RequestRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const copy = requestCopy(t, i18n.language, item);

  return (
    <View style={[styles.card, copy.alarm && styles.alarm]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={join([copy.title, copy.caption]) ?? copy.title}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <RequestIcon item={item} />
        <View style={styles.text}>
          <Text variant="mixRowTitle" numberOfLines={2}>
            {copy.title}
          </Text>
          {copy.caption ? (
            <Text variant="mixSectionLabel" color={copy.alarm ? 'redI' : 'mu'} numberOfLines={1}>
              {copy.caption}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Button label={copy.action} onPress={onPress} />
    </View>
  );
}

function RequestIcon({ item }: { item: TodoItem }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { colors } = theme;
  const area = item.role === 'Nutritionist' ? { tile: colors.gT, glyph: colors.gI } : { tile: colors.oT, glyph: colors.oI };
  const alarm = { tile: colors.rT, glyph: colors.rI };

  const circle = (symbol: SFSymbol, tone: { tile: string; glyph: string }) => (
    <View style={[styles.tile, { backgroundColor: tone.tile }]}>
      <SymbolView name={symbol} weight="medium" tintColor={tone.glyph} size={theme.sizes.paymentGlyph} />
    </View>
  );

  switch (item.kind) {
    case 'checkIn':
    case 'form':
      return circle('list.clipboard', area);
    case 'photos':
      return circle('photo.badge.plus', area);
    case 'payment':
      return circle('qrcode', alarm);
    case 'weight':
      return circle('scalemass', alarm);
    case 'invite':
      return (
        <View style={styles.slot}>
          <CoachInitials name={item.coachName} role={item.coachRole} />
        </View>
      );
    case 'proposal':
      return (
        <View style={styles.slot}>
          <CoachInitials name={item.coachName} role={item.role} />
        </View>
      );
  }
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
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
    alarm: {
      borderWidth: theme.sizes.selectionRing,
      borderColor: theme.colors.redI,
    },
    main: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair / 2,
    },
    slot: {
      width: theme.sizes.coachAvatar,
      alignItems: 'center',
    },
    tile: {
      width: theme.sizes.coachAvatar,
      height: theme.sizes.coachAvatar,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
