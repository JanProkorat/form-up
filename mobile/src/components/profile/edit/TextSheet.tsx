import { useState } from 'react';
import type { TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SheetCancel, SheetFrame } from '@/components/profile/edit/SheetFrame';
import { Button, FormField } from '@/components/ui';

type TextSheetProps = {
  visible: boolean;
  title: string;
  value: string;
  maxLength: number;
  /** Blank values are refused when set. */
  required?: boolean;
  placeholder?: string;
  inputProps?: Pick<TextInputProps, 'autoCapitalize' | 'autoComplete' | 'keyboardType' | 'textContentType'>;
  onSave: (value: string) => void;
  onClose: () => void;
};

/** One-field text sheet for the name and phone rows of Edit profile. */
export function TextSheet({ visible, ...rest }: TextSheetProps) {
  // A fresh content tree per opening, so the field starts from the current value.
  return visible ? <OpenSheet {...rest} /> : null;
}

function OpenSheet({
  title,
  value,
  maxLength,
  required = false,
  placeholder,
  inputProps,
  onSave,
  onClose,
}: Omit<TextSheetProps, 'visible'>) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const blank = required && text.trim().length === 0;

  const submit = () => {
    if (blank) return;
    onSave(text);
    onClose();
  };

  return (
    <SheetFrame visible title={title} dismissOnBackdrop onClose={onClose} action={<SheetCancel onPress={onClose} />}>
      <FormField
        label={title}
        value={text}
        onChangeText={setText}
        maxLength={maxLength}
        placeholder={placeholder}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        error={blank ? t('editProfile.errors.required') : undefined}
        {...inputProps}
      />
      <Button label={t('onboarding.sheet.done')} size="full" disabled={blank} onPress={submit} />
    </SheetFrame>
  );
}
