import { ChoiceSheet } from '@/components/profile/edit/ChoiceSheet';

type SegmentedSheetProps<T extends string | number> = {
  visible: boolean;
  title: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  /** Called with the picked value; the sheet closes itself afterwards. */
  onSelect: (value: T) => void;
  onClose: () => void;
};

/** Pick-one sheet for answers with a few short options; same look as `ChoiceSheet`. */
export function SegmentedSheet<T extends string | number>({ options, ...rest }: SegmentedSheetProps<T>) {
  return <ChoiceSheet {...rest} options={options.map((option) => ({ value: option.value, title: option.label }))} />;
}
