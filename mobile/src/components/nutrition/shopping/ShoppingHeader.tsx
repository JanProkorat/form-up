import { StyleSheet, View } from 'react-native';

import { MixHeader } from '@/components/MixHeader';
import { RoundIconButton } from '@/components/nutrition/plan/RoundIconButton';
import { Text } from '@/components/Text';
import { SegmentedControl } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type WeekTab = { key: 'this' | 'next'; label: string; disabled: boolean };

type ShoppingHeaderProps = {
  title: string;
  subtitle: string;
  backLabel: string;
  onBack: () => void;
  shareLabel: string;
  /** Without it the share button is left out. */
  onShare?: () => void;
  tabs: WeekTab[];
  selected: WeekTab['key'];
  onSelect: (key: WeekTab['key']) => void;
};

/** Back button with the title and share button, the week line, and the This week / Next week switch (board 09-06). */
export function ShoppingHeader({
  title,
  subtitle,
  backLabel,
  onBack,
  shareLabel,
  onShare,
  tabs,
  selected,
  onSelect,
}: ShoppingHeaderProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const options = tabs.filter((tab) => !tab.disabled).map((tab) => ({ value: tab.key, label: tab.label }));

  return (
    <View style={styles.root}>
      <MixHeader
        title={title}
        backLabel={backLabel}
        onBack={onBack}
        trailing={onShare ? <RoundIconButton symbol="square.and.arrow.up" label={shareLabel} onPress={onShare} /> : undefined}
      />
      <Text variant="mixSectionLabel" color="mu" numberOfLines={1}>
        {subtitle}
      </Text>
      {options.length > 1 ? <SegmentedControl options={options} value={selected} onChange={onSelect} /> : null}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      gap: theme.spacing.lg,
    },
  });
