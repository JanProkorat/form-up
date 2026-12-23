import { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getErrorStatus, showApiError, showError, showSuccess } from '@/lib/api-errors';

const MAX_NAME_LENGTH = 200;

const formSchema = z.object({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
});

type FormValues = z.infer<typeof formSchema>;

interface Props {
  clientId: string;
  /** The plan being saved; the dialog is closed while this is undefined. */
  plan?: { planId: string; name: string };
  onClose: () => void;
  /** Translation key of the dialog's copy block. */
  copyKey: string;
  saveTemplate: (planId: string, name: string) => Promise<unknown>;
  /** Template lists to refresh after saving. */
  templatesQueryKey: QueryKey;
  /** Shown on 404 instead of the server's own code, which may name the wrong thing. */
  notFoundKey?: string;
}

/** Small dialog that saves a finished plan as a private template, prefilled with the plan's name. */
export default function SaveAsTemplateDialog({
  clientId,
  plan,
  onClose,
  copyKey,
  saveTemplate,
  templatesQueryKey,
  notFoundKey,
}: Props) {
  const { t } = useTranslation();
  const nameId = useId();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: plan?.name ?? '' },
  });

  useEffect(() => {
    if (plan) {
      reset({ name: plan.name });
    }
  }, [plan, reset]);

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => saveTemplate(plan?.planId ?? '', values.name.trim()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: templatesQueryKey });
      showSuccess(`${copyKey}.success`);
      onClose();
    },
    onError: (error) => {
      const gone = getErrorStatus(error) === 404;
      if (gone && notFoundKey) {
        showError(notFoundKey);
      } else {
        showApiError(error, `${copyKey}.error`);
      }
      if (gone) {
        void queryClient.invalidateQueries({ queryKey: ['client-plans', clientId] });
        onClose();
      }
    },
  });

  return (
    <Dialog open={Boolean(plan)} onOpenChange={(open) => !open && !saveMutation.isPending && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit((values) => saveMutation.mutate(values))} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t(`${copyKey}.title`)}</DialogTitle>
            <DialogDescription>{t(`${copyKey}.description`)}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>{t(`${copyKey}.name`)}</Label>
            <Input
              id={nameId}
              {...register('name')}
              aria-invalid={Boolean(errors.name)}
              className="h-10"
              autoComplete="off"
            />
            {errors.name && (
              <p role="alert" className="text-meta text-destructive">
                {t(`${copyKey}.nameInvalid`, { max: MAX_NAME_LENGTH })}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saveMutation.isPending}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {t(`${copyKey}.submit`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
