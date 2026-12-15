import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '@dnd-kit/react';
import { CalendarRange, GripVertical, Loader2, Plus, Search, Timer } from 'lucide-react';
import { SessionOwnerTab, WorkoutOwnerTab, type SessionTemplateSummaryDto, type TrainingPlanTemplateSummaryDto } from '@/api/generated';
import LibraryLoadMoreSentinel from '@/components/library/LibraryLoadMoreSentinel';
import { WorkoutRow } from '@/components/training/sessions/editor/SessionLibraryPanel';
import { LIBRARY_SESSION_DRAG, LIBRARY_TEMPLATE_DRAG } from '@/components/training/templates/editor/template-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useScrollTopOnChange } from '@/hooks/useInfiniteLibrary';
import { useInfiniteSessions } from '@/hooks/useSessionsQueries';
import { useInfiniteTrainingTemplates } from '@/hooks/useTrainingTemplatesQueries';
import { useInfiniteWorkouts } from '@/hooks/useWorkoutsQueries';
import { cn } from '@/lib/utils';

export type TemplateLibraryTab = 'sessions' | 'workouts' | 'exercises' | 'templates';

const PAGE_SIZE = 20;

interface SessionRowProps {
  session: SessionTemplateSummaryDto;
  adding: boolean;
  /** "+" is off (no day selected); the row still drags. */
  addDisabled: boolean;
  onAdd: (templateId: string) => void;
}

/** One library session: the row drags onto a day, "+" puts it on the selected day. */
function SessionRow({ session, adding, addDisabled, onAdd }: SessionRowProps) {
  const { t } = useTranslation();
  const name = session.name ?? '';
  const id = session.templateId ?? '';
  const { ref, handleRef, isDragging } = useDraggable({
    id: `library-session:${id}`,
    type: LIBRARY_SESSION_DRAG,
    data: { kind: 'library-session', templateId: id, name },
    sensors: LIBRARY_SENSORS,
  });
  const subline = [
    t('trainingTemplates.editor.library.sessionMinutes', { count: session.durationMinutes ?? session.computedDurationMinutes ?? 0 }),
    t('trainingTemplates.editor.library.sessionBlocks', { count: session.blockCount ?? 0 }),
  ].join(' · ');

  return (
    <li
      ref={ref}
      data-testid="library-session"
      className={cn('flex items-center gap-2 rounded-xl border border-line bg-card p-2 shadow-panel', isDragging && 'opacity-50')}
    >
      <div
        ref={handleRef}
        aria-label={t('trainingTemplates.editor.library.drag', { name })}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-2 active:cursor-grabbing"
      >
        <GripVertical className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-training-soft text-training" aria-hidden="true">
          <Timer className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-copy font-semibold text-ink">{name}</span>
          <span className="truncate text-meta text-muted-foreground">{subline}</span>
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        data-no-drag
        disabled={adding || addDisabled}
        className="shrink-0 rounded-full"
        aria-label={t('trainingTemplates.editor.library.add', { name })}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => onAdd(id)}
      >
        {adding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
      </Button>
    </li>
  );
}

interface TemplateRowProps {
  template: TrainingPlanTemplateSummaryDto;
  adding: boolean;
  onAdd: (templateId: string, name: string) => void;
}

/** One library template: the row drags onto a week, "+" lays its sessions over this template. */
function TemplateRow({ template, adding, onAdd }: TemplateRowProps) {
  const { t } = useTranslation();
  const name = template.name ?? '';
  const id = template.templateId ?? '';
  const { ref, handleRef, isDragging } = useDraggable({
    id: `library-template:${id}`,
    type: LIBRARY_TEMPLATE_DRAG,
    data: { kind: 'library-template', templateId: id, name },
    sensors: LIBRARY_SENSORS,
  });
  return (
    <li
      ref={ref}
      data-testid="library-template"
      className={cn('flex items-center gap-2 rounded-xl border border-line bg-card p-2 shadow-panel', isDragging && 'opacity-50')}
    >
      <div
        ref={handleRef}
        aria-label={t('trainingTemplates.editor.library.dragTemplate', { name })}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-2 active:cursor-grabbing"
      >
        <GripVertical className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-training-soft text-training" aria-hidden="true">
          <CalendarRange className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-copy font-semibold text-ink">{name}</span>
          <span className="truncate text-meta text-muted-foreground">
            {[
              t('trainingTemplates.table.weeks', { count: template.weekCount ?? 0 }),
              t('trainingTemplates.table.days', { count: template.daysPerWeek ?? 0 }),
            ].join(' · ')}
          </span>
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        data-no-drag
        disabled={adding}
        className="shrink-0 rounded-full"
        aria-label={t('trainingTemplates.editor.library.addTemplate', { name })}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => onAdd(id, name)}
      >
        {adding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
      </Button>
    </li>
  );
}

