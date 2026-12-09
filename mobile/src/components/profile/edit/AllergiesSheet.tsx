import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import type { Allergen } from '@/api/generated';
import { MAX_CHIPS, MAX_CHIP_LENGTH } from '@/api/onboarding';
import { MAX_JOINED_LIST_LENGTH } from '@/api/onboardingAnswers';
import { ALLERGENS, parseAllergies, serializeAllergies } from '@/components/profile/edit/allergies';
import { SheetCancel, SheetFrame } from '@/components/profile/edit/SheetFrame';
import { Text } from '@/components/Text';
import { AllergenTag, Button, Chip } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type AllergiesSheetProps = {
  visible: boolean;
  /** The stored allergy list; allergen names, legacy option keys and free text. */
  items: string[];
  onChange: (items: string[]) => void;
  onClose: () => void;
};

/** Allergies sheet (board EditAllergiesSheet): allergen tags plus free-text "Something else" entries. */
export function AllergiesSheet({ visible, ...rest }: AllergiesSheetProps) {
  // A fresh content tree per opening, so the draft starts from the stored list.
  return visible ? <OpenSheet {...rest} /> : null;
}

type ErrorKey = 'itemComma' | 'itemTooLong' | 'tooManyItems' | 'listTooLong';

function OpenSheet({ items, onChange, onClose }: Omit<AllergiesSheetProps, 'visible'>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { height } = useWindowDimensions();
  const [draft, setDraft] = useState(() => parseAllergies(items));
  const [text, setText] = useState('');
  const [entryError, setEntryError] = useState<ErrorKey | null>(null);

  const toggle = (allergen: Allergen) =>
    setDraft((current) => ({
      ...current,
      selected: current.selected.includes(allergen)
        ? current.selected.filter((existing) => existing !== allergen)
        : ALLERGENS.filter((candidate) => candidate === allergen || current.selected.includes(candidate)),
    }));

  /** Adds the typed entries to the draft; returns the new extras, or null when one was refused. */
  const commit = (parts: string[]): string[] | null => {
    let extras = draft.extras;
    for (const part of parts) {
      const entry = part.trim();
      if (entry.length === 0) continue;
      if (entry.length > MAX_CHIP_LENGTH) {
        setEntryError('itemTooLong');
        return null;
      }
      if (extras.some((existing) => existing.toLowerCase() === entry.toLowerCase())) continue;
      if (draft.selected.length + extras.length >= MAX_CHIPS) {
        setEntryError('tooManyItems');
        return null;
      }
      extras = [...extras, entry];
    }
    setDraft((current) => ({ ...current, extras }));
    setEntryError(null);
    return extras;
  };

  const onType = (value: string) => {
    if (!value.includes(',')) {
      setText(value);
      setEntryError(null);
      return;
    }
    // A comma finishes an entry and is never kept in the field.
    const parts = value.split(',');
    const rest = parts.pop() ?? '';
    setText(commit(parts) === null ? value.replaceAll(',', '') : rest);
  };

  const submitText = () => {
    if (commit([text]) !== null) setText('');
  };

  const removeExtra = (entry: string) =>
    setDraft((current) => ({ ...current, extras: current.extras.filter((existing) => existing !== entry) }));

  const joinedLength = serializeAllergies(draft).join(',').length;
  const error: ErrorKey | null = entryError ?? (joinedLength > MAX_JOINED_LIST_LENGTH ? 'listTooLong' : null);

  const done = () => {
    const extras = text.trim().length > 0 ? commit([text]) : draft.extras;
    if (extras === null) return;
    const next = serializeAllergies({ selected: draft.selected, extras });
    if (next.join(',').length > MAX_JOINED_LIST_LENGTH) {
      setEntryError('listTooLong');
      return;
    }
    onChange(next);
    onClose();
  };

  return (
    <SheetFrame
      visible
      title={t('editProfile.info.allergies')}
      dismissOnBackdrop
      onClose={onClose}
      action={<SheetCancel onPress={onClose} />}
    >
      <ScrollView
        style={{ maxHeight: height * 0.6 }}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="mixSub" color="mu">
          {t('mixProfile.allergies.hint')}
        </Text>
        <View style={styles.tags}>
          {ALLERGENS.map((allergen) => (
            <AllergenTag
              key={allergen}
              value={allergen}
              selected={draft.selected.includes(allergen)}
              onPress={() => toggle(allergen)}
            />
          ))}
        </View>
        <Text variant="mixSectionLabel" color="mu" accessibilityRole="header" style={styles.label}>
          {t('mixProfile.allergies.somethingElse')}
        </Text>
        <View style={styles.field}>
          {draft.extras.map((entry) => (
            <Chip
              key={entry}
              size="small"
              selected
              label={entry}
              icon={<SymbolView name="xmark" tintColor={theme.colors.onAct} size={theme.sizes.chipRemoveGlyph} />}
              onPress={() => removeExtra(entry)}
            />
          ))}
          <TextInput
            accessibilityLabel={t('mixProfile.allergies.addLabel')}
            placeholder={t('mixProfile.allergies.placeholder')}
            placeholderTextColor={theme.colors.mu}
            value={text}
            onChangeText={onType}
            onSubmitEditing={submitText}
            returnKeyType="done"
            maxLength={MAX_CHIP_LENGTH + 1}
            style={[styles.input, theme.typography.mixInput, { color: theme.colors.ink }]}
          />
        </View>
        {error ? (
          <Text variant="mixSub" color="redI" accessibilityRole="alert">
            {t(`editProfile.errors.${error}`)}
          </Text>
        ) : null}
      </ScrollView>
      <Button label={t('onboarding.sheet.done')} size="full" disabled={error === 'listTooLong'} onPress={done} />
    </SheetFrame>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    body: {
      gap: theme.spacing.md,
    },
    tags: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.snug,
    },
    label: {
      textTransform: 'uppercase',
      paddingTop: theme.spacing.xs,
    },
    field: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: theme.spacing.snug,
      minHeight: theme.sizes.mixInput,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.xs,
      borderRadius: theme.radii.mixInput,
      backgroundColor: theme.colors.soft,
    },
    input: {
      flexGrow: 1,
      minWidth: theme.sizes.measureLabel,
      padding: 0,
    },
  });
