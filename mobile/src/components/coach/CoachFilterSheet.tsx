import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, FormField, SectionLabel, Sheet } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type CoachFilterSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** The name search as typed; the screen debounces it. */
  name: string;
  onChangeName: (value: string) => void;
  online: boolean;
  onToggleOnline: () => void;
  /** "Open now": only coaches accepting new clients. */
  acceptingOnly: boolean;
  onToggleAccepting: () => void;
  specialties: readonly string[];
  specialization: string | undefined;
  onSelectSpecialization: (value: string | undefined) => void;
  /** Result count shown on the close button. */
  count: number;
  /** Clears the name and every filter. */
  onReset: () => void;
  canReset: boolean;
};

/** Search and filters behind the round search button: name, Online, Open now and the specialties. */
export function CoachFilterSheet({
  visible,
  onClose,
  name,
  onChangeName,
  online,
  onToggleOnline,
  acceptingOnly,
  onToggleAccepting,
  specialties,
  specialization,
  onSelectSpecialization,
  count,
  onReset,
  canReset,
}: CoachFilterSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <Sheet visible={visible} title={t('coachSearch.filterTitle')} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <FormField
          label={t('coachSearch.searchLabel')}
          value={name}
          onChangeText={onChangeName}
          placeholder={t('coachSearch.searchPlaceholder')}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={100}
        />
        <View style={styles.group}>
          <SectionLabel>{t('coachSearch.filtersLabel')}</SectionLabel>
          <View style={styles.chips}>
            <Chip label={t('coachSearch.filters.online')} selected={online} onPress={onToggleOnline} />
            <Chip label={t('coachSearch.filterOpen')} selected={acceptingOnly} onPress={onToggleAccepting} />
            {specialties.map((value) => (
              <Chip
                key={value}
                label={value}
                selected={specialization === value}
                onPress={() => onSelectSpecialization(specialization === value ? undefined : value)}
              />
            ))}
          </View>
        </View>
        <View style={styles.actions}>
          {canReset ? <Button label={t('coachSearch.reset')} variant="soft" onPress={onReset} /> : null}
          <Button label={t('coachSearch.show', { count })} size="full" onPress={onClose} style={styles.show} />
        </View>
      </ScrollView>
    </Sheet>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.xl,
      paddingBottom: theme.spacing.xs,
    },
    group: {
      gap: theme.spacing.xs,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    show: {
      flex: 1,
    },
  });
