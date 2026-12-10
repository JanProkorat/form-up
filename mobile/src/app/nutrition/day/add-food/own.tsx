import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorStatus } from '@/api/errors';
import type { CreateOwnFoodRequest, FoodSummary } from '@/api/generated';
import {
  MEAL_LOCKED,
  OWN_FOOD_MAX_GRAMS,
  OWN_FOOD_MAX_NAME_LENGTH,
  PAST_DAY_LOCKED,
  getTopLevelErrorCode,
} from '@/api/nutrition';
import { MixHeader } from '@/components/MixHeader';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, FormField } from '@/components/ui';
import { useCreateOwnFood } from '@/hooks/useCreateOwnFood';
import { useAddOffPlanFood } from '@/hooks/useOffPlanFood';
import { newClientId } from '@/lib/outbox/id';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type NutrientKey = 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber';
const NUTRIENT_ROWS: NutrientKey[][] = [['kcal', 'protein'], ['carbs', 'fat'], ['fiber']];

/** A typed number, accepting a decimal comma; NaN when the text is not a number. */
const parseNumber = (text: string): number => Number(text.trim().replace(',', '.'));

/** Optional nutrient: empty is fine (undefined), otherwise it must be a number of at least zero. */
const parseNutrient = (text: string): { ok: boolean; value?: number } => {
  if (text.trim() === '') return { ok: true };
  const value = parseNumber(text);
  return Number.isFinite(value) && value >= 0 ? { ok: true, value } : { ok: false };
};

