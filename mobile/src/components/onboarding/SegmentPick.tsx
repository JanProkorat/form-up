import { SegmentedControl } from '@/components/ui';

type SegmentPickProps<T extends string | number> = {
  options: readonly { value: T; label: string }[];
  /** `null` while nothing is picked: no segment is filled. */
  value: T | null;
  onChange: (value: T) => void;
};

/** The Mix segmented control for an answer that starts out unpicked. */
export function SegmentPick<T extends string | number>({ options, value, onChange }: SegmentPickProps<T>) {
  return (
    <SegmentedControl<string>
      options={options.map((option) => ({ value: String(option.value), label: option.label }))}
      value={value === null ? '' : String(value)}
      onChange={(picked) => {
        const option = options.find((candidate) => String(candidate.value) === picked);
        if (option) onChange(option.value);
      }}
    />
  );
}
