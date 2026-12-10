import type { TextStyle } from 'react-native';

import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Outfit_300Light } from '@expo-google-fonts/outfit/300Light';
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { Outfit_800ExtraBold } from '@expo-google-fonts/outfit/800ExtraBold';

// Static Archivo Condensed italics (OFL, see assets/fonts/archivo/OFL.txt). Each file has its own family key,
// so styles using them must not set fontWeight or fontStyle (Android ignores weight for custom families).
const ArchivoCondensed_ExtraBoldItalic: number = require('../../assets/fonts/archivo/ArchivoCondensed-ExtraBoldItalic.ttf');
const ArchivoCondensed_BlackItalic: number = require('../../assets/fonts/archivo/ArchivoCondensed-BlackItalic.ttf');

/** Font files to register with `useFonts`; keys are the family names the type tokens use. */
export const fontAssets = {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
  Outfit_300Light,
  Outfit_400Regular,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
  ArchivoCondensed_ExtraBoldItalic,
  ArchivoCondensed_BlackItalic,
};

export type FontFamily = keyof typeof fontAssets;

export type TypeStyle = {
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
};

const style = (
  fontFamily: FontFamily,
  fontSize: number,
  lineHeight: number,
  letterSpacing?: number,
  textTransform?: 'uppercase',
): TypeStyle => ({ fontFamily, fontSize, lineHeight, letterSpacing, textTransform });

export const typography = {
  logo: style('Outfit_300Light', 30, 34, -0.45),
  wordmark: style('Outfit_300Light', 22, 22, 4.84),
  launchWordmark: style('Outfit_300Light', 36, 36, 7.92),
  launchTagline: style('Outfit_300Light', 15, 20, 0.9),
  display: style('Outfit_600SemiBold', 32, 36, -0.48),
  title: style('Outfit_600SemiBold', 30, 34, -0.45),
  barTitle: style('Outfit_600SemiBold', 17, 20, -0.17),
  barSubtitle: style('DMSans_500Medium', 12, 16),
  heading: style('DMSans_700Bold', 20, 26),
  subtitle: style('DMSans_600SemiBold', 17, 24),
  bodyLarge: style('DMSans_400Regular', 16, 24),
  body: style('DMSans_400Regular', 15, 22),
  bodyStrong: style('DMSans_600SemiBold', 15, 22),
  bodySmall: style('DMSans_400Regular', 14, 20),
  link: style('DMSans_600SemiBold', 14, 20),
  label: style('DMSans_500Medium', 13, 18),
  labelStrong: style('DMSans_600SemiBold', 13, 18),
  caption: style('DMSans_400Regular', 12, 16),
  captionStrong: style('DMSans_600SemiBold', 12, 16),
  overline: style('DMSans_600SemiBold', 11, 14, 0.4),
  micro: style('DMSans_600SemiBold', 10, 12),
  microMedium: style('DMSans_500Medium', 10, 12),
  headerTitle: style('Outfit_600SemiBold', 17, 20.4, -0.17),
  headerSubtitle: style('DMSans_500Medium', 12, 16),
  profileName: style('Outfit_600SemiBold', 26, 29, -0.39),
  profileInitials: style('DMSans_600SemiBold', 25, 30),
  chipSmall: style('DMSans_600SemiBold', 11, 14),
  numeral: style('DMSans_700Bold', 24, 30),
  button: style('DMSans_600SemiBold', 16, 20),
  buttonSmall: style('DMSans_600SemiBold', 13, 16),

  // Mix roles (mix.css). Headings and numbers use the display family; the rest is Outfit.
  mixH1: style('ArchivoCondensed_ExtraBoldItalic', 34, 32, 0, 'uppercase'),
  mixH2: style('ArchivoCondensed_ExtraBoldItalic', 24, 24, 0, 'uppercase'),
  mixDl: style('ArchivoCondensed_ExtraBoldItalic', 30, 28.5, 0, 'uppercase'),
  mixDlSmall: style('ArchivoCondensed_ExtraBoldItalic', 22, 21, 0, 'uppercase'),
  mixNum: style('ArchivoCondensed_ExtraBoldItalic', 44, 42, 0),
  mixNumSmall: style('ArchivoCondensed_ExtraBoldItalic', 24, 22, 0),
  mixStep: style('ArchivoCondensed_ExtraBoldItalic', 16, 18, 0),
  mixGhost: style('ArchivoCondensed_BlackItalic', 220, 176, 0),
  mixBody: style('Outfit_400Regular', 15, 20),
  mixBodyStrong: style('Outfit_600SemiBold', 15, 20),
  // `.tli .dl` at the 20px size the list boards set inline.
  mixRowTitle: style('ArchivoCondensed_ExtraBoldItalic', 20, 20, 0, 'uppercase'),
  mixCardTitle: style('Outfit_600SemiBold', 16, 22),
  mixSub: style('Outfit_400Regular', 13, 18),
  mixSubStrong: style('Outfit_600SemiBold', 13, 18),
  // `.blk-tl` and `.unit` share this style.
  mixSectionLabel: style('Outfit_800ExtraBold', 12, 16, 1.2, 'uppercase'),
  mixButton: style('Outfit_700Bold', 15, 20),
  mixButtonLarge: style('Outfit_700Bold', 16, 20),
  mixButtonSmall: style('Outfit_700Bold', 13, 18),
  mixChip: style('Outfit_600SemiBold', 14, 18),
  mixChipSmall: style('Outfit_600SemiBold', 13, 18),
  mixTag: style('Outfit_600SemiBold', 13, 18),
  mixPill: style('Outfit_700Bold', 12, 16),
  // "now" tag of a step row, the meal label under a dot, and the small button of a to-do row.
  mixNowTag: style('Outfit_800ExtraBold', 11, 14, 1.1, 'uppercase'),
  mixMealLabel: style('Outfit_700Bold', 11, 14),
  mixButtonTodo: style('Outfit_700Bold', 14, 18),
  mixInput: style('Outfit_400Regular', 16, 22),
  mixBlockTitle: style('Outfit_800ExtraBold', 14, 18),
} satisfies Record<string, TypeStyle>;

/** Launch wordmark tracking: starts wide (0.42em) and settles to the resting 0.22em. */
export const launchTracking = { from: 15.12, to: 7.92 } as const;

export type TypographyRole = keyof typeof typography;

/**
 * Archivo roles that can show letters. The boards use line heights below the font size, which browsers draw over
 * but iOS clips, so accents (Ř, Ů, Ü) vanish. `Text` lifts these to `accentLineRatio` x font size and cancels the
 * extra with negative vertical margins, so the board layout is unchanged.
 */
export const accentRoles: readonly TypographyRole[] = [
  'mixH1',
  'mixH2',
  'mixDl',
  'mixDlSmall',
  'mixRowTitle',
  'mixStep',
];

/** Minimum line height / font size for Archivo letters (iOS rendered 34/44 = 1.29 in full). */
export const accentLineRatio = 1.3;

/**
 * The most room any accent role takes above its first line. A clipping parent (a scroll view) must have at least
 * this much space above its first child, or that child's accents are cut off.
 */
export const accentHeadroom = Math.max(
  ...accentRoles.map((role) => Math.ceil(typography[role].fontSize * accentLineRatio) - typography[role].lineHeight),
);

export const textStyle = (role: TypographyRole): TextStyle => typography[role];
