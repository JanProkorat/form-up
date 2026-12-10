import type { ReactNode } from 'react';
import type { SFSymbol } from 'expo-symbols';

import { ListRow } from '@/components/ui';

type SettingsRowProps = {
  label: string;
  /** Round icon tile on the left. */
  icon?: SFSymbol;
  /** Second line under the label, such as the names of the coaches a setting applies to. */
  subtitle?: string;
  /** Muted value on the right, such as the current language. */
  value?: string;
  /** Element on the right instead of a value, such as a switch. */
  trailing?: ReactNode;
  /** Red label for actions that end the session or the account. */
  destructive?: boolean;
  /** Hides the chevron on a tappable row that performs an action. */
  noChevron?: boolean;
  /** Draws the top hairline; every row after the first in a card sets it. */
  divider?: boolean;
  /** Shows a chevron when the row has a handler; a row without one is read-only. */
  onPress?: () => void;
};

/** One row of a settings card: icon, label, then a value, a switch or a chevron. */
export function SettingsRow({
  label,
  icon,
  subtitle,
  value,
  trailing,
  destructive,
  noChevron,
  divider,
  onPress,
}: SettingsRowProps) {
  return (
    <ListRow
      title={label}
      icon={icon}
      subtitle={subtitle}
      value={value || undefined}
      trailing={trailing}
      destructive={destructive}
      noChevron={noChevron}
      divider={divider}
      onPress={onPress}
    />
  );
}
