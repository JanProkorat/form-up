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

type FoodSearchFieldProps = {
  open: boolean;
  value: string;
  onChangeText: (value: string) => void;
  onOpen: () => void;
  onClose: () => void;
};

/** Round ink search button at the bottom right that grows into a field above the keyboard, with a close button. */
export function FoodSearchField({ open, value, onChangeText, onOpen, onClose }: FoodSearchFieldProps) {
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
  const fillStyle = useAnimatedStyle(() => ({
    backgroundColor: progress.get() > 0.5 ? theme.colors.sf : theme.colors.act,
  }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.layer, rowStyle]}>
      <View pointerEvents="box-none" style={[styles.row, { bottom }]}>
        <Animated.View style={[styles.field, fieldStyle, fillStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nutritionDay.addFood.searchOpen')}
            disabled={open}
            onPress={onOpen}
            style={styles.fill}
          >
            <Animated.View style={[styles.content, iconStyle]}>
              <SymbolView
                name="magnifyingglass"
                tintColor={open ? theme.colors.mu : theme.colors.onAct}
                size={searchFieldGlyph}
              />
              <Animated.View style={[styles.inputWrap, inputStyle]}>
                <TextInput
                  ref={inputRef}
                  value={value}
                  onChangeText={onChangeText}
                  editable={open}
                  accessibilityLabel={t('nutritionTab.sheet.searchLabel')}
                  placeholder={t('nutritionTab.sheet.searchPlaceholder')}
                  placeholderTextColor={theme.colors.mu}
                  selectionColor={theme.colors.act}
                  returnKeyType="search"
                  autoCorrect={false}
                  maxLength={100}
                  style={styles.input}
                />
                {value.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('nutritionTab.sheet.clear')}
                    onPress={() => onChangeText('')}
                    style={styles.clear}
                  >
                    <SymbolView name="xmark.circle.fill" tintColor={theme.colors.mu} size={searchFieldGlyph} />
                  </Pressable>
                ) : null}
              </Animated.View>
            </Animated.View>
          </Pressable>
        </Animated.View>
        <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[styles.closeSlot, closeStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nutritionDay.addFood.searchClose')}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
            onPress={onClose}
            style={styles.close}
          >
            <SymbolView name="xmark" tintColor={theme.colors.ink} size={searchFieldGlyph} />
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
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      overflow: 'hidden',
    },
    fill: {
      flex: 1,
    },
    closeSlot: {
      alignItems: 'flex-end',
      justifyContent: 'center',
      overflow: 'hidden',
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
    clear: {
      width: theme.sizes.searchField,
      height: theme.sizes.searchField,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
