import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DietaryPreference } from '@/api/generated';
import { DIETS, toggleItem } from '@/api/onboarding';
import { Button } from '@/components/Button';
import { SheetCancel, SheetFrame } from '@/components/profile/edit/SheetFrame';
import { DietTag } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type DietSheetProps = {
  visible: boolean;
  title: string;
  /** The stored diets; empty means none. */
  value: readonly DietaryPreference[];
  onSave: (value: DietaryPreference[]) => void;
  onClose: () => void;
};

/** Bottom sheet to pick any number of diets, or none. */
export function DietSheet({ visible, ...rest }: DietSheetProps) {
  // A fresh content tree per opening, so the picks start from the stored value.
  return visible ? <OpenSheet {...rest} /> : null;
}

function OpenSheet({ title, value, onSave, onClose }: Omit<DietSheetProps, 'visible'>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [draft, setDraft] = useState<DietaryPreference[]>([...value]);

  return (
    <SheetFrame visible title={title} onClose={onClose} action={<SheetCancel onPress={onClose} />}>
      <View style={styles.tags}>
        {DIETS.map((diet) => (
          <DietTag
            key={diet}
            value={diet}
            selected={draft.includes(diet)}
            onPress={() => setDraft((current) => toggleItem(current, diet))}
          />
        ))}
      </View>
      <Button
        label={t('onboarding.sheet.done')}
        onPress={() => {
          onSave(DIETS.filter((diet) => draft.includes(diet)));
          onClose();
        }}
      />
    </SheetFrame>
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
