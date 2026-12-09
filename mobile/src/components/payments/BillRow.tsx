import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { isOverdue } from '@/api/payments';
import { CoachInitials } from '@/components/CoachInitials';
import { firstName } from '@/components/invites/format';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { Bill } from './bills';
import { CopyRow } from './CopyRow';
import { QrTile } from './QrTile';
import { compactIban, dueLine, formatMoney, groupIban, periodLabel, shortDay } from './format';

type BillRowProps = {
  bill: Bill;
  /** Role of the coach ("Trainer" or "Nutritionist") when known; tints the initials. */
  role?: string;
  paid: boolean;
  open: boolean;
  onToggle: () => void;
  /** Draws the top hairline; every row after the first in a card sets it. */
  divider?: boolean;
};

const filled = (value: string | null | undefined): value is string => value != null && value !== '';

/** One bill in a card: a tappable summary row that unfolds into the QR code and transfer details (unpaid) or the record (paid). */
export function BillRow({ bill, role, paid, open, onToggle, divider = false }: BillRowProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { payment, coachName, collaborationEnded } = bill;
  const coachFirstName = firstName(coachName);
  const title = [coachFirstName, periodLabel(payment.periodStart, payment.name, i18n.language)]
    .filter(Boolean)
    .join(' · ');
  const amount = formatMoney(payment.amount, payment.currency, i18n.language);
  const due = shortDay(payment.dueDate, i18n.language);
  const paidOn = shortDay(payment.paidOn, i18n.language);
  const overdue = !paid && isOverdue(payment);
  const subtitle = [
    amount,
    paid ? (paidOn ? t('payments.paidOn', { date: paidOn }) : t('payments.paid')) : t('payments.due', { date: due }),
    overdue ? t('payments.overdue') : null,
    collaborationEnded ? t('payments.collaborationEnded') : null,
    payment.isEarlierCollaboration ? t('payments.earlierCollaboration') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.root, divider && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <CoachInitials name={coachName} role={role} />
        <View style={styles.text}>
          <Text variant="mixRowTitle" color={paid ? 'mu' : 'ink'} numberOfLines={1}>
            {title}
          </Text>
          <Text variant="mixSectionLabel" color={overdue ? 'redI' : 'mu'} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
        {paid ? (
          <View style={styles.done}>
            <SymbolView
              name="checkmark"
              weight="bold"
              tintColor={theme.colors.onAccent}
              size={theme.sizes.mixStatusDotGlyph}
            />
          </View>
        ) : null}
        <SymbolView
          name={open ? 'chevron.up' : 'chevron.down'}
          weight="medium"
          tintColor={theme.colors.mu}
          size={theme.sizes.mixChevron}
        />
      </Pressable>
      {open ? (paid ? <PaidDetail bill={bill} /> : <DueDetail bill={bill} coachFirstName={coachFirstName} />) : null}
    </View>
  );
}

function DueDetail({ bill, coachFirstName }: { bill: Bill; coachFirstName: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { payment } = bill;
  // The API sends null for absent fields, so null and '' both mean "not there".
  const { iban, variableSymbol, message, qrPayload } = payment;
  const hasQr = filled(qrPayload);
  const rows = [
    filled(iban)
      ? { key: 'iban', label: t('payments.account'), value: groupIban(iban), copyValue: compactIban(iban) }
      : null,
    filled(variableSymbol)
      ? { key: 'vs', label: t('payments.variableSymbol'), value: variableSymbol, copyValue: undefined }
      : null,
    filled(message) ? { key: 'message', label: t('payments.message'), value: message, copyValue: undefined } : null,
  ].filter((row) => row !== null);

  return (
    <View style={styles.body}>
      <View style={styles.amountBlock}>
        <Text variant="mixNum" style={styles.amount}>
          {formatMoney(payment.amount, payment.currency, i18n.language)}
        </Text>
        <Text variant="mixSub" color="mu">
          {dueLine(t, payment.dueDate, payment.discountLabel, payment.isCustomPrice, i18n.language)}
        </Text>
      </View>
      {hasQr ? <QrTile payload={qrPayload} accessibilityLabel={t('payments.qrLabel')} /> : null}
      <Text variant="mixSub" color="mu" style={styles.caption}>
        {t(hasQr ? 'payments.scan' : 'payments.transfer', { name: coachFirstName })}
      </Text>
      {rows.length > 0 ? (
        <View style={styles.details}>
          {rows.map((row, index) => (
            <CopyRow key={row.key} label={row.label} value={row.value} copyValue={row.copyValue} divider={index > 0} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PaidDetail({ bill }: { bill: Bill }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { payment, coachName } = bill;
  const paidOn = shortDay(payment.paidOn, i18n.language);
  const { iban, variableSymbol } = payment;
  const rows = [
    { key: 'due', label: t('payments.dueLabel'), value: shortDay(payment.dueDate, i18n.language) },
    {
      key: 'paid',
      label: t('payments.paidLabel'),
      value: [paidOn, t('payments.markedBy', { name: firstName(coachName) })].filter(Boolean).join(' · '),
    },
    // Old or waived bills carry no bank details, so those rows are left out.
    filled(iban) ? { key: 'iban', label: t('payments.account'), value: groupIban(iban) } : null,
    filled(variableSymbol) ? { key: 'vs', label: t('payments.symbol'), value: variableSymbol } : null,
  ].filter((row) => row !== null);

  return (
    <View style={styles.record}>
      {rows.map((row) => (
        <View key={row.key} style={styles.recordRow}>
          <Text variant="mixSectionLabel" color="mu">
            {row.label}
          </Text>
          <Text variant="mixSectionLabel" color="mu" selectable style={styles.recordValue}>
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      paddingVertical: theme.spacing.xs,
    },
    divider: {
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRowTwo,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair / 2,
    },
    done: {
      width: theme.sizes.mixStatusDot,
      height: theme.sizes.mixStatusDot,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.done,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      gap: theme.spacing.lg,
      paddingTop: theme.spacing.xs,
      paddingBottom: theme.spacing.md,
    },
    amountBlock: {
      gap: theme.spacing.xxs,
    },
    amount: {
      fontVariant: ['tabular-nums'],
    },
    caption: {
      textAlign: 'center',
    },
    details: {
      paddingLeft: theme.spacing.xl,
      paddingRight: theme.spacing.md,
      borderRadius: theme.radii.mixCard,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
    },
    record: {
      paddingBottom: theme.spacing.xs,
    },
    recordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRow,
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    recordValue: {
      flexShrink: 1,
      textAlign: 'right',
    },
  });
