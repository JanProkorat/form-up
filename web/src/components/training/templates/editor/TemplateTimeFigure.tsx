import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

interface Props {
  /** Minutes. */
  total: number;
  testId?: string;
  className?: string;
}

/** Minutes as a main figure: large numbers, small units ("1 h 23 min"). */
export default function TemplateTimeFigure({ total, testId, className }: Props) {
  const { t } = useTranslation();
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const parts: { value: number; unit: string }[] = [];
  if (hours > 0) parts.push({ value: hours, unit: t('trainingTemplates.editor.program.duration.hourUnit') });
  if (minutes > 0 || hours === 0) parts.push({ value: minutes, unit: t('trainingTemplates.editor.program.duration.minuteUnit') });
  return (
    <span data-testid={testId} className={cn('truncate text-lede font-bold text-ink tabular-nums', className)}>
      {parts.map((part, index) => (
        <span key={part.unit}>
          {index > 0 && ' '}
          {part.value}{' '}
          <span className="text-meta font-normal text-muted-foreground">{part.unit}</span>
        </span>
      ))}
    </span>
  );
}