interface ListProps {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  hint: string;
  /** When set it replaces the hint and the rows' "+" buttons are disabled (the drag handles stay). */
  addDisabledHint?: string;
  pending: boolean;
  error: boolean;
  onRetry: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  nextPageFailed: boolean;
  onLoadMore: () => void;
  children: ReactNode;
}

/** The search box, hint and scrolling list (which loads more as it scrolls) every list tab shares. */
function LibraryList({ search, onSearch, placeholder, hint, addDisabledHint, pending, error, onRetry, hasNextPage, isFetchingNextPage, nextPageFailed, onLoadMore, children }: ListProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollTopOnChange(scrollRef, search);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pb-4.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={search}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-9 pl-9"
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      <p className="text-meta text-muted-foreground">{addDisabledHint ?? hint}</p>
      <div ref={scrollRef} className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
        {pending && (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        )}
        {error && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-body text-muted-foreground">{t('trainingTemplates.editor.library.loadError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {t('trainingTemplates.retry')}
            </Button>
          </div>
        )}
        {/* Rows switch off their own "+" when adding is off: a disabled fieldset would also disable a row's info button. */}
        {!pending && !error && <ul className="flex flex-col gap-2">{children}</ul>}
        {!pending && !error && (
          <LibraryLoadMoreSentinel
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            failed={nextPageFailed}
            onLoadMore={onLoadMore}
            scrollRef={scrollRef}
          />
        )}
      </div>
    </div>
  );
}

interface Props {
  tab: TemplateLibraryTab;
  onTabChange: (tab: TemplateLibraryTab) => void;
  /** This template's id, left out of the Templates list. */
  templateId: string;
  /** The library session or workout being fetched for a day, if any. */
  addingId: string | null;
  onAddSession: (sessionTemplateId: string) => void;
  onAddWorkout: (workoutId: string) => void;
  /** "+" on a template row: its sessions go onto this template week by week, after a choice when it has content. */
  onAddTemplate: (templateId: string, name: string) => void;
  /** An exercise "+": a new session on the selected day in the Program view, a block in the Session view. */
  onAddExercise: (ref: ExerciseRef) => void;
  /** Set while "+" has no target (Program view, no day selected): Sessions, Workouts and Exercises "+" are disabled and this is shown. */
  addDisabledHint?: string;
}