/** Add food, own food: name, amount and optional nutrition, created and then logged at once. */
export default function OwnFoodScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme);
  const params = useLocalSearchParams<{ mealId?: string; from?: string }>();
  const create = useCreateOwnFood();
  const add = useAddOffPlanFood();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [open, setOpen] = useState(false);
  const [nutrients, setNutrients] = useState<Record<NutrientKey, string>>({
    kcal: '',
    protein: '',
    carbs: '',
    fat: '',
    fiber: '',
  });
  const [error, setError] = useState<'create' | 'locked' | 'log' | null>(null);
  // Once the food exists it is kept here, so a retry of the log step never creates a second one.
  const created = useRef<FoodSummary | null>(null);
  const entryId = useRef(newClientId());
  const [locked, setLocked] = useState(false);

  const mealId = typeof params.mealId === 'string' ? params.mealId : undefined;
  const grams = parseNumber(amount);
  const parsed = NUTRIENT_ROWS.flat().map((key) => [key, parseNutrient(nutrients[key])] as const);
  const valid =
    name.trim().length > 0 &&
    name.trim().length <= OWN_FOOD_MAX_NAME_LENGTH &&
    Number.isFinite(grams) &&
    grams > 0 &&
    grams <= OWN_FOOD_MAX_GRAMS &&
    parsed.every(([, result]) => result.ok);
  const busy = create.isPending || add.isPending;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition'));

  const log = (food: FoodSummary) => {
    add.mutate(
      { entryId: entryId.current, food, amountGrams: grams, ...(mealId ? { mealId } : {}) },
      {
        // Same stack as the amount screen: [meal, search, own] from a meal, search is the root from the tab.
        onSuccess: () => (params.from === 'meal' ? router.dismiss(2) : router.dismissTo('/nutrition')),
        onError: (failure) => {
          const code = getTopLevelErrorCode(failure);
          const next = code === MEAL_LOCKED || code === PAST_DAY_LOCKED ? 'locked' : 'log';
          setError(next);
          Alert.alert(
            t('nutritionTab.errors.toggleTitle'),
            next === 'locked' ? t('nutritionDay.errors.locked') : t('nutritionDay.ownFood.errors.log'),
          );
        },
      },
    );
  };

  const submit = () => {
    if (!valid || busy) return;
    setError(null);
    if (created.current) {
      log(created.current);
      return;
    }
    const request: CreateOwnFoodRequest = { name: name.trim(), amountGrams: grams };
    for (const [key, result] of parsed) {
      if (result.value !== undefined) request[key] = result.value;
    }
    create.mutate(request, {
      onSuccess: (response) => {
        const food: FoodSummary = { foodId: response.foodId, name: response.name, nutrientValue: response.nutrientValue };
        created.current = food;
        setLocked(true);
        log(food);
      },
      onError: (failure) => {
        setError('create');
        Alert.alert(
          t('nutritionTab.errors.toggleTitle'),
          getErrorStatus(failure) === undefined
            ? t('nutritionDay.ownFood.errors.offline')
            : t('nutritionDay.ownFood.errors.create'),
        );
      },
    });
  };

  const errorText =
    error === 'create'
      ? t('nutritionDay.ownFood.errors.create')
      : error === 'locked'
        ? t('nutritionDay.errors.locked')
        : error === 'log'
          ? t('nutritionDay.ownFood.errors.log')
          : null;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        scroll
        gutter={theme.spacing.xl}
        contentStyle={styles.content}
        header={<MixHeader title={t('nutritionDay.ownFood.title')} backLabel={t('onboarding.back')} onBack={goBack} />}
      >
        <FormField
          label={t('nutritionDay.ownFood.name')}
          value={name}
          onChangeText={setName}
          editable={!locked}
          maxLength={OWN_FOOD_MAX_NAME_LENGTH}
          autoCapitalize="sentences"
          returnKeyType="next"
        />
        <FormField
          label={t('nutritionDay.ownFood.amount')}
          value={amount}
          onChangeText={setAmount}
          editable={!locked}
          keyboardType="decimal-pad"
          placeholder={t('nutritionDay.ownFood.amountHint')}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          style={({ pressed }) => [styles.optional, pressed && styles.pressed]}
        >
          <SymbolView
            name={open ? 'minus' : 'plus'}
            weight="medium"
            tintColor={theme.colors.mu}
            size={theme.sizes.mixStepperGlyph}
          />
          <Text variant="mixRowTitle" color="mu" style={styles.grow}>
            {t('nutritionDay.ownFood.nutrition')}
          </Text>
          <Text variant="mixSectionLabel" color="mu">
            {t('nutritionDay.ownFood.optional')}
          </Text>
        </Pressable>

        {open ? (
          <View style={styles.grid}>
            {NUTRIENT_ROWS.map((row) => (
              <View key={row.join('-')} style={styles.gridRow}>
                {row.map((key) => {
                  const bad = !parseNutrient(nutrients[key]).ok;
                  return (
                    <View key={key} style={styles.cell}>
                      <FormField
                        label={
                          key === 'kcal'
                            ? t('nutritionMeal.macros.kcal')
                            : t('nutritionDay.ownFood.gramsOf', { name: t(`nutritionMeal.macros.${key}`) })
                        }
                        value={nutrients[key]}
                        onChangeText={(text) => setNutrients((previous) => ({ ...previous, [key]: text }))}
                        editable={!locked}
                        keyboardType="decimal-pad"
                        error={bad ? t('nutritionDay.ownFood.errors.number') : undefined}
                      />
                    </View>
                  );
                })}
              </View>
            ))}
            <Text variant="mixSub" color="mu">
              {t('nutritionDay.ownFood.nutritionHint', { grams: Number.isFinite(grams) && grams > 0 ? grams : '…' })}
            </Text>
          </View>
        ) : null}

        {errorText ? (
          <Text variant="mixSub" color="redI" accessibilityRole="alert">
            {errorText}
          </Text>
        ) : null}
      </Screen>

      <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.md }]}>
        <Button
          label={t('nutritionDay.addFood.add')}
          variant="ink"
          size="full"
          icon={<SymbolView name="plus" weight="bold" tintColor={theme.colors.onAct} size={theme.sizes.mealStatusGlyph} />}
          disabled={!valid || busy}
          onPress={submit}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.ground,
    },
    content: {
      gap: theme.spacing.xl,
    },
    optional: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xl,
      minHeight: theme.sizes.slotMin,
      paddingHorizontal: theme.spacing.xl,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.selectionRing,
      borderStyle: 'dashed',
      borderColor: theme.colors.line,
    },
    pressed: {
      opacity: theme.opacity.pressedRow,
    },
    grow: {
      flex: 1,
    },
    grid: {
      gap: theme.spacing.md,
    },
    gridRow: {
      flexDirection: 'row',
      gap: theme.spacing.md,
    },
    cell: {
      flex: 1,
    },
    footer: {
      paddingTop: theme.spacing.md,
      paddingHorizontal: theme.spacing.xl,
    },
  });
