import { StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { CooperationCardStatus } from '@/api/generated';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Colors, Theme } from '@/theme';

export type EventCardKind = 'invite' | 'request' | 'proposal';
export type EventCardDomain = 'training' | 'nutrition' | 'both';

type EventCardProps = {
  kind: EventCardKind;
  status: CooperationCardStatus;
  /** The coach's first name, for the "Waiting for ..." line. */
  name: string;
  /** The coach's role: the icon is orange for training (also both) and green for nutrition. */
  domain: EventCardDomain;
  /** Second line: coach and package, or the scope when the package is unknown. */
  detail: string;
  /** Opens the invite or proposal; set only while it is open for the client. */
  onView?: () => void;
  /** Withdraws the pending request the client sent. */
  onWithdraw?: () => void;
  withdrawing?: boolean;
};

const KIND_SYMBOLS: Record<EventCardKind, SFSymbol> = {
  invite: 'envelope',
  request: 'paperplane',
  proposal: 'flag',
};

const OUTCOME: Record<
  Exclude<CooperationCardStatus, CooperationCardStatus.Pending>,
  { symbol: SFSymbol; color: keyof Colors }
> = {
  [CooperationCardStatus.Accepted]: { symbol: 'checkmark', color: 'done' },
  [CooperationCardStatus.Declined]: { symbol: 'xmark', color: 'mu' },
  [CooperationCardStatus.Cancelled]: { symbol: 'minus.circle', color: 'mu' },
  [CooperationCardStatus.Expired]: { symbol: 'clock', color: 'mu' },
};

/** Invite, request or proposal card of a chat: its button while open, its outcome once answered. */
export function EventCard({ kind, status, name, domain, detail, onView, onWithdraw, withdrawing }: EventCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const pending = status === CooperationCardStatus.Pending;
  const nutrition = domain === 'nutrition';
  const tile = nutrition ? theme.colors.gT : theme.colors.oT;
  const glyph = nutrition ? theme.colors.gI : theme.colors.oI;
  const heading =
    kind === 'request' && pending ? t('chat.card.heading.requestSent') : t(`chat.card.heading.${kind}`);
  const outcome = pending ? undefined : OUTCOME[status];

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: tile }]}>
          <SymbolView name={KIND_SYMBOLS[kind]} weight="medium" tintColor={glyph} size={theme.sizes.coachGlyph} />
        </View>
        <View style={styles.copy}>
          <Text variant="mixRowTitle" numberOfLines={1}>
            {heading}
          </Text>
          {detail ? (
            <Text variant="mixSub" color="mu" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {pending && onView ? (
          <Button
            label={t(kind === 'proposal' ? 'invites.viewProposal' : 'invites.viewInvite')}
            size="small"
            onPress={onView}
          />
        ) : null}
        {pending && onWithdraw ? (
          <Button
            label={t('chat.card.withdraw', { name })}
            variant="outlined"
            size="small"
            disabled={withdrawing}
            onPress={onWithdraw}
          />
        ) : null}
        {outcome ? (
          <View style={styles.outcome}>
            <SymbolView name={outcome.symbol} weight="semibold" tintColor={theme.colors[outcome.color]} size={theme.sizes.rowGlyph} />
            <Text variant="mixSectionLabel" color={outcome.color}>
              {t(`chat.card.outcome.${status}`)}
            </Text>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      paddingVertical: theme.spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    icon: {
      width: theme.sizes.coachAvatar,
      height: theme.sizes.coachAvatar,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
    outcome: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
  });
