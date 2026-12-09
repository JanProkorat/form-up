import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SheetCancel, SheetFrame } from '@/components/profile/edit/SheetFrame';
import { Button, Stepper } from '@/components/ui';

type StepperSheetProps = {
  visible: boolean;
  title: string;
  unit: string;
  /** The stored value, or `null` when there is none yet. */
  value: number | null;
  /** The number shown when there is no stored value. */
  start: number;
  min: number;
  max: number;
  step: number;
  /** Cleans a stepped value, for example by rounding it to one decimal. */
  normalize?: (value: number) => number;
  onSave: (value: number) => void;
  onClose: () => void;
};

/** Number sheet (board EditNumberSheet): big minus / number / plus and a Done button. */
export function StepperSheet({ visible, ...rest }: StepperSheetProps) {
  // A fresh content tree per opening, so the stepper starts from the current value.
  return visible ? <OpenSheet {...rest} /> : null;
}

function OpenSheet({
  title,
  unit,
  value,
  start,
  min,
  max,
  step,
  normalize = (stepped) => stepped,
  onSave,
  onClose,
}: Omit<StepperSheetProps, 'visible'>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value ?? start);

  const clamp = (next: number) => Math.min(max, Math.max(min, normalize(next)));

  return (
    <SheetFrame visible title={title} dismissOnBackdrop onClose={onClose} action={<SheetCancel onPress={onClose} />}>
      <Stepper
        value={draft}
        unit={unit}
        canDecrement={draft > min}
        canIncrement={draft < max}
        onDecrement={() => setDraft(clamp(draft - step))}
        onIncrement={() => setDraft(clamp(draft + step))}
      />
      <Button
        label={t('onboarding.sheet.done')}
        size="full"
        onPress={() => {
          onSave(draft);
          onClose();
        }}
      />
    </SheetFrame>
  );
}
