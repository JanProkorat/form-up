import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { isNetworkError } from '@/api/errors';
import { ROLE_NUTRITIONIST, ROLE_TRAINER } from '@/api/profile';
import type { CoachRole } from '@/api/professionals';
import { CoachCard } from '@/components/coach/CoachCard';
import { CoachFilterSheet } from '@/components/coach/CoachFilterSheet';
import { CoachSearchField } from '@/components/coach/CoachSearchField';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, RoundButton, ScreenBar } from '@/components/ui';
import { useCoachSearch } from '@/hooks/useCoachSearch';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Pause after the last keystroke before the name search runs. */
const SEARCH_DEBOUNCE_MS = 350;

/** Trainers unless the caller asked for nutritionists. */
const roleFromParam = (role: string | undefined): CoachRole =>
  role === ROLE_NUTRITIONIST ? ROLE_NUTRITIONIST : ROLE_TRAINER;

/** Coach search: the title switches between trainers and nutritionists, filters sit behind the round search button. */
export default function CoachSearchScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();

  const [role, setRole] = useState<CoachRole>(() => roleFromParam(roleParam));
  const [online, setOnline] = useState(false);
  const [acceptingOnly, setAcceptingOnly] = useState(false);
  const [specialization, setSpecialization] = useState<string | undefined>();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');

  const result = useCoachSearch({ role, search, specialization, online, acceptingOnly });

  useEffect(() => {
    const handle = setTimeout(() => setSearch(draft.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [draft]);

  const nutrition = role === ROLE_NUTRITIONIST;
  const filtering = online || acceptingOnly || specialization !== undefined || search.length > 0;

  const switchRole = () => {
    setRole(nutrition ? ROLE_TRAINER : ROLE_NUTRITIONIST);
    setSpecialization(undefined);
  };

  const reset = () => {
    setOnline(false);
    setAcceptingOnly(false);
    setSpecialization(undefined);
    setDraft('');
    setSearch('');
  };

  const roleDisc = (
    <View style={[styles.disc, { backgroundColor: nutrition ? theme.colors.nutrition : theme.colors.training }]}>
      <SymbolView
        name={nutrition ? 'fork.knife' : 'dumbbell'}
        weight="medium"
        tintColor={nutrition ? theme.colors.onNutrition : theme.colors.onTraining}
        size={theme.sizes.coachGlyph}
      />
    </View>
  );

  const body = (() => {
    if (result.isPending) {
      return (
        <View style={styles.state}>
          <ActivityIndicator color={theme.colors.mu} />
        </View>
      );
    }
    if (result.isError) {
      return (
        <View style={styles.state}>
          <Text variant="mixBody" color="mu" style={styles.centered}>
            {isNetworkError(result.error) ? t('coachSearch.errors.network') : t('coachSearch.errors.generic')}
          </Text>
          <Button label={t('coachSearch.retry')} variant="soft" onPress={result.refetch} />
        </View>
      );
    }
    return null;
  })();

  return (
    <Screen>
      <View style={styles.top}>
        <ScreenBar
          title={t(`coachSearch.title.${role}`)}
          backLabel={t('onboarding.back')}
          onBack={() => router.back()}
          leading={roleDisc}
          onTitlePress={switchRole}
          titleHint={t('coachSearch.switchHint')}
          trailing={
            <RoundButton
              icon="arrow.left.arrow.right"
              variant="bare"
              label={t('coachSearch.switchLabel')}
              onPress={switchRole}
            />
          }
        />
        <OfflineBanner />
      </View>
      <FlatList
        data={result.isPending || result.isError ? [] : result.items}
        keyExtractor={(item) => item.publicId ?? ''}
        renderItem={({ item }) => (
          <CoachCard
            coach={item}
            onPress={() =>
              router.push({ pathname: '/coach/[publicId]', params: { publicId: item.publicId ?? '' } })
            }
          />
        )}
        ListEmptyComponent={
          body ?? (
            <View style={styles.state}>
              <Text variant="mixBody" color="mu" style={styles.centered}>
                {t('coachSearch.empty')}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          result.isFetchingNextPage ? <ActivityIndicator color={theme.colors.mu} style={styles.footer} /> : undefined
        }
        onEndReached={() => {
          if (result.hasNextPage && !result.isFetchingNextPage) result.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.listScroll}
        contentContainerStyle={styles.list}
      />
      <CoachSearchField onOpen={() => setSheetOpen(true)} active={filtering} />
      <CoachFilterSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        name={draft}
        onChangeName={setDraft}
        online={online}
        onToggleOnline={() => setOnline(!online)}
        acceptingOnly={acceptingOnly}
        onToggleAccepting={() => setAcceptingOnly(!acceptingOnly)}
        specialties={result.specialties}
        specialization={specialization}
        onSelectSpecialization={setSpecialization}
        count={result.totalCount}
        onReset={reset}
        canReset={filtering || draft.length > 0}
      />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    top: {
      paddingBottom: theme.spacing.md,
    },
    disc: {
      width: theme.sizes.backButton + theme.spacing.xxs,
      height: theme.sizes.backButton + theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listScroll: {
      // Bleed into the screen gutter so the card edge is not clipped at the list edge.
      marginHorizontal: -theme.spacing.xxl,
    },
    list: {
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
      paddingBottom: theme.sizes.searchFab + theme.spacing.huge * 2,
    },
    state: {
      alignItems: 'stretch',
      gap: theme.spacing.xl,
      paddingVertical: theme.spacing.huge,
    },
    centered: {
      textAlign: 'center',
    },
    footer: {
      paddingVertical: theme.spacing.xl,
    },
  });
