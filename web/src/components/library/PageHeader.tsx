interface EyebrowProps {
  label: string;
  /** The sidebar section the page belongs to; picks the dot and label colour. */
  tone?: 'nutrition' | 'training';
}

const TONE_CLASSES = {
  nutrition: { text: 'text-nutrition', dot: 'bg-nutrition' },
  training: { text: 'text-training', dot: 'bg-training' },
} as const;

/** Dot + uppercase section label shown over a library page title. */
export function PageEyebrow({ label, tone = 'nutrition' }: EyebrowProps) {
  const classes = TONE_CLASSES[tone];
  return (
    <span className={`flex items-center gap-1.75 text-label font-semibold tracking-label uppercase ${classes.text}`}>
      <span className={`size-1.75 rounded-full ${classes.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

interface Props {
  eyebrow: string;
  title: string;
  tone?: EyebrowProps['tone'];
}

/** Eyebrow over the page title, shared by the library list pages. */
export default function PageHeader({ eyebrow, title, tone }: Props) {
  return (
    <div className="flex flex-col gap-1.5">
      <PageEyebrow label={eyebrow} tone={tone} />
      <h1 className="text-display font-semibold text-ink">{title}</h1>
    </div>
  );
}
