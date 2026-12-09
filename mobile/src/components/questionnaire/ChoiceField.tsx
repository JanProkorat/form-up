import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { OptionRow } from '@/components/questionnaire/OptionRow';
import type { FieldProps } from '@/components/questionnaire/fieldProps';
import { Chip, FormField, OptionCard, SegmentedControl } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const OTHER_MAX_LENGTH = 500;
const COMPACT_MAX_OPTIONS = 4;
const COMPACT_MAX_LABEL = 12;
const CHIP_MAX_LABEL = 22;

/**
 * single_choice and multi_select: a pill track for a few short options, chips for short multi-select options,
 * otherwise rows.
 */
export function ChoiceField({ question, draft, onChange }: FieldProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const multi = question.kind === 'multi_select';
  const compact =
    !multi &&
    !question.allowOther &&
    question.options.length >= 2 &&
    question.options.length <= COMPACT_MAX_OPTIONS &&
    question.options.every((option) => option.length <= COMPACT_MAX_LABEL);
  const chips = multi && question.options.every((option) => option.length <= CHIP_MAX_LABEL);

  if (compact) {
    return (
      <View accessibilityLabel={question.label}>
        <SegmentedControl
          options={question.options.map((option) => ({ value: option, label: option }))}
          value={draft.text}
          onChange={(value) => onChange({ text: value })}
        />
      </View>
    );
  }

  const toggle = (option: string) => {
    if (multi) {
      const picked = draft.selected.includes(option)
        ? draft.selected.filter((item) => item !== option)
        : [...draft.selected, option];
      onChange({ selected: question.options.filter((item) => picked.includes(item)) });
    } else {
      onChange({ text: draft.text === option ? '' : option, otherOn: false });
    }
  };

  const toggleOther = () => {
    if (multi) {
      onChange({ otherOn: !draft.otherOn });
    } else {
      onChange({ otherOn: !draft.otherOn, text: '' });
    }
  };

  const otherField = draft.otherOn ? (
    <FormField
      label={t('questionnaireFill.otherLabel')}
      value={draft.other}
      onChangeText={(other) => onChange({ other })}
      maxLength={OTHER_MAX_LENGTH}
      autoCapitalize="sentences"
      returnKeyType="done"
    />
  ) : null;

  if (chips) {
    return (
      <View style={styles.list}>
        <View style={styles.chips}>
          {question.options.map((option) => (
            <Chip key={option} label={option} selected={draft.selected.includes(option)} onPress={() => toggle(option)} />
          ))}
          {question.allowOther ? (
            <Chip label={t('questionnaireFill.other')} selected={draft.otherOn} onPress={toggleOther} />
          ) : null}
        </View>
        {otherField}
      </View>
    );
  }

  return (
    <View style={styles.list} accessibilityRole={multi ? undefined : 'radiogroup'}>
      {question.options.map((option) =>
        multi ? (
          <OptionRow
            key={option}
            label={option}
            selected={draft.selected.includes(option)}
            onPress={() => toggle(option)}
          />
        ) : (
          <OptionCard
            key={option}
            title={option}
            selected={!draft.otherOn && draft.text === option}
            onPress={() => toggle(option)}
          />
        ),
      )}
      {question.allowOther ? (
        multi ? (
          <OptionRow label={t('questionnaireFill.other')} selected={draft.otherOn} onPress={toggleOther} />
        ) : (
          <OptionCard title={t('questionnaireFill.other')} selected={draft.otherOn} onPress={toggleOther} />
        )
      ) : null}
      {otherField}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    list: {
      gap: theme.spacing.sm,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
  });
