import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { darkColors, launchGlowColors, lightColors } from './colors';
import type { ColorScheme, Colors, LaunchGlows } from './colors';
import { glass } from './glass';
import type { Glass, GlassBlur } from './glass';
import { buildShadows } from './shadows';
import type { Shadows } from './shadows';
import { launchGlowShapes, launchMotion } from './motion';
import { opacity, radii, sizes, spacing } from './spacing';
import { allergenColours, dietColours, tagTintAlpha, withAlpha } from './tagColours';
import { accentHeadroom, accentLineRatio, accentRoles, fontAssets, launchTracking, textStyle, typography } from './typography';

export type { ColorScheme, Colors, GlowColor, LaunchGlows } from './colors';
export type { FontFamily, TypeStyle, TypographyRole } from './typography';
export { accentHeadroom, accentLineRatio, accentRoles, fontAssets, launchTracking, textStyle, typography };
export { allergenColours, dietColours, tagTintAlpha, withAlpha };
export type { Glass, GlassBlur, Shadows };
export { glass, launchGlowShapes, launchMotion, opacity, radii, sizes, spacing };

/** Display-number sizes of the Mix training boards (inline sizes in `Training`, `Workout`, `SessionSummary`). */
export const trainingScale = {
  heroTitle: { fontSize: 42, lineHeight: 42 },
  heroNumber: { fontSize: 52, lineHeight: 46 },
  timer: { fontSize: 120, lineHeight: 104 },
  clock: { fontSize: 28, lineHeight: 26 },
  tileNumber: { fontSize: 40, lineHeight: 36 },
  doneTitle: { fontSize: 40, lineHeight: 38 },
  exerciseTitle: { fontSize: 44, lineHeight: 42 },
  rowNumber: { fontSize: 28, lineHeight: 26 },
  weekNumber: { fontSize: 44, lineHeight: 40 },
  singleTitle: { fontSize: 34, lineHeight: 32 },
  todayHeroNumber: { fontSize: 56, lineHeight: 50 },
  nutritionHeroNumber: { fontSize: 60, lineHeight: 54 },
  nutritionNumber: { fontSize: 48, lineHeight: 44 },
  areaTitle: { fontSize: 30, lineHeight: 28 },
  rowTitle: { fontSize: 26, lineHeight: 25 },
  doneRing: 104,
  doneRingLarge: 132,
  doneCardMin: 300,
  playButton: 72,
  playButtonSingle: 60,
  weekStripCell: 40,
} as const;

export type Theme = {
  scheme: ColorScheme;
  colors: Colors;
  launchGlows: LaunchGlows;
  typography: typeof typography;
  spacing: typeof spacing;
  opacity: typeof opacity;
  radii: typeof radii;
  sizes: typeof sizes;
  shadows: Shadows;
  glass: Glass;
};

const buildTheme = (scheme: ColorScheme): Theme => {
  const colors = scheme === 'dark' ? darkColors : lightColors;
  return {
    scheme,
    colors,
    launchGlows: launchGlowColors[scheme],
    typography,
    spacing,
    opacity,
    radii,
    sizes,
    shadows: buildShadows(scheme, colors),
    glass,
  };
};

const themes: Record<ColorScheme, Theme> = {
  light: buildTheme('light'),
  dark: buildTheme('dark'),
};

/** Resolves the theme from the OS colour scheme; unspecified falls back to light. */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  return useMemo(() => themes[scheme === 'dark' ? 'dark' : 'light'], [scheme]);
}
