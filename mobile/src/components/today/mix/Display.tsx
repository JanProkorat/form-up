import { Text } from '@/components/Text';
import type { TextProps } from '@/components/Text';
import { trainingScale } from '@/theme';
import type { Colors } from '@/theme';

type DisplaySize =
  | 'heroTitle'
  | 'heroNumber'
  | 'tileNumber'
  | 'doneTitle'
  | 'singleTitle'
  | 'todayHeroNumber'
  | 'nutritionHeroNumber'
  | 'nutritionNumber'
  | 'areaTitle'
  | 'rowTitle';

type DisplayProps = Omit<TextProps, 'variant' | 'color'> & {
  size: DisplaySize;
  color?: keyof Colors;
  /** Title-style text (`.dl`) rather than a figure (`.bignum`). */
  title?: boolean;
};

/** Display-font title or figure at one of Today's board sizes (the training `Num` scale plus Today's own). */
export function Display({ size, color = 'ink', title = false, style, ...rest }: DisplayProps) {
  return <Text {...rest} variant={title ? 'mixDl' : 'mixNum'} color={color} style={[trainingScale[size], style]} />;
}
