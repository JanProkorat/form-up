import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { ExerciseDifficulty, type SessionExerciseCopyDto } from '@/api/generated';
import MuscleChip from '@/components/training/exercises/MuscleChip';
import { useSessionBodyParts } from '@/components/training/sessions/editor/useSessionBodyParts';
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  summarizeSession,
  type SessionDraft,
} from '@/components/training/sessions/editor/sessionEditorModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type Edit = (update: (draft: SessionDraft) => SessionDraft, coalesceKey?: string) => void;

const LEVELS: readonly ExerciseDifficulty[] = [ExerciseDifficulty.Beginner, ExerciseDifficulty.Intermediate, ExerciseDifficulty.Advanced];

interface Props {
  draft: SessionDraft;
  /** The exercise snapshots the saved session keeps; their muscles feed the body parts. */
  copies: readonly SessionExerciseCopyDto[];
  /** Minutes worked out from the blocks, shown while there is no override. */
  autoMinutes: number;
  /** Another coach's session: every control is read-only. */
  readOnly: boolean;
  invalid: ReadonlySet<string>;
  edit: Edit;
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col justify-between">
      <span className="text-meta break-words text-muted-foreground">{label}</span>
      <span className="truncate text-body font-bold text-ink">{value}</span>
    </div>
  );
}

/** The "Session info" tab: name, description, level, estimated time, the summary card and the library line. */
export default function SessionInfoPanel({ draft, copies, autoMinutes, readOnly, invalid, edit }: Props) {
  const { t } = useTranslation();
  const summary = summarizeSession(draft);
  const bodyParts = useSessionBodyParts(draft, copies);
  const overridden = draft.estimatedMinutes.trim() !== '';
  const shownMinutes = overridden ? draft.estimatedMinutes : String(autoMinutes);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-3 pb-4.5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-editor-name">
            {t('sessionsPage.editor.info.name')} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="session-editor-name"
            value={draft.name}
            maxLength={MAX_NAME_LENGTH}
            disabled={readOnly}
            aria-invalid={invalid.has('name')}
            placeholder={t('sessionsPage.drawer.namePlaceholder')}
            className="h-9.5 text-copy font-semibold"
            onChange={(event) => edit((current) => ({ ...current, name: event.target.value }), 'name')}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-editor-description">{t('sessionsPage.editor.info.description')}</Label>
          <Textarea
            id="session-editor-description"
            value={draft.description}
            rows={3}
            maxLength={MAX_DESCRIPTION_LENGTH}
            disabled={readOnly}
            aria-invalid={invalid.has('description')}
            onChange={(event) => edit((current) => ({ ...current, description: event.target.value }), 'description')}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-editor-notes">{t('sessionsPage.editor.info.notes')}</Label>
          <Textarea
            id="session-editor-notes"
            value={draft.notes}
            rows={3}
            maxLength={MAX_NOTE_LENGTH}
            disabled={readOnly}
            aria-invalid={invalid.has('notes')}
            placeholder={t('trainingTemplates.editor.sessionView.notePlaceholder')}
            onChange={(event) => edit((current) => ({ ...current, notes: event.target.value }), 'notes')}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span id="session-editor-level-label" className="text-label font-bold tracking-label text-muted-foreground uppercase">
            {t('sessionsPage.editor.info.level')}
          </span>
          <div role="group" aria-labelledby="session-editor-level-label" className="flex flex-wrap gap-1.5">
            {LEVELS.map((level) => {
              const active = level === draft.difficulty;
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={active}
                  disabled={readOnly}
                  onClick={() => edit((current) => ({ ...current, difficulty: level }))}
                  className={cn(
                    'inline-flex h-7 cursor-pointer items-center rounded-full border px-3 text-body font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
                    active ? 'border-ink bg-ink text-primary-foreground' : 'border-line bg-background text-ink hover:bg-muted',
                  )}
                >
                  {t(`enums.difficulty.${level}`)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-editor-estimate">{t('sessionsPage.editor.info.estimated')}</Label>
          <div className="relative">
            <Input
              id="session-editor-estimate"
              value={draft.estimatedMinutes}
              inputMode="numeric"
              maxLength={4}
              disabled={readOnly}
              aria-invalid={invalid.has('estimatedMinutes')}
              placeholder={`~${autoMinutes}`}
              className={cn('h-9.5 text-copy font-semibold', overridden ? 'pr-12' : 'pr-20')}
              onChange={(event) => edit((current) => ({ ...current, estimatedMinutes: event.target.value }), 'estimate')}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-2 text-body text-muted-foreground">
              {!overridden && (
                <span
                  data-testid="estimate-auto"
                  className="rounded-md bg-training-soft px-1.5 py-0.5 text-caption font-bold tracking-label text-training-ink uppercase"
                >
                  {t('sessionsPage.editor.info.auto')}
                </span>
              )}
              {t('sessionsPage.editor.info.min')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="min-w-0 flex-1 text-meta text-muted-foreground">
              {overridden ? t('sessionsPage.editor.info.estimatedSet', { count: autoMinutes }) : t('sessionsPage.editor.info.estimatedHint')}
            </p>
            {overridden && !readOnly && (
              <Button type="button" variant="outline" size="sm" onClick={() => edit((current) => ({ ...current, estimatedMinutes: '' }))}>
                {t('sessionsPage.editor.info.backToAuto')}
              </Button>
            )}
          </div>
        </div>

        <section
          aria-label={t('sessionsPage.editor.summary.title')}
          className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-3.5 shadow-panel"
        >
          <h3 className="text-label font-bold tracking-label text-muted-foreground uppercase">{t('sessionsPage.editor.summary.title')}</h3>
          <div className="flex items-baseline gap-1.5">
            <span data-testid="summary-big" className="font-display text-auth-title font-semibold text-training-ink">
              ~{shownMinutes}
            </span>
            <span className="text-copy text-muted-foreground">{t('sessionsPage.editor.info.min')}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label={t('sessionsPage.editor.summary.blocks')} value={summary.blocks} />
            <Stat label={t('sessionsPage.editor.summary.exercises')} value={summary.exercises} />
            <Stat label={t('sessionsPage.editor.summary.formats')} value={summary.formats} />
          </div>
          {bodyParts.main.length + bodyParts.also.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-meta text-muted-foreground">{t('sessionsPage.editor.summary.bodyParts')}</span>
              <ul className="flex flex-wrap gap-1.5" aria-label={t('sessionsPage.editor.summary.bodyParts')}>
                {bodyParts.main.map((muscle) => (
                  <li key={`main-${muscle}`}>
                    <MuscleChip muscle={muscle} main />
                  </li>
                ))}
                {bodyParts.also.map((muscle) => (
                  <li key={`also-${muscle}`}>
                    <MuscleChip muscle={muscle} main={false} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-body text-muted-foreground">
        <Lock className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">{t(`sessionsPage.drawer.visibility.${draft.visibility}`)}</span>
      </div>
    </div>
  );
}
