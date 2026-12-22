import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '@dnd-kit/react';
import { GripVertical, Loader2, Plus, Search, Timer } from 'lucide-react';
import { SessionOwnerTab, WorkoutOwnerTab, type SessionTemplateSummaryDto } from '@/api/generated';
import LibraryLoadMoreSentinel from '@/components/library/LibraryLoadMoreSentinel';
import { WorkoutRow } from '@/components/training/sessions/editor/SessionLibraryPanel';
import { LIBRARY_SESSION_DRAG } from '@/components/training/templates/editor/template-editor-drag';
import type { ExerciseRef } from '@/components/training/workouts/editor/workoutEditorModel';
import ExerciseLibraryPanel from '@/components/training/workouts/editor/ExerciseLibraryPanel';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useScrollTopOnChange } from '@/hooks/useInfiniteLibrary';
import { useInfiniteSessions } from '@/hooks/useSessionsQueries';
import { useInfiniteWorkouts } from '@/hooks/useWorkoutsQueries';
import { cn } from '@/lib/utils';

/** The built-in sub-tabs, or the id of a host's extra one. */
export type TemplateLibraryTab = 'sessions' | 'workouts' | 'exercises' | (string & {});

export interface LibraryExtraTab {
  id: string;
  label: string;
  content: ReactNode;
}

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
  /** The library session or workout being fetched for a day, if any. */
  addingId: string | null;
  onAddSession: (sessionTemplateId: string) => void;
  onAddWorkout: (workoutId: string) => void;
  /** An exercise "+": a new session on the selected day in the Program view, a block in the Session view. */
  onAddExercise: (ref: ExerciseRef) => void;
  /** Set while "+" has no target (Program view, no day selected): Sessions, Workouts and Exercises "+" are disabled and this is shown. */
  addDisabledHint?: string;
  /** A host's own sub-tabs, after the three of the library. */
  extraTabs?: LibraryExtraTab[];
}

/** The "Library" tab of the editor: Sessions, Workouts and Exercises sub-tabs. */
export default function TemplateLibraryPanel({ tab, onTabChange, addingId, onAddSession, onAddWorkout, onAddExercise, addDisabledHint, extraTabs = [] }: Props) {
  const { t } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);

  const sessions = useInfiniteSessions({ search, owner: SessionOwnerTab.All, bodyPart: [], format: [], level: [], time: [], pageSize: PAGE_SIZE });
  const workouts = useInfiniteWorkouts({ search, owner: WorkoutOwnerTab.All, bodyPart: [], format: [], equipment: [], tags: [], pageSize: PAGE_SIZE });

  function switchTab(next: TemplateLibraryTab) {
    setSearchInput('');
    onTabChange(next);
  }

  function setSearch(value: string) {
    setSearchInput(value);
  }

  // Pill tabs styled as in the nutrition plan editor's library; no counts, so all three fit one row of the drawer.
  const tabs: { id: TemplateLibraryTab; label: string }[] = [
    { id: 'sessions', label: t('trainingTemplates.editor.library.sessions') },
    { id: 'workouts', label: t('trainingTemplates.editor.library.workouts') },
    { id: 'exercises', label: t('trainingTemplates.editor.library.exercises') },
    ...extraTabs,
  ];

  const sessionItems = sessions.data?.pages.flatMap((page) => page.items) ?? [];
  const workoutItems = workouts.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pt-3">
      <div role="tablist" aria-label={t('trainingTemplates.editor.library.tabs')} className={cn('flex flex-wrap justify-center', extraTabs.length > 0 ? 'gap-1 px-3' : 'gap-1.5 px-4')}>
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
                'inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full border font-semibold whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                // A fourth tab only fits the drawer's row with tighter pills.
                extraTabs.length > 0 ? 'px-1.5 text-meta' : 'px-3.5 text-body',
                selected ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-card text-ink hover:bg-muted',
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {extraTabs.find((extra) => extra.id === tab)?.content}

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
    </div>
  );
}
