import { ScrollView, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { formatShortDate, localToday } from '@/components/nutrition/plan/model';
import { Text } from '@/components/Text';
import { Button, Sheet } from '@/components/ui';
import { coveredCollaborations } from '@/components/today/collaborationRoles';
import { useCollaborations } from '@/hooks/useCollaborations';
import type { DroppedEntry, EntryLabel, SyncConflict } from '@/lib/outbox/types';
import { useDroppedEntries, useSyncConflicts } from '@/stores/outbox';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** "27 Oct" in the app language, from the ISO time the user acted. */
const dayLabel = (language: string, iso: string | undefined, fallbackIso: string): string => {
  const time = Date.parse(iso ?? fallbackIso);
  return formatShortDate(language, localToday(new Date(Number.isNaN(time) ? Date.parse(fallbackIso) : time)));
};

type NoticeRowProps = {
  tone: 'info' | 'caution';
  title: string;
  body: string;
  first: boolean;
};

function NoticeRow({ tone, title, body, first }: NoticeRowProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const caution = tone === 'caution';

  return (
    <View accessible accessibilityLabel={`${title}. ${body}`} style={[styles.row, !first && styles.divider]}>
      <View style={[styles.badge, caution && styles.badgeCaution]}>
        <SymbolView
          name={caution ? 'flag' : 'arrow.triangle.2.circlepath'}
          weight="medium"
          tintColor={caution ? theme.colors.rI : theme.colors.ink}
          size={theme.sizes.noticeGlyph}
        />
      </View>
      <View style={styles.copy}>
        <Text variant="mixRowTitle">{title}</Text>
        <Text variant="mixSub" color="mu">
          {body}
        </Text>
      </View>
    </View>
  );
}

type SyncNoticeSheetProps = {
  visible: boolean;
  /** Backdrop tap and the Android back button: closes the sheet and keeps the notice. */
  onClose: () => void;
  /** "Got it": clears the notice for good. */
  onAcknowledge: () => void;
};

/** The full account of the offline writes that did not go through as the client made them. */
export function SyncNoticeSheet({ visible, onClose, onAcknowledge }: SyncNoticeSheetProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const language = i18n.language;
  const conflicts = useSyncConflicts();
  const dropped = useDroppedEntries();
  const collaborations = useCollaborations();

  // A plan conflict is only ever reported to the plan's author, the client's nutritionist.
  const nutritionistName = coveredCollaborations(collaborations.data ?? [])
    .filter((entry) => entry.roles.includes('Nutritionist'))
    .map((entry) => (entry.collaboration.professionalName ?? '').trim().split(/\s+/)[0] ?? '')
    .find((name) => name !== '');
  const who = nutritionistName ?? t('offlineSync.who');

  const mealName = (label: EntryLabel): string => {
    if (!label.mealKind) return t('offlineSync.mealFallback');
    const name = t(`nutritionMeal.kind.${label.mealKind}`);
    // The sentence reads "changed lunch"; German nouns keep their capital.
    return language.startsWith('en') ? name.toLowerCase() : name;
  };

  const conflictRow = (conflict: SyncConflict) => ({
    key: `conflict-${conflict.id}`,
    tone: 'info' as const,
    title: t(`offlineSync.conflict.${conflict.kind}.title`, {
      who,
      meal: mealName(conflict.label),
      date: dayLabel(language, conflict.label.date, conflict.at),
    }),
    body: t(`offlineSync.conflict.${conflict.kind}.body`),
  });

  const droppedBody = (entry: DroppedEntry): string => {
    const date = dayLabel(language, entry.label?.date, entry.at);
    const name = entry.label?.name ?? (entry.label?.mealKind ? t(`nutritionMeal.kind.${entry.label.mealKind}`) : '');
    const subject =
      name === ''
        ? t(`offlineSync.dropped.subject.${entry.kind}`, { date })
        : t('offlineSync.dropped.subjectNamed', { name, date });
    return t(`offlineSync.dropped.reason.${entry.reason}`, { subject });
  };

  // One row with a counted title; each entry's reason is a line under it.
  const droppedRows =
    dropped.length === 0
      ? []
      : [
          {
            key: 'dropped',
            tone: 'caution' as const,
            title: t('offlineSync.dropped.title', { count: dropped.length }),
            body: dropped.map(droppedBody).join('\n'),
          },
        ];

  const rows = [...conflicts.map(conflictRow), ...droppedRows];
  const hasConflicts = conflicts.length > 0;

  return (
    <Sheet visible={visible} title={hasConflicts ? t('offlineSync.title') : t('offlineSync.titleDropped')} onClose={onClose}>
      <View style={styles.body}>
        {hasConflicts ? (
          <Text variant="mixBody" color="mu">
            {t('offlineSync.subtitle', { who })}
          </Text>
        ) : null}
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {rows.map((row, index) => (
            <NoticeRow key={row.key} tone={row.tone} title={row.title} body={row.body} first={index === 0} />
          ))}
        </ScrollView>
        <Button label={t('offlineSync.gotIt')} variant="ink" size="full" onPress={onAcknowledge} />
      </View>
    </Sheet>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    body: {
      gap: theme.spacing.md,
    },
    list: {
      flexGrow: 0,
      maxHeight: theme.sizes.syncSheetListMax,
    },
    row: {
      flexDirection: 'row',
      gap: theme.spacing.md,
      paddingBottom: theme.spacing.md,
    },
    divider: {
      paddingTop: theme.spacing.md,
      borderTopWidth: theme.sizes.border,
      borderTopColor: theme.colors.line,
    },
    badge: {
      width: theme.sizes.mixIconTile,
      height: theme.sizes.mixIconTile,
      flexShrink: 0,
      borderRadius: theme.radii.field,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
    },
    badgeCaution: {
      backgroundColor: theme.colors.rT,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
  });
