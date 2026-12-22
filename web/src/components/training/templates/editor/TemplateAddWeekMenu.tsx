import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Plus, TrendingUp } from 'lucide-react';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface Props {
  /** The number the new week gets. */
  weekNumber: number;
  onCopyLast: () => void;
  onCopyWithProgression: () => void;
  onEmpty: () => void;
  /** Why copying the last week is not allowed; asked only while the menu is open. */
  copyBlocked?: () => string | undefined;
  /** The trigger: the board's dashed "Add week" row. */
  children: ReactNode;
}

interface OptionProps {
  icon: ReactNode;
  title: string;
  hint: string;
  onSelect: () => void;
  blocked?: () => string | undefined;
}

function Option({ icon, title, hint, onSelect, blocked }: OptionProps) {
  const reason = blocked?.();
  return (
    <DropdownMenuItem onSelect={onSelect} disabled={Boolean(reason)} className="items-start gap-3 px-3 py-2">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-copy font-semibold text-ink">{title}</span>
        <span className="text-meta text-muted-foreground">{reason ?? hint}</span>
      </span>
    </DropdownMenuItem>
  );
}

/** The "Add week" menu: copy the last week (the first choice), copy it with a progression step, or add an empty week. */
export default function TemplateAddWeekMenu({ weekNumber, onCopyLast, onCopyWithProgression, onEmpty, copyBlocked, children }: Props) {
  const { t } = useTranslation();
  const { texts } = usePlanEditorHost();
  const base = 'trainingTemplates.editor.weekOps';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-80">
        <DropdownMenuLabel className="text-meta font-bold tracking-wider text-muted-foreground uppercase">
          {t(`${base}.addEyebrow`, { number: weekNumber })}
        </DropdownMenuLabel>
        <Option
          icon={<Copy aria-hidden="true" />}
          title={t(`${base}.copyLast`)}
          hint={t(`${base}.copyLastHint`, { number: weekNumber, previous: weekNumber - 1 })}
          onSelect={onCopyLast}
          blocked={copyBlocked}
        />
        <Option
          icon={<TrendingUp aria-hidden="true" />}
          title={t(`${base}.copyProgression`)}
          hint={t(`${base}.copyProgressionHint`)}
          onSelect={onCopyWithProgression}
          blocked={copyBlocked}
        />
        <Option icon={<Plus aria-hidden="true" />} title={t(`${base}.empty`)} hint={t(texts.emptyWeekHint)} onSelect={onEmpty} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
