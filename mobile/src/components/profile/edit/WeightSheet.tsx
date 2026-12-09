import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LIMITS } from '@/api/onboarding';
import { isValidTargetWeight } from '@/api/onboardingAnswers';
import { SheetCancel, SheetFrame } from '@/components/profile/edit/SheetFrame';
import { Button, FormField } from '@/components/ui';

type WeightSheetProps = {
  visible: boolean;
  /** The weight shown when the sheet opens, in kilograms. */
  value: number | null;
  onSave: (kg: number) => void;
  onClose: () => void;
};

/** Parses a typed weight; a comma counts as the decimal separator. Returns `NaN` for junk. */
const parseKg = (text: string): number => {
  const normalized = text.trim().replace(',', '.');
  return normalized.length === 0 ? Number.NaN : Math.round(Number(normalized) * 10) / 10;
};

/** Bottom sheet with one number field for the target weight. */
export function WeightSheet({ visible, ...rest }: WeightSheetProps) {
  // A fresh content tree per opening, so the field starts from the current value.
  return visible ? <OpenSheet {...rest} /> : null;
}

function OpenSheet({ value, onSave, onClose }: Omit<WeightSheetProps, 'visible'>) {
  const { t } = useTranslation();
  const [text, setText] = useState(value === null ? '' : String(value));

  const kg = parseKg(text);
  const valid = isValidTargetWeight(kg);
  const showError = text.trim().length > 0 && !valid;

  const submit = () => {
    if (!valid) return;
    onSave(kg);
    onClose();
  };

  return (
    <SheetFrame
      visible
      title={t('editProfile.info.targetWeight')}
      dismissOnBackdrop
      onClose={onClose}
      action={<SheetCancel onPress={onClose} />}
    >
      <FormField
        label={`${t('editProfile.weightLabel')} (${t('onboarding.basics.weightUnit')})`}
        value={text}
        onChangeText={setText}
        error={showError ? t('editProfile.errors.weightRange', LIMITS.weightKg) : undefined}
        autoFocus
        keyboardType="decimal-pad"
        maxLength={5}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <Button label={t('onboarding.sheet.done')} size="full" onPress={submit} disabled={!valid} />
    </SheetFrame>
  );
}
