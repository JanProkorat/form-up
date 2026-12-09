import type { SFSymbol } from 'expo-symbols';

import { RoundButton } from '@/components/nutrition/day/RoundButton';

type GlassIconButtonProps = {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  busy?: boolean;
};

/** Round control for the top bar of a hero screen, the same circle as the back button. */
export function GlassIconButton({ symbol, label, onPress, busy = false }: GlassIconButtonProps) {
  return <RoundButton symbol={symbol} label={label} onPress={onPress} busy={busy} />;
}
