import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch, type FieldErrors, type FieldPath, type FieldPathValue } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Loader2, Trash2 } from 'lucide-react';
import { ExerciseEquipment, MuscleGroup, ExerciseCategory, type PublicWorkoutResolution } from '@/api/generated';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { putFileToBlobStorage } from '@/components/library/pictureUpload';
import VisibilityToggle from '@/components/library/VisibilityToggle';
import {
  EMPTY_COVER,
  EMPTY_VALUES,
  NEW_EXERCISE_META,
  buildCreateRequest,
  buildUpdateRequest,
  describeSaveError,
  exerciseFormSchema,
  isReadOnlyExercise,
  metaFromDetail,
  publicWorkoutsOf,
  sameIds,
  valuesFromDetail,
  type CoverValue,
  type ExerciseFormValues,
  type MediaSlot,
  type ExerciseUsage,
  type PublicSessionRef,
  type PublicWorkoutRef,
  type SessionUsingRef,
  type WorkoutUsingExercise,
  workoutsUsingExerciseOf,
} from '@/components/training/exercises/ExerciseDrawerModel';
import ExerciseMadePrivateDialog from '@/components/training/exercises/ExerciseMadePrivateDialog';
import ExerciseMediaField from '@/components/training/exercises/ExerciseMediaField';
import ExerciseTagsSelect from '@/components/training/exercises/ExerciseTagsSelect';
import InstructionStepsEditor from '@/components/training/exercises/InstructionStepsEditor';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import MuscleMultiSelect from '@/components/training/exercises/MuscleMultiSelect';
import { useActiveRoles } from '@/hooks/useActiveRoles';
import {
  useCreateExercise,
  useDeleteExercise,
  useExercise,
  useGenerateExerciseUploadUrl,
  useUpdateExercise,
} from '@/hooks/useExercisesQueries';
import { useCreateTrainingTag, useReplaceExerciseTags, useTrainingTags } from '@/hooks/useTrainingTagsQueries';
import { getErrorCode, showApiError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/toast';

const SELECT_CLASS =
  'flex h-10 w-full min-w-0 appearance-none rounded-field border border-input bg-background py-1 pr-9 pl-3 text-copy text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive';

const MUSCLE_VALUES = Object.values(MuscleGroup);
const EQUIPMENT_VALUES = Object.values(ExerciseEquipment);
const CATEGORY_VALUES = Object.values(ExerciseCategory);

type TabValue = 'details' | 'body' | 'steps' | 'media';

/** The tab holding each field, in the order a failed validation looks for the first message. */
const FIELD_TABS: [keyof ExerciseFormValues, TabValue][] = [
  ['name', 'details'],
  ['category', 'details'],
  ['mainMuscles', 'body'],
  ['alsoWorkedMuscles', 'body'],
  ['equipment', 'details'],
  ['steps', 'steps'],
  ['video', 'media'],
  ['cover', 'media'],
  ['tagIds', 'details'],
];

/** The first message anywhere inside a react-hook-form error node (a field, or an array of step errors). */
function findMessage(node: unknown): string | null {
  if (typeof node !== 'object' || node === null) {
    return null;
  }
  if ('message' in node && typeof node.message === 'string' && node.message !== '') {
    return node.message;
  }
  for (const [key, child] of Object.entries(node)) {
    // `ref` points at a DOM element; its keys are not error nodes.
    if (key !== 'ref') {
      const found = findMessage(child);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

export interface ExerciseDrawerProps {
  open: boolean;
  /** The exercise to show; `null` is a new exercise. */
  exerciseId: string | null;
  onClose: () => void;
  /** The coach's own tags field. A caller that has no tags (the admin system-exercise page) passes false. */
  showTags?: boolean;
}

/**
 * Create, edit and view one exercise in a right-hand drawer. A new exercise is created first and then updated
 * for anything a create cannot carry (an uploaded file); once the create succeeded the drawer is in edit mode
 * for the new id, so a retry never creates a second copy. Tags are saved last and fail on their own.
 */
export default function ExerciseDrawer({ open, exerciseId, onClose, showTags = true }: ExerciseDrawerProps) {
  const { t } = useTranslation();
  const { hasRole } = useActiveRoles();
  const tagsEnabled = showTags && hasRole('Trainer');

  const detailQuery = useExercise(exerciseId, open);
  const tagsQuery = useTrainingTags(tagsEnabled && open);
  const createMutation = useCreateExercise();
  const updateMutation = useUpdateExercise();
  const deleteMutation = useDeleteExercise();
  const uploadUrlMutation = useGenerateExerciseUploadUrl();
  const createTagMutation = useCreateTrainingTag();
  const replaceTagsMutation = useReplaceExerciseTags();

  const form = useForm<ExerciseFormValues>({
    resolver: zodResolver(exerciseFormSchema),
    defaultValues: EMPTY_VALUES,
  });
  const { register, setValue, setError, clearErrors, getValues } = form;
  const errors = form.formState.errors;
  const { control } = form;
  const name = useWatch({ control, name: 'name' });
  const video = useWatch({ control, name: 'video' });
  const cover = useWatch({ control, name: 'cover' });
  const tagIds = useWatch({ control, name: 'tagIds' });
  const visibility = useWatch({ control, name: 'visibility' });
  const equipment = useWatch({ control, name: 'equipment' });
  const mainMuscles = useWatch({ control, name: 'mainMuscles' });
  const alsoWorkedMuscles = useWatch({ control, name: 'alsoWorkedMuscles' });
  const steps = useWatch({ control, name: 'steps' });

  // What the last successful response said; a retry builds on this, not on the first render's props.
  const session = useRef<{ id: string | null; version: number | undefined; savedTagIds: string[] }>({
    id: exerciseId,
    version: undefined,
    savedTagIds: [],
  });
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<TabValue>('details');
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The own Public workouts and sessions that block the private switch; set means the choice prompt is open.
  const [prompt, setPrompt] = useState<ExerciseUsage<PublicWorkoutRef, PublicSessionRef> | null>(null);
  const [resolving, setResolving] = useState<PublicWorkoutResolution | null>(null);
  // The own workouts and sessions that block a delete; set means the delete-mode prompt is open.
  const [deletePrompt, setDeletePrompt] = useState<ExerciseUsage<WorkoutUsingExercise, SessionUsingRef> | null>(null);
  const [deleteResolving, setDeleteResolving] = useState<PublicWorkoutResolution | null>(null);

  const detail = detailQuery.data;
  const meta = detail ? metaFromDetail(detail) : NEW_EXERCISE_META;
  const readOnly = detail ? isReadOnlyExercise(meta) : false;
  const currentId = exerciseId ?? createdId;
  const mode = readOnly ? 'view' : currentId ? 'edit' : 'create';
  const loadingDetail = exerciseId !== null && detailQuery.isPending;

  // Seed the form once, when the loaded exercise first arrives. Later refetches must not overwrite edits.
  const seeded = useRef(false);
  useEffect(() => {
    if (!detail || seeded.current) {
      return;
    }
    seeded.current = true;
    const seed = valuesFromDetail(detail);
    form.reset(seed);
    session.current.version = detail.version;
    session.current.savedTagIds = seed.tagIds;
  }, [detail, form]);

  function setField<K extends FieldPath<ExerciseFormValues>>(name: K, value: FieldPathValue<ExerciseFormValues, K>) {
    setValue(name, value, { shouldDirty: true });
    clearErrors(name);
  }

  /**
   * RHF's setValue skips a value it deems unchanged and compares objects by own keys, which a File has none of, so a
   * second picked file looks equal to the first. Clearing first makes the new file differ, so preview and save follow it.
   */
  function setCover(next: CoverValue) {
    if (next.file !== null && cover.file !== null && next.file !== cover.file) {
      setValue('cover', EMPTY_COVER, { shouldDirty: true });
    }
    setField('cover', next);
  }

  function toast(message: string) {
    useToastStore.getState().addToast(message, 'error');
  }

  function onInvalid(failed: FieldErrors<ExerciseFormValues>) {
    for (const [field, fieldTab] of FIELD_TABS) {
      const message = findMessage(failed[field]);
      if (message) {
        setTab(fieldTab);
        toast(t(message));
        return;
      }
    }
    toast(t('exercisesPage.drawer.errors.saveFailed'));
  }

  /**
   * Create, upload and update. `failed` means the failure was shown and the drawer stays open; `needs-choice` means
   * the update was refused because own Public workouts use the exercise, and the prompt is open.
   */
  async function saveExercise(
    submitted: ExerciseFormValues,
    resolution?: PublicWorkoutResolution,
  ): Promise<'saved' | 'failed' | 'needs-choice'> {
    const state = session.current;
    // The values this save sends; an upload swaps its file for the blob URL here and in the form.
    let cover = submitted.cover;
    let justCreated = false;
    let uploadedAny = false;
    let uploading: MediaSlot | null = null;
    try {
      if (state.id === null) {
        const created = await createMutation.mutateAsync(buildCreateRequest(submitted, meta));
        if (!created.exerciseId) {
          throw new Error('The create response carried no exercise id');
        }
        state.id = created.exerciseId;
        state.version = created.version;
        justCreated = true;
        setCreatedId(created.exerciseId);
      }
      const id = state.id;

      /** Uploads the picked cover file; returns its blob URL, or null after showing a failed PUT. */
      async function upload(slot: MediaSlot, file: File): Promise<string | null> {
        uploading = slot;
        const target = await uploadUrlMutation.mutateAsync({ exerciseId: id, contentType: file.type });
        if (!target.uploadUrl || !target.blobUrl) {
          throw new Error('The upload-url response carried no uploadUrl or blobUrl');
        }
        try {
          await putFileToBlobStorage(target.uploadUrl, file);
        } catch {
          toast(t('exercisesPage.drawer.errors.uploadFailed'));
          setError(slot, { type: 'server', message: t('exercisesPage.drawer.errors.uploadFailed') });
          setTab('media');
          return null;
        }
        uploading = null;
        uploadedAny = true;
        return target.blobUrl;
      }

      if (cover.file) {
        const blobUrl = await upload('cover', cover.file);
        if (blobUrl === null) {
          return 'failed';
        }
        cover = { url: blobUrl, file: null };
        setValue('cover', cover);
      }

      if (!justCreated || uploadedAny) {
        const updated = await updateMutation.mutateAsync({
          exerciseId: id,
          request: buildUpdateRequest({ ...submitted, cover }, meta, state.version, resolution),
        });
        state.version = updated.version;
      }
      return 'saved';
    } catch (error) {
      // Nothing was written; the prompt owns the next step. A resend carries a resolution, so it never asks again.
      const publicWorkouts = resolution === undefined ? publicWorkoutsOf(error) : null;
      if (publicWorkouts) {
        setPrompt(publicWorkouts);
        return 'needs-choice';
      }
      const failure = describeSaveError(error, uploading);
      toast(failure.message);
      if (failure.field) {
        setError(failure.field, { type: 'server', message: failure.message });
        setTab('media');
      }
      return 'failed';
    }
  }

  /** Replaces the caller's tags when the set changed. The exercise is already saved when this fails. */
  async function saveTags(submitted: ExerciseFormValues): Promise<boolean> {
    const state = session.current;
    if (!tagsEnabled || state.id === null || sameIds(submitted.tagIds, state.savedTagIds)) {
      return true;
    }
    try {
      await replaceTagsMutation.mutateAsync({ exerciseId: state.id, tagIds: submitted.tagIds });
      state.savedTagIds = [...submitted.tagIds];
      return true;
    } catch (error) {
      showApiError(error, 'exercisesPage.drawer.errors.tagsFailed');
      setError('tagIds', { type: 'server', message: t('exercisesPage.drawer.errors.tagsFailed') });
      setTab('details');
      return false;
    }
  }

  async function submit(submitted: ExerciseFormValues, resolution?: PublicWorkoutResolution): Promise<boolean> {
    setSaving(true);
    try {
      if (!readOnly && (await saveExercise(submitted, resolution)) !== 'saved') {
        return false;
      }
      if (!(await saveTags(submitted))) {
        return false;
      }
      onClose();
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function onSubmit(submitted: ExerciseFormValues) {
    await submit(submitted);
  }

  /** Sends the same update again, now with the coach's choice. The form is read afresh: an earlier upload swapped its file for a URL. */
  async function resolvePrompt(resolution: PublicWorkoutResolution) {
    setResolving(resolution);
    try {
      await submit(getValues(), resolution);
    } finally {
      setResolving(null);
      setPrompt(null);
    }
  }

  async function handleCreateTag(name: string) {
    const selected = getValues('tagIds');
    try {
      const tag = await createTagMutation.mutateAsync(name);
      if (tag.id) {
        setField('tagIds', [...selected, tag.id]);
      }
    } catch (error) {
      if (getErrorCode(error) === 'TRAINING_TAG_NAME_ALREADY_EXISTS') {
        const existing = (tagsQuery.data ?? []).find((tag) => tag.name?.trim().toLowerCase() === name.toLowerCase());
        if (existing?.id && !selected.includes(existing.id)) {
          setValue('tagIds', [...selected, existing.id], { shouldDirty: true });
        }
      }
      showApiError(error, 'exercisesPage.drawer.errors.tagCreateFailed');
      setError('tagIds', { type: 'server', message: t('exercisesPage.drawer.errors.tagCreateFailed') });
    }
  }

  async function handleDelete(resolution?: PublicWorkoutResolution) {
    const state = session.current;
    if (state.id === null) {
      return;
    }
    try {
      await deleteMutation.mutateAsync({ exerciseId: state.id, version: state.version ?? 0, resolution });
      setDeleteOpen(false);
      setDeletePrompt(null);
      onClose();
    } catch (error) {
      setDeleteOpen(false);
      // A resend carries a resolution, so it never asks again.
      const workouts = resolution === undefined ? workoutsUsingExerciseOf(error) : null;
      if (workouts) {
        setDeletePrompt(workouts);
        return;
      }
      setDeletePrompt(null);
      showApiError(error, 'exercisesPage.drawer.errors.deleteFailed');
    }
  }

  async function resolveDeletePrompt(resolution: PublicWorkoutResolution) {
    setDeleteResolving(resolution);
    try {
      await handleDelete(resolution);
    } finally {
      setDeleteResolving(null);
    }
  }

  const rawStepErrors: unknown = errors.steps;
  const invalidStepIndexes = Array.isArray(rawStepErrors)
    ? (rawStepErrors as unknown[]).flatMap((entry, index) => (entry ? [index] : []))
    : [];
  const stepsListInvalid = Boolean(errors.steps) && invalidStepIndexes.length === 0;

  const muscleOptions = (excluded: string[]) =>
    MUSCLE_VALUES.map((muscle) => ({
      value: muscle,
      label: t(`enums.muscleGroup.${muscle}`),
      disabled: excluded.includes(muscle),
    }));

  const canSave = !loadingDetail && !detailQuery.isError && (!readOnly || tagsEnabled);
  const title = t(`exercisesPage.drawer.${mode}Title`);
  const subtitle = t(`exercisesPage.drawer.${mode}Subtitle`);

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next && !saving) {
            onClose();
          }
        }}
      >
        <SheetContent className="sm:w-drawer sm:max-w-none">
          <SheetHeader className="gap-1 border-b border-border p-6">
            <SheetTitle className="text-auth-title font-semibold">{title}</SheetTitle>
            <SheetDescription className="text-body">{subtitle}</SheetDescription>
          </SheetHeader>

          <form
            onSubmit={form.handleSubmit(onSubmit, onInvalid)}
            className="flex min-h-0 flex-1 flex-col px-6"
          >
            {loadingDetail ? (
              <p className="text-body text-muted-foreground">{t('common.loading')}</p>
            ) : detailQuery.isError ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-body text-destructive">{t('exercisesPage.drawer.loadError')}</p>
                <Button type="button" variant="outline" onClick={() => void detailQuery.refetch()}>
                  {t('exercisesPage.retry')}
                </Button>
              </div>
            ) : (
              <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)} className="min-h-0 flex-1 gap-4">
                <TabsList variant="underline" aria-label={t('exercisesPage.drawer.tabsLabel')}>
                  <TabsTrigger variant="underline" value="details">
                    {t('exercisesPage.drawer.tabs.details')}
                  </TabsTrigger>
                  <TabsTrigger variant="underline" value="body">
                    {t('exercisesPage.drawer.tabs.body')}
                  </TabsTrigger>
                  <TabsTrigger variant="underline" value="steps">
                    {t('exercisesPage.drawer.tabs.steps')}
                  </TabsTrigger>
                  <TabsTrigger variant="underline" value="media">
                    {t('exercisesPage.drawer.tabs.media')}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="details" className="flex flex-col gap-6 overflow-y-auto pb-4">
                  <div className={cn('grid gap-4', tagsEnabled ? 'grid-cols-2' : 'grid-cols-1')}>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="exercise-name">
                        {t('exercisesPage.drawer.basic.name')} <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="exercise-name"
                        {...register('name')}
                        disabled={readOnly}
                        aria-invalid={Boolean(errors.name)}
                        placeholder={t('exercisesPage.drawer.basic.namePlaceholder')}
                        className="h-10 text-copy"
                      />
                    </div>
                    {tagsEnabled && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="exercise-tags">{t('exercisesPage.drawer.tags.label')}</Label>
                        <ExerciseTagsSelect
                          id="exercise-tags"
                          tags={tagsQuery.data ?? []}
                          selectedIds={tagIds}
                          invalid={Boolean(errors.tagIds)}
                          isCreating={createTagMutation.isPending}
                          onChange={(ids) => setField('tagIds', ids)}
                          onCreate={handleCreateTag}
                        />
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="exercise-category">
                        {t('exercisesPage.drawer.basic.category')} <span className="text-destructive">*</span>
                      </Label>
                      <div className="relative">
                        <select
                          id="exercise-category"
                          {...register('category')}
                          disabled={readOnly}
                          aria-invalid={Boolean(errors.category)}
                          className={SELECT_CLASS}
                        >
                          <option value="">{t('exercisesPage.drawer.basic.categoryPlaceholder')}</option>
                          {CATEGORY_VALUES.map((category) => (
                            <option key={category} value={category}>
                              {t(`enums.category.${category}`)}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="exercise-equipment">{t('exercisesPage.drawer.basic.equipment')}</Label>
                      <MuscleMultiSelect
                        id="exercise-equipment"
                        ariaLabel={t('exercisesPage.drawer.basic.equipment')}
                        placeholder={t('exercisesPage.drawer.basic.equipmentPlaceholder')}
                        options={EQUIPMENT_VALUES.map((item) => ({ value: item, label: t(`enums.equipment.${item}`) }))}
                        selected={equipment}
                        invalid={Boolean(errors.equipment)}
                        disabled={readOnly}
                        onChange={(next) => setField('equipment', next as ExerciseEquipment[])}
                      />
                    </div>
                  </div>
                  {!readOnly && (
                    <VisibilityToggle
                      id="exercise-visibility"
                      entity="exercise"
                      value={visibility}
                      onChange={(next) => setField('visibility', next)}
                    />
                  )}
                </TabsContent>

                <TabsContent value="body" className="flex flex-col gap-3 overflow-y-auto pb-4">
                  <p className="text-body text-muted-foreground">{t('exercisesPage.drawer.body.caption')}</p>
<div className="grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="exercise-main-muscles">{t('exercisesPage.drawer.body.main')}</Label>
                      <MuscleMultiSelect
                        id="exercise-main-muscles"
                        ariaLabel={t('exercisesPage.drawer.body.main')}
                        placeholder={t('exercisesPage.drawer.body.mainPlaceholder')}
                        options={muscleOptions(alsoWorkedMuscles)}
                        selected={mainMuscles}
                        invalid={Boolean(errors.mainMuscles)}
                        disabled={readOnly}
                        renderChip={(option) => <MuscleChip muscle={option.value as MuscleGroup} main />}
                        onChange={(next) => setField('mainMuscles', next as MuscleGroup[])}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="exercise-also-worked">{t('exercisesPage.drawer.body.alsoWorked')}</Label>
                      <MuscleMultiSelect
                        id="exercise-also-worked"
                        ariaLabel={t('exercisesPage.drawer.body.alsoWorked')}
                        placeholder={t('exercisesPage.drawer.body.alsoWorkedPlaceholder')}
                        options={muscleOptions(mainMuscles)}
                        selected={alsoWorkedMuscles}
                        invalid={Boolean(errors.alsoWorkedMuscles)}
                        disabled={readOnly}
                        renderChip={(option) => <MuscleChip muscle={option.value as MuscleGroup} main={false} />}
                        onChange={(next) => setField('alsoWorkedMuscles', next as MuscleGroup[])}
                      />
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="steps" className="flex flex-col gap-3 overflow-y-auto pb-4">
                  <InstructionStepsEditor
                    steps={steps}
                    disabled={readOnly}
                    invalidIndexes={invalidStepIndexes}
                    listInvalid={stepsListInvalid}
                    onChange={(next) => setField('steps', next)}
                  />
                </TabsContent>

                <TabsContent value="media" className="flex flex-col gap-3 overflow-y-auto pb-4">
                  <ExerciseMediaField
                    video={video}
                    cover={cover}
                    readOnly={readOnly}
                    videoInvalid={Boolean(errors.video)}
                    coverInvalid={Boolean(errors.cover)}
                    onVideoChange={(next) => setField('video', next)}
                    onCoverChange={setCover}
                    onFileRejected={(slot) => setError(slot, { type: 'client' })}
                  />
                </TabsContent>
              </Tabs>
            )}
          </form>

          <SheetFooter className="flex-row justify-between border-t border-line p-6">
            {mode === 'edit' ? (
              <Button
                type="button"
                variant="destructive"
                size="lg"
                className="font-semibold"
                disabled={saving}
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 aria-hidden="true" />
                {t('exercisesPage.drawer.delete')}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="font-semibold"
                disabled={saving}
                onClick={onClose}
              >
                {canSave ? t('common.cancel') : t('common.close')}
              </Button>
              {canSave && (
                <Button
                  type="button"
                  size="lg"
                  className="px-4 font-semibold"
                  disabled={saving}
                  onClick={() => void form.handleSubmit(onSubmit, onInvalid)()}
                >
                  {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {t('exercisesPage.drawer.save')}
                </Button>
              )}
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ExerciseMadePrivateDialog
        open={prompt !== null}
        exerciseName={name}
        workouts={prompt?.workouts ?? []}
        sessions={prompt?.sessions ?? []}
        resolving={resolving}
        onResolve={(resolution) => void resolvePrompt(resolution)}
        onCancel={() => setPrompt(null)}
      />

      <ExerciseMadePrivateDialog
        mode="deleted"
        open={deletePrompt !== null}
        exerciseName={name}
        workouts={deletePrompt?.workouts ?? []}
        sessions={deletePrompt?.sessions ?? []}
        resolving={deleteResolving}
        onResolve={(resolution) => void resolveDeletePrompt(resolution)}
        onCancel={() => setDeletePrompt(null)}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('exercisesPage.drawer.deleteDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('exercisesPage.drawer.deleteDialog.description', { name })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => void handleDelete()}
            >
              {t('exercisesPage.drawer.deleteDialog.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