/** The "Library" tab of the editor: Sessions, Workouts, Exercises and Templates sub-tabs with counts. */
export default function TemplateLibraryPanel({ tab, onTabChange, templateId, addingId, onAddSession, onAddWorkout, onAddTemplate, onAddExercise, addDisabledHint }: Props) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);

  const sessions = useInfiniteSessions({ search, owner: SessionOwnerTab.All, bodyPart: [], format: [], level: [], time: [], pageSize: PAGE_SIZE });
  const workouts = useInfiniteWorkouts({ search, owner: WorkoutOwnerTab.All, bodyPart: [], format: [], equipment: [], tags: [], pageSize: PAGE_SIZE });
  const templates = useInfiniteTrainingTemplates({ search, goal: [], length: [], daysPerWeek: [], inUse: [], pageSize: PAGE_SIZE });

  function switchTab(next: TemplateLibraryTab) {
    setSearchInput('');
    onTabChange(next);
  }

  function setSearch(value: string) {
    setSearchInput(value);
  }

  // The board shows the four sub-tabs on one line, without counts.
  const tabs: { id: TemplateLibraryTab; label: string }[] = [
    { id: 'sessions', label: t('trainingTemplates.editor.library.sessions') },
    { id: 'workouts', label: t('trainingTemplates.editor.library.workouts') },
    { id: 'exercises', label: t('trainingTemplates.editor.library.exercises') },
    { id: 'templates', label: t('trainingTemplates.editor.library.templates') },
  ];

  const sessionItems = sessions.data?.pages.flatMap((page) => page.items) ?? [];
  const workoutItems = workouts.data?.pages.flatMap((page) => page.items) ?? [];
  const templateItems = (templates.data?.pages.flatMap((page) => page.items) ?? []).filter((template) => template.templateId !== templateId);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pt-3">
      <div role="tablist" aria-label={t('trainingTemplates.editor.library.tabs')} className="flex flex-wrap gap-1 px-4">
        {tabs.map(({ id, label }) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => switchTab(id)}
              className={cn(
                'inline-flex h-9 min-w-0 cursor-pointer shrink-0 items-center rounded-full border px-2 text-copy font-bold whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                selected ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'exercises' && <ExerciseLibraryPanel readOnly={false} onAdd={onAddExercise} hint={t('trainingTemplates.editor.library.exercisesHint')} addDisabledHint={addDisabledHint} />}

      {tab === 'sessions' && (
        <LibraryList
          search={searchInput}
          onSearch={setSearch}
          placeholder={t('trainingTemplates.editor.library.searchSessions')}
          hint={t('trainingTemplates.editor.library.sessionsHint')}
          addDisabledHint={addDisabledHint}
          pending={sessions.isPending}
          error={sessions.isError && !sessions.isFetchNextPageError}
          onRetry={() => void sessions.refetch()}
          hasNextPage={sessions.hasNextPage}
          isFetchingNextPage={sessions.isFetchingNextPage}
          nextPageFailed={sessions.isFetchNextPageError}
          onLoadMore={() => void sessions.fetchNextPage()}
        >
          {sessionItems.map((session) => (
            <SessionRow
              key={session.templateId}
              session={session}
              adding={addingId === session.templateId}
              addDisabled={addDisabledHint !== undefined}
              onAdd={onAddSession}
            />
          ))}
          {sessionItems.length === 0 && <li className="text-body text-muted-foreground">{t('trainingTemplates.editor.library.emptySessions')}</li>}
        </LibraryList>
      )}

      {tab === 'workouts' && (
        <LibraryList
          search={searchInput}
          onSearch={setSearch}
          placeholder={t('trainingTemplates.editor.library.searchWorkouts')}
          hint={t('trainingTemplates.editor.library.workoutsHint')}
          addDisabledHint={addDisabledHint}
          pending={workouts.isPending}
          error={workouts.isError && !workouts.isFetchNextPageError}
          onRetry={() => void workouts.refetch()}
          hasNextPage={workouts.hasNextPage}
          isFetchingNextPage={workouts.isFetchingNextPage}
          nextPageFailed={workouts.isFetchNextPageError}
          onLoadMore={() => void workouts.fetchNextPage()}
        >
          {workoutItems.map((workout) => (
            <WorkoutRow
              key={workout.templateId}
              workout={workout}
              adding={addingId === workout.templateId}
              addDisabled={addDisabledHint !== undefined}
              onAdd={onAddWorkout}
            />
          ))}
          {workoutItems.length === 0 && <li className="text-body text-muted-foreground">{t('sessionsPage.editor.library.emptyWorkouts')}</li>}
        </LibraryList>
      )}

      {tab === 'templates' && (
        <LibraryList
          search={searchInput}
          onSearch={setSearch}
          placeholder={t('trainingTemplates.editor.library.searchTemplates')}
          hint={t('trainingTemplates.editor.library.templatesHint')}
          pending={templates.isPending}
          error={templates.isError && !templates.isFetchNextPageError}
          onRetry={() => void templates.refetch()}
          hasNextPage={templates.hasNextPage}
          isFetchingNextPage={templates.isFetchingNextPage}
          nextPageFailed={templates.isFetchNextPageError}
          onLoadMore={() => void templates.fetchNextPage()}
        >
          {templateItems.map((template) => (
            <TemplateRow key={template.templateId} template={template} adding={addingId === template.templateId} onAdd={onAddTemplate} />
          ))}
          {templateItems.length === 0 && <li className="text-body text-muted-foreground">{t('trainingTemplates.editor.library.emptyTemplates')}</li>}
        </LibraryList>
      )}
    </div>
  );
}
