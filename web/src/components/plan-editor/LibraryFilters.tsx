import { useTranslation } from 'react-i18next';
import { useFoodTags } from '@/hooks/useIngredientsQueries';
import { Input } from '@/components/ui/input';
import { ChipGroup, FiltersShell, LibraryFiltersTrigger } from '@/components/library/LibraryFilterPopover';
import {
  CATEGORY_ORDER,
  countIngredientFilters,
  countRecipeFilters,
  countTemplateFilters,
  DIETARY_PREFERENCES,
  DIETARY_STYLES,
  EMPTY_INGREDIENT_FILTERS,
  EMPTY_RECIPE_FILTERS,
  EMPTY_TEMPLATE_FILTERS,
  MEAL_TYPES,
  OWNER_ORDER,
  PRIMARY_GOALS,
  type IngredientFilterState,
  type RecipeFilterState,
  type TemplateFilterState,
} from '@/components/plan-editor/plan-editor-library-filters';

export { LibraryFiltersTrigger };

function TagChipGroup({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const { t } = useTranslation();
  const tagsQuery = useFoodTags();
  const tags = (tagsQuery.data ?? []).filter((tag): tag is typeof tag & { tagId: string } => Boolean(tag.tagId));
  if (tags.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-label font-bold tracking-label text-muted-foreground uppercase">
          {t('library.tags.filter')}
        </span>
        <p className="text-body text-muted-foreground">
          {tagsQuery.isPending ? t('common.loading') : t('library.tags.empty')}
        </p>
      </div>
    );
  }
  return (
    <ChipGroup
      label={t('library.tags.filter')}
      options={tags.map((tag) => ({
        value: tag.tagId,
        label: (
          <>
            <span
              className="size-2 shrink-0 rounded-full bg-muted-foreground"
              style={tag.colorHex ? { backgroundColor: tag.colorHex } : undefined}
              aria-hidden="true"
            />
            {tag.name}
          </>
        ),
      }))}
      selected={selected}
      onChange={onChange}
    />
  );
}

interface RecipeProps {
  filters: RecipeFilterState;
  onChange: (next: RecipeFilterState) => void;
  matchCount: number | undefined;
}

/** Recipe filters: Meal type, Dietary preference, Owner, Tags. Applied live. */
export function RecipeFiltersContent({ filters, onChange, matchCount }: RecipeProps) {
  const { t } = useTranslation();
  return (
    <FiltersShell
      count={countRecipeFilters(filters)}
      matchCount={matchCount}
      matchKey="planEditor.library.filtersPanel.recipesMatch"
      onClear={() => onChange(EMPTY_RECIPE_FILTERS)}
    >
      <ChipGroup
        label={t('recipes.filters.mealType')}
        options={MEAL_TYPES.map((value) => ({ value, label: t(`recipes.mealType.${value}`) }))}
        selected={filters.mealTypes}
        onChange={(mealTypes) => onChange({ ...filters, mealTypes })}
      />
      <ChipGroup
        label={t('recipes.filters.dietaryPreference')}
        options={DIETARY_PREFERENCES.map((value) => ({ value, label: t(`ingredients.dietaryPreference.${value}`) }))}
        selected={filters.dietaryPreferences}
        onChange={(dietaryPreferences) => onChange({ ...filters, dietaryPreferences })}
      />
      <ChipGroup
        label={t('library.filters.owner')}
        options={OWNER_ORDER.map((value) => ({ value, label: t(`library.filters.ownerOptions.${value}`) }))}
        selected={filters.owners}
        onChange={(owners) => onChange({ ...filters, owners })}
      />
      <TagChipGroup selected={filters.tags} onChange={(tags) => onChange({ ...filters, tags })} />
    </FiltersShell>
  );
}

interface IngredientProps {
  filters: IngredientFilterState;
  onChange: (next: IngredientFilterState) => void;
  matchCount: number | undefined;
  /** Owner and Tags only exist for nutritionists, as on the Ingredients page. */
  isNutritionist: boolean;
}

/** Ingredient filters: Category, and for nutritionists Owner and Tags. Applied live. */
export function IngredientFiltersContent({ filters, onChange, matchCount, isNutritionist }: IngredientProps) {
  const { t } = useTranslation();
  return (
    <FiltersShell
      count={countIngredientFilters(filters, isNutritionist)}
      matchCount={matchCount}
      matchKey="planEditor.library.filtersPanel.ingredientsMatch"
      onClear={() => onChange(EMPTY_INGREDIENT_FILTERS)}
    >
      <ChipGroup
        label={t('ingredients.filters.category')}
        options={CATEGORY_ORDER.map((value) => ({ value, label: t(`ingredients.category.${value}`) }))}
        selected={filters.categories}
        onChange={(categories) => onChange({ ...filters, categories })}
      />
      {isNutritionist && (
        <>
          <ChipGroup
            label={t('library.filters.owner')}
            options={OWNER_ORDER.map((value) => ({ value, label: t(`library.filters.ownerOptions.${value}`) }))}
            selected={filters.owners}
            onChange={(owners) => onChange({ ...filters, owners })}
          />
          <TagChipGroup selected={filters.tags} onChange={(tags) => onChange({ ...filters, tags })} />
        </>
      )}
    </FiltersShell>
  );
}

interface TemplateProps {
  filters: TemplateFilterState;
  onChange: (next: TemplateFilterState) => void;
  matchCount: number | undefined;
}

/** Template filters: Goal, Diet type, and a kcal-per-day range. Applied live. */
export function TemplateFiltersContent({ filters, onChange, matchCount }: TemplateProps) {
  const { t } = useTranslation();
  return (
    <FiltersShell
      count={countTemplateFilters(filters)}
      matchCount={matchCount}
      matchKey="planEditor.library.filtersPanel.templatesMatch"
      onClear={() => onChange(EMPTY_TEMPLATE_FILTERS)}
    >
      <ChipGroup
        label={t('clientPlanEditor.templates.filters.goal')}
        options={PRIMARY_GOALS.map((value) => ({ value, label: t(`clients.values.${value}`) }))}
        selected={filters.goals}
        onChange={(goals) => onChange({ ...filters, goals })}
      />
      <ChipGroup
        label={t('clientPlanEditor.templates.filters.diet')}
        options={DIETARY_STYLES.map((value) => ({ value, label: t(`clients.values.${value}`) }))}
        selected={filters.dietaryStyles}
        onChange={(dietaryStyles) => onChange({ ...filters, dietaryStyles })}
      />
      <div role="group" aria-label={t('clientPlanEditor.templates.filters.kcal')} className="flex flex-col gap-2">
        <span className="text-label font-bold tracking-label text-muted-foreground uppercase">
          {t('clientPlanEditor.templates.filters.kcal')}
        </span>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            data-testid="template-filter-kcal-min"
            value={filters.minKcal}
            onChange={(event) => onChange({ ...filters, minKcal: event.target.value })}
            placeholder={t('clientPlanEditor.templates.filters.kcalMin')}
            aria-label={t('clientPlanEditor.templates.filters.kcalMin')}
            className="h-9"
          />
          <span aria-hidden="true" className="text-muted-foreground">
            –
          </span>
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            data-testid="template-filter-kcal-max"
            value={filters.maxKcal}
            onChange={(event) => onChange({ ...filters, maxKcal: event.target.value })}
            placeholder={t('clientPlanEditor.templates.filters.kcalMax')}
            aria-label={t('clientPlanEditor.templates.filters.kcalMax')}
            className="h-9"
          />
        </div>
      </div>
    </FiltersShell>
  );
}
