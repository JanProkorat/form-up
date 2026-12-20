import { useTranslation } from 'react-i18next';
import type { MuscleGroup } from '@/api/generated';
import { cn } from '@/lib/utils';

interface Props {
  main: readonly MuscleGroup[];
  also: readonly MuscleGroup[];
  testId?: string;
  className?: string;
}

/** The body parts worked, as one line of text: "Mainly …" in ink, then "· Also …" muted. Nothing when there are none. */
export default function TemplateBodyPartsText({ main, also, testId, className }: Props) {
  const { t } = useTranslation();
  if (main.length + also.length === 0) {
    return null;
  }
  const names = (muscles: readonly MuscleGroup[]) => muscles.map((muscle) => t(`enums.muscleGroup.${muscle}`)).join(', ');
  return (
    <p data-testid={testId} className={cn('min-w-0 text-ink', className)}>
      {main.length > 0 && (
        <>
          <span className="text-meta text-muted-foreground">{t('trainingTemplates.editor.dayView.mainParts')}</span> {names(main)}
        </>
      )}
      {main.length > 0 && also.length > 0 && <span className="text-muted-foreground">{' · '}</span>}
      {also.length > 0 && (
        <>
          <span className="text-meta text-muted-foreground">{t('trainingTemplates.editor.dayView.alsoParts')}</span>{' '}
          <span className="text-muted-foreground">{names(also)}</span>
        </>
      )}
    </p>
  );
}
