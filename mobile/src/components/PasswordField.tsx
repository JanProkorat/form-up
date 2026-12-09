import { useState } from 'react';

import { AuthField } from '@/components/AuthField';
import type { AuthFieldProps } from '@/components/AuthField';
import { TextLink } from '@/components/TextLink';

type PasswordFieldProps = Omit<AuthFieldProps, 'secureTextEntry' | 'trailing'> & {
  showLabel: string;
  hideLabel: string;
};

/** Password field with the board's inline Show / Hide link. */
export function PasswordField({ showLabel, hideLabel, ...field }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <AuthField
      {...field}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={<TextLink label={visible ? hideLabel : showLabel} onPress={() => setVisible((current) => !current)} />}
    />
  );
}
