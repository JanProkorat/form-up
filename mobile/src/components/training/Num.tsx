import type { TextProps } from '@/components/Text';
import { Text } from '@/components/Text';
import { trainingScale } from '@/theme';
import type { Colors } from '@/theme';

type NumProps = Omit<TextProps, 'variant' | 'color'> & {
  /** Size of the display number, from the training scale. */
  size: 'heroTitle' | 'heroNumber' | 'timer' | 'clock' | 'tileNumber' | 'doneTitle' | 'exerciseTitle' | 'rowNumber' | 'weekNumber';
  color?: keyof Colors;
  /** Title-style text (`.dl`) rather than a figure (`.bignum`). */
  title?: boolean;
};

/** Display-font number or title at one of the board's large inline sizes. */
export function Num({ size, color = 'ink', title = false, style, ...rest }: NumProps) {
  return (
    <Text
      {...rest}
      variant={title ? 'mixDl' : 'mixNum'}
      color={color}
      style={[trainingScale[size], title ? { textTransform: 'uppercase' } : null, style]}
    />
  );
}
