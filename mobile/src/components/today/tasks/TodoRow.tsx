import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { PaymentCurrency } from '@/api/generated';
import { firstName } from '@/components/invites/format';
import { formatMoney, shortDay } from '@/components/payments/format';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import { MixAvatar } from '../mix/MixAvatar';

import type { TodoItem } from './todoItems';

const DAY_MS = 24 * 60 * 60 * 1000;

type Copy = { title: string; subtitle?: string; action: string };

const join = (parts: readonly (string | undefined)[]): string | undefined => {
  const text = parts.filter((part): part is string => Boolean(part)).join(' · ');
  return text === '' ? undefined : text;
};

/** Title, second line and button label of one to-do. */
export function todoCopy(t: TFunction, language: string, item: TodoItem): Copy {
  const coach = firstName(item.coachName?.trim());
  switch (item.kind) {
    case 'checkIn': {
      const due = item.dueAt ? new Date(item.dueAt) : null;
      const when = due && !Number.isNaN(due.getTime()) ? due.toLocaleDateString(language, { weekday: 'short' }) : '';
      return {
        title: t('todayMix.tasks.checkIn.title'),
        subtitle: join([coach, when ? t('todayMix.tasks.checkIn.by', { when }) : undefined]),
        action: t('todayMix.tasks.actions.fillIn'),
      };
    }
    case 'form':
      return {
        title: coach ? t('todayMix.tasks.form.title', { name: coach }) : t('todayMix.tasks.form.titleNoName'),
        subtitle:
          item.questionCount && item.questionCount > 0
            ? t('todayMix.tasks.form.questions', { count: item.questionCount })
            : undefined,
        action: t('todayMix.tasks.actions.start'),
      };
    case 'photos':
      if (item.mode === 'everyDay' && item.day !== undefined && item.total !== undefined) {
        return {
          title: t('todayMix.tasks.photos.day', { day: item.day }),
          subtitle: t(item.sentToday ? 'todayMix.tasks.photos.dayDone' : 'todayMix.tasks.photos.dayOpen', {
            total: item.total,
          }),
          action: t(item.sentToday ? 'todayMix.tasks.actions.view' : 'todayMix.tasks.actions.add'),
        };
      }
      if (item.mode === 'everyDay') {
        return {
          title: t('todayMix.tasks.photos.everyDay'),
          subtitle: join([coach, item.days ? t('todayMix.tasks.photos.days', { count: item.days }) : undefined]),
          action: t('todayMix.tasks.actions.add'),
        };
      }
      return {
        title: t('todayMix.tasks.photos.once'),
        subtitle: coach || undefined,
        action: t('todayMix.tasks.actions.add'),
      };
    case 'payment': {
      const date = shortDay(item.dueDate, language);
      const amount = formatMoney(item.amount, item.currency as PaymentCurrency | undefined, language);
      return {
        title: coach ? t('todayMix.tasks.payment.title', { name: coach }) : t('todayMix.tasks.payment.titleNoName'),
        subtitle: item.overdue
          ? join([amount, item.daysLate > 0 ? t('todayMix.tasks.payment.late', { count: item.daysLate }) : undefined])
          : join([amount, date ? t('todayMix.tasks.payment.by', { date }) : undefined]),
        action: t('todayMix.tasks.actions.pay'),
      };
    }
    case 'invite': {
      const expires = item.expiresAt ? Date.parse(item.expiresAt) : Number.NaN;
      const days = Number.isNaN(expires) ? undefined : Math.max(Math.ceil((expires - Date.now()) / DAY_MS), 0);
      return {
        title: t('todayMix.tasks.invite.title'),
        subtitle: join([
          coach,
          item.coachRole,
          days !== undefined ? t('todayMix.tasks.invite.daysLeft', { count: days }) : undefined,
        ]),
        action: t('todayMix.tasks.actions.view'),
      };
    }
    case 'proposal':
      return {
        title: t('todayMix.tasks.proposal.title'),
        subtitle: coach || undefined,
        action: t('todayMix.tasks.actions.view'),
      };
    case 'weight':
      return {
        title: t('todayMix.tasks.weight.title'),
        subtitle: t('todayMix.tasks.weight.sub'),
        action: t('todayMix.tasks.actions.log'),
      };
  }
}

const symbols: Partial<Record<TodoItem['kind'], SFSymbol>> = {
  checkIn: 'list.clipboard',
  form: 'list.clipboard',
  payment: 'qrcode',
  weight: 'scalemass',
};

type TodoRowProps = {
  item: TodoItem;
  onPress: () => void;
};

/** One task as a card: icon tile for who asked, title, second line and its own button (board `TodayTasks`). */
export function TodoRow({ item, onPress }: TodoRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const copy = todoCopy(t, i18n.language, item);
  const overdue = item.kind === 'payment' && item.overdue;

  return (
    <View style={[styles.card, overdue && styles.overdue]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={join([copy.title, copy.subtitle]) ?? copy.title}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <TodoIcon item={item} />
        <View style={styles.text}>
          <Text variant="mixRowTitle" numberOfLines={2}>
            {copy.title}
          </Text>
          {copy.subtitle ? (
            <Text variant="mixSub" color="mu" numberOfLines={1}>
              {copy.subtitle}
            </Text>
          ) : null}
        </View>
        {overdue ? (
          <View style={styles.overduePill}>
            <Text variant="mixPill" color="redI">
              {t('todayMix.tasks.payment.overdue').toUpperCase()}
            </Text>
          </View>
        ) : null}
      </Pressable>
      <Button label={copy.action} onPress={onPress} />
    </View>
  );
}

function TodoIcon({ item }: { item: TodoItem }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  if (item.kind === 'invite' || item.kind === 'proposal') {
    return <MixAvatar name={item.coachName} role={item.role} tone="soft" size={theme.sizes.coachAvatar} />;
  }
  const symbol: SFSymbol =
    symbols[item.kind] ?? (item.kind === 'photos' && item.mode === 'everyDay' ? 'photo.badge.plus' : 'camera');
  const tone =
    item.kind === 'weight'
      ? { tile: theme.colors.rT, glyph: theme.colors.rI }
      : item.role === 'Nutritionist'
        ? { tile: theme.colors.gT, glyph: theme.colors.gI }
        : { tile: theme.colors.oT, glyph: theme.colors.oI };
  return (
    <View style={[styles.tile, { backgroundColor: tone.tile }]}>
      <SymbolView name={symbol} weight="medium" tintColor={tone.glyph} size={theme.sizes.paymentGlyph} />
    </View>
  );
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
    overdue: {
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
    tile: {
      width: theme.sizes.coachAvatar,
      height: theme.sizes.coachAvatar,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    overduePill: {
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.hair,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.borderStrong,
      borderColor: theme.colors.redI,
    },
  });
