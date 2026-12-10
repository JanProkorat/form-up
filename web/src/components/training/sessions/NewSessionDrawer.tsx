import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Info, Loader2 } from 'lucide-react';
import {
  ExerciseDifficulty,
  LibraryVisibility,
  type CreateSessionTemplateRequest,
  type SessionTemplateDetailResponse,
} from '@/api/generated';
import WorkoutVisibilityControl, { PICKER_PILL_CLASS } from '@/components/training/workouts/WorkoutVisibilityControl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useCreateSession } from '@/hooks/useSessionsQueries';
import { getApiErrorMessage } from '@/lib/api-errors';
import { cn } from '@/lib/utils';

const NAME_MAX = 200;
const DESCRIPTION_MAX = 2000;

const sessionFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'sessionsPage.drawer.validation.nameRequired')
    .max(NAME_MAX, 'sessionsPage.drawer.validation.nameTooLong'),
  description: z.string().trim().max(DESCRIPTION_MAX, 'sessionsPage.drawer.validation.descriptionTooLong'),
  level: z.enum(ExerciseDifficulty),
  visibility: z.enum(LibraryVisibility),
});

type SessionFormValues = z.infer<typeof sessionFormSchema>;

const EMPTY_VALUES: SessionFormValues = {
  name: '',
  description: '',
  level: ExerciseDifficulty.Beginner,
  visibility: LibraryVisibility.Private,
};

function buildCreateRequest(values: SessionFormValues): CreateSessionTemplateRequest {
  return {
    name: values.name.trim(),
    description: values.description.trim() || undefined,
    difficulty: values.level,
    visibility: values.visibility,
  };
}

type TabValue = 'details' | 'level';

interface FormProps {
  create: (request: CreateSessionTemplateRequest) => Promise<SessionTemplateDetailResponse>;
  pending: boolean;
  onCancel: () => void;
  onCreated: (templateId: string) => void;
}

function NewSessionForm({ create, pending, onCancel, onCreated }: FormProps) {
  const { t } = useTranslation();
  const form = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema),
    defaultValues: EMPTY_VALUES,
  });
  const { register, setValue, control } = form;
  const errors = form.formState.errors;
  const level = useWatch({ control, name: 'level' });
  const visibility = useWatch({ control, name: 'visibility' });
  const [serverError, setServerError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabValue>('details');

  async function onSubmit(values: SessionFormValues) {
    setServerError(null);
    try {
      const created = await create(buildCreateRequest(values));
      if (!created.templateId) {
        throw new Error('The create response carried no template id');
      }
      onCreated(created.templateId);
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'sessionsPage.drawer.errors.saveFailed'));
      setTab('details');
    }
  }

  // Inactive tab panels unmount; only name and description can fail, and both live on Details.
  function onInvalid() {
    setTab('details');
  }

  // Client validation is the only message an invalid form shows; the first failed field names it.
  const clientMessage = errors.name?.message ?? errors.description?.message;
  const bannerError = clientMessage ? t(clientMessage) : serverError;

  return (
    <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} noValidate className="flex min-h-0 flex-1 flex-col">
      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)} className="min-h-0 flex-1 gap-0">
        <TabsList variant="underline" aria-label={t('sessionsPage.drawer.tabsLabel')} className="mx-6 mt-4">
          <TabsTrigger variant="underline" value="details">
            {t('sessionsPage.drawer.tabDetails')}
          </TabsTrigger>
          <TabsTrigger variant="underline" value="level">
            {t('sessionsPage.drawer.tabLevel')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-name">
            {t('sessionsPage.drawer.name')} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="session-name"
            {...register('name')}
            aria-invalid={Boolean(errors.name)}
            placeholder={t('sessionsPage.drawer.namePlaceholder')}
            className="h-10 text-copy"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-description">{t('sessionsPage.drawer.description')}</Label>
          <Textarea
            id="session-description"
            {...register('description')}
            aria-invalid={Boolean(errors.description)}
            placeholder={t('sessionsPage.drawer.descriptionPlaceholder')}
            rows={3}
          />
        </div>

        <WorkoutVisibilityControl
          value={visibility}
          onChange={(option) => setValue('visibility', option, { shouldDirty: true })}
          labelId="session-library-label"
          copyPrefix="sessionsPage.drawer"
        />
        </TabsContent>

        <TabsContent value="level" className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-2">
          <span id="session-level-label" className="text-copy font-semibold text-ink">
            {t('sessionsPage.drawer.level')} <span className="text-destructive">*</span>
          </span>
          <div role="group" aria-labelledby="session-level-label" className="flex flex-wrap gap-2">
            {Object.values(ExerciseDifficulty).map((option) => {
              const active = option === level;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setValue('level', option, { shouldDirty: true })}
                  className={cn(
                    PICKER_PILL_CLASS,
                    active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                  )}
                >
                  {active && <Check className="size-3.5" aria-hidden="true" />}
                  {t(`enums.difficulty.${option}`)}
                </button>
              );
            })}
          </div>
          <p className="text-body text-muted-foreground">{t('sessionsPage.drawer.levelHint')}</p>
        </div>

        <div className="flex gap-2.5 rounded-xl bg-sunken px-3.5 py-3 text-body leading-snug text-ink">
          <Info className="mt-0.5 size-4 shrink-0 text-training" aria-hidden="true" />
          <p>{t('sessionsPage.drawer.editorHint')}</p>
        </div>
        </TabsContent>
      </Tabs>

      {bannerError && (
        <p role="alert" className="mx-6 mb-4 rounded-field border border-destructive/40 bg-destructive/10 px-3 py-2 text-body text-destructive">
          {bannerError}
        </p>
      )}

      <SheetFooter className="flex-row justify-end gap-2 border-t border-line p-6">
        <Button type="button" variant="outline" size="lg" className="font-semibold" disabled={pending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="lg" className="px-4 font-semibold" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('sessionsPage.drawer.create')}
        </Button>
      </SheetFooter>
    </form>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called with the new session's id once it is saved; the page opens the editor for it. */
  onCreated: (templateId: string) => void;
}

/**
 * The New session drawer: name, description, level and who can see it. Create saves an empty session (workouts and
 * exercises come in the editor) and hands its id to `onCreated`. A failed save keeps the drawer open.
 */
export default function NewSessionDrawer({ open, onClose, onCreated }: Props) {
  const { t } = useTranslation();
  const createMutation = useCreateSession();

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !createMutation.isPending) {
          onClose();
        }
      }}
    >
      <SheetContent className="sm:w-drawer sm:max-w-none">
        <SheetHeader className="gap-1 border-b border-border p-6">
          <SheetTitle className="text-auth-title font-semibold">{t('sessionsPage.drawer.title')}</SheetTitle>
          <SheetDescription className="text-body">{t('sessionsPage.drawer.subtitle')}</SheetDescription>
        </SheetHeader>
        {/* Mounted only while the sheet is open, so every opening starts from an empty form. */}
        <NewSessionForm
          create={(request) => createMutation.mutateAsync(request)}
          pending={createMutation.isPending}
          onCancel={onClose}
          onCreated={onCreated}
        />
      </SheetContent>
    </Sheet>
  );
}
