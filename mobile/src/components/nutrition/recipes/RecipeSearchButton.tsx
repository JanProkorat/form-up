import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import Animated, {
  interpolate,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme';
import { tabBarCollapseMotion } from '@/theme/motion';

type RecipeSearchButtonProps = {
  open: boolean;
  value: string;
  onChangeText: (value: string) => void;
  onOpen: () => void;
  onClose: () => void;
};

/** Floating round search button (board 09-03) that grows into a field above the keyboard, with a close button. */
export function RecipeSearchButton({ open, value, onChangeText, onOpen, onClose }: RecipeSearchButtonProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const keyboard = useAnimatedKeyboard();
  const progress = useSharedValue(open ? 1 : 0);
  const inputRef = useRef<TextInputInstance>(null);

  const { searchFab, searchField, searchFieldGlyph } = theme.sizes;
  const gap = theme.spacing.sm;
  const rowWidth = windowWidth - 2 * theme.spacing.xl;
  const openWidth = rowWidth - searchField - gap;
  const closedInset = (searchFab - searchFieldGlyph) / 2;
  const openInset = theme.spacing.lg;
  const bottom = insets.bottom + theme.spacing.xl;

  useEffect(() => {
    const target = open ? 1 : 0;
    progress.set(reduceMotion ? target : withTiming(target, { duration: tabBarCollapseMotion.duration }));
    if (open) inputRef.current?.focus();
    else inputRef.current?.blur();
  }, [open, reduceMotion, progress]);

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(keyboard.height.get() - insets.bottom, 0) }],
  }));
  const fieldStyle = useAnimatedStyle(() => ({
    width: interpolate(progress.get(), [0, 1], [searchFab, openWidth]),
    height: interpolate(progress.get(), [0, 1], [searchFab, searchField]),
  }));
  const iconStyle = useAnimatedStyle(() => ({
    paddingLeft: interpolate(progress.get(), [0, 1], [closedInset, openInset]),
  }));
  const inputStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const closeStyle = useAnimatedStyle(() => ({
    width: interpolate(progress.get(), [0, 1], [0, searchField + gap]),
    opacity: progress.get(),
  }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.layer, rowStyle]}>
      <View pointerEvents="box-none" style={[styles.row, { bottom }]}>
        <Animated.View style={[styles.field, open ? styles.fieldOpen : styles.fieldClosed, fieldStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nutritionRecipes.search.open')}
            disabled={open}
            onPress={onOpen}
            style={styles.fill}
          >
            <Animated.View style={[styles.content, iconStyle]}>
              <SymbolView
                name="magnifyingglass"
                weight="medium"
                tintColor={open ? theme.colors.mu : theme.colors.onAct}
                size={searchFieldGlyph}
              />
              <Animated.View style={[styles.inputWrap, inputStyle]}>
                <TextInput
                  ref={inputRef}
                  value={value}
                  onChangeText={onChangeText}
                  editable={open}
                  accessibilityLabel={t('nutritionRecipes.search.label')}
                  placeholder={t('nutritionRecipes.search.placeholder')}
                  placeholderTextColor={theme.colors.mu}
                  selectionColor={theme.colors.act}
                  returnKeyType="search"
                  autoCorrect={false}
                  maxLength={100}
                  style={styles.input}
                />
              </Animated.View>
            </Animated.View>
          </Pressable>
        </Animated.View>
        <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[styles.closeSlot, closeStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nutritionRecipes.search.close')}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
            onPress={onClose}
            style={styles.close}
          >
            <SymbolView name="xmark" weight="semibold" tintColor={theme.colors.ink} size={theme.sizes.searchFieldGlyph} />
          </Pressable>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    layer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      top: 0,
    },
    row: {
      position: 'absolute',
      right: theme.spacing.xl,
      left: theme.spacing.xl,
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    field: {
      borderRadius: theme.radii.pill,
      overflow: 'hidden',
      boxShadow: theme.shadows.card,
    },
    fieldClosed: {
      backgroundColor: theme.colors.act,
    },
    fieldOpen: {
      backgroundColor: theme.colors.sf,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
    },
    fill: {
      flex: 1,
    },
    closeSlot: {
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    close: {
      width: theme.sizes.searchField,
      height: theme.sizes.searchField,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.soft,
    },
    content: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
      overflow: 'hidden',
    },
    inputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      height: '100%',
    },
    input: {
      ...theme.typography.mixInput,
      flex: 1,
      height: '100%',
      padding: 0,
      color: theme.colors.ink,
    },
  });
