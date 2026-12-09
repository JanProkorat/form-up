import type { ReactNode } from 'react';

import { ListRow } from '@/components/ui';

type SettingsRowProps = {
  label: string;
  /** Muted value on the right, such as the current language. */
  value?: string;
  /** Element on the right instead of a value, such as a switch. */
  trailing?: ReactNode;
  /** Red label for actions that end the session or the account. */
  destructive?: boolean;
  /** Draws the top hairline; every row after the first in a card sets it. */
  divider?: boolean;
  /** Shows a chevron when the row has a handler; a row without one is read-only. */
  onPress?: () => void;
};

/** One row of a settings card: label, then a value, a switch or a chevron. */
export function SettingsRow({ label, value, trailing, destructive, divider, onPress }: SettingsRowProps) {
  return (
    <ListRow
      title={label}
      value={value || undefined}
      trailing={trailing}
      destructive={destructive}
      divider={divider}
      onPress={onPress}
    />
  );
}
