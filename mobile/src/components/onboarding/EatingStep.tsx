import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ALLERGENS, DIETS, LIMITS, MEALS_PER_DAY } from '@/api/onboarding';
import { ChipList } from '@/components/onboarding/ChipList';
import { NumberScale } from '@/components/onboarding/NumberScale';
import { SegmentPick } from '@/components/onboarding/SegmentPick';
import { StepBody, StepGroup } from '@/components/onboarding/StepBody';
import { StepLabel } from '@/components/onboarding/StepLabel';
import type { StepProps } from '@/components/onboarding/stepProps';
import { AllergenTag, DietTag } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export function EatingStep({ form, openSheet }: StepProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { answers, set, setList, toggleDiet, toggleAllergen } = form;

  return (
    <StepBody>
      <StepGroup>
        <StepLabel label={t('onboarding.eating.mealsLabel')} />
        <SegmentPick
          options={MEALS_PER_DAY.map((value) => ({ value, label: t(`onboarding.eating.meals.${value}`) }))}
          value={answers.mealsPerDay}
          onChange={(value) => set('mealsPerDay', value)}
        />
      </StepGroup>
      <StepGroup>
        <StepLabel label={t('onboarding.eating.styleLabel')} aside={t('onboarding.eating.pickAnyOrNone')} />
        <View style={styles.tags}>
          {DIETS.map((diet) => (
            <DietTag
              key={diet}
              value={diet}
              selected={answers.diets.includes(diet)}
              onPress={() => toggleDiet(diet)}
            />
          ))}
        </View>
      </StepGroup>
      <StepGroup>
        <StepLabel label={t('onboarding.chips.allergies.label')} aside={t('onboarding.eating.allergiesNote')} />
        <View style={styles.tags}>
          {ALLERGENS.map((allergen) => (
            <AllergenTag
              key={allergen}
              value={allergen}
              selected={answers.lists.allergies.includes(allergen)}
              onPress={() => toggleAllergen(allergen)}
            />
          ))}
        </View>
      </StepGroup>
      <ChipList
        label={t('onboarding.chips.dislikes.label')}
        addLabel={t('onboarding.chips.dislikes.add')}
        items={answers.lists.dislikes}
        onRemove={(index) =>
          setList(
            'dislikes',
            answers.lists.dislikes.filter((_, at) => at !== index),
          )
        }
        onAdd={() => openSheet('dislikes')}
      />
      <StepGroup>
        <StepLabel label={t('onboarding.eating.ratingLabel')} aside={t('onboarding.optional')} />
        <NumberScale
          min={LIMITS.dietRating.min}
          max={LIMITS.dietRating.max}
          value={answers.dietRating}
          onChange={(value) => set('dietRating', value)}
          accessibilityLabel={t('onboarding.eating.ratingLabel')}
          low={t('onboarding.eating.ratingLow')}
          high={t('onboarding.eating.ratingHigh')}
        />
      </StepGroup>
    </StepBody>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    tags: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.xs,
    },
  });
