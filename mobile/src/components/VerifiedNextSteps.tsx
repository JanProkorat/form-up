import type { SFSymbol } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, ListRow, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const NEXT_STEPS: { key: 'aboutYou' | 'findCoach'; symbol: SFSymbol }[] = [
  { key: 'aboutYou', symbol: 'person' },
  { key: 'findCoach', symbol: 'magnifyingglass' },
];

/** The "what's next" list shown once an email is confirmed (board EmailVerified). */
export function VerifiedNextSteps() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.next}>
      <SectionLabel>{t('verified.next')}</SectionLabel>
      <Card>
        {NEXT_STEPS.map(({ key, symbol }, index) => (
          <ListRow
            key={key}
            icon={symbol}
            title={t(`verified.${key}.title`)}
            subtitle={t(`verified.${key}.hint`)}
            divider={index > 0}
          />
        ))}
      </Card>
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    next: {
      alignSelf: 'stretch',
      paddingHorizontal: theme.spacing.xxs,
    },
  });
