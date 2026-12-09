import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { HostInstance } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RoundButton } from '@/components/nutrition/day/RoundButton';
import { Card, ListRow } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

type Anchor = { top: number; right: number };

/** The "more" button of the Nutrition tab and the popover under it: plans, recipes and the shopping list. */
export function NutritionMenu() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { width } = useWindowDimensions();
  const button = useRef<HostInstance>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const open = () =>
    button.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ top: y + h + theme.spacing.xs, right: width - (x + w) });
    });
  const close = () => setAnchor(null);
  const go = (path: '/nutrition/plans' | '/nutrition/recipes' | '/nutrition/shopping-list') => {
    close();
    router.push(path);
  };

  return (
    <>
      <View ref={button} collapsable={false}>
        <RoundButton symbol="ellipsis" label={t('nutritionDay.menu.open')} onPress={open} />
      </View>
      <Modal visible={anchor !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={close}
          style={[StyleSheet.absoluteFill, styles.scrim]}
        />
        {anchor ? (
          <View pointerEvents="box-none" style={[styles.menu, { top: anchor.top, right: anchor.right }]}>
            <Card style={styles.card}>
              <ListRow
                icon="calendar"
                iconTone="nutrition"
                title={t('nutritionDay.menu.plans')}
                onPress={() => go('/nutrition/plans')}
              />
              <ListRow
                icon="book"
                iconTone="nutrition"
                title={t('nutritionDay.menu.recipes')}
                divider
                onPress={() => go('/nutrition/recipes')}
              />
              <ListRow
                icon="cart"
                iconTone="nutrition"
                title={t('nutritionDay.menu.shopping')}
                divider
                onPress={() => go('/nutrition/shopping-list')}
              />
            </Card>
          </View>
        ) : null}
      </Modal>
    </>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    scrim: {
      backgroundColor: theme.colors.scrim,
    },
    menu: {
      position: 'absolute',
      width: theme.sizes.mixDialogWidth,
    },
    card: {
      paddingVertical: theme.spacing.xs,
    },
  });
