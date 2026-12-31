import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import TemplatePicker, { type TemplatePickerProps } from '@/components/client-detail/plan-tab/TemplatePicker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

interface Props extends TemplatePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onUse: () => void;
  useDisabled: boolean;
  browseHref: string;
}

/** The template row in a dialog, with "Use <template>" and "Browse all". */
export default function TemplatePickerDialog({
  open,
  onOpenChange,
  title,
  onUse,
  useDisabled,
  browseHref,
  ...picker
}: Props) {
  const { t } = useTranslation();
  const { selected, copyKey } = picker;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[90vh] max-w-[calc(100%-2rem)] flex-col gap-5 overflow-y-auto sm:max-w-3xl"
      >
        <DialogTitle className="pr-8">{title}</DialogTitle>
        <TemplatePicker {...picker} />
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {selected && (
            <Button type="button" size="lg" className="gap-2" disabled={useDisabled} onClick={onUse}>
              <Check className="size-4" aria-hidden="true" />
              {t(`${copyKey}.use`, { name: selected.name })}
            </Button>
          )}
          <Link
            to={browseHref}
            className="ml-auto text-body font-semibold text-ink underline underline-offset-4 hover:no-underline"
          >
            {t(`${copyKey}.browseAll`)}
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
