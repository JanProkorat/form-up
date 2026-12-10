import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, ListChecks, MoreHorizontal } from 'lucide-react';
import { ExerciseDifficulty, LibraryVisibility, type SessionTemplateSummaryDto } from '@/api/generated';
import ListChip from '@/components/library/ListChip';
import { AttentionPill, LibraryBadge } from '@/components/training/workouts/WorkoutParts';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

// The table keeps this much width and the panel around it scrolls sideways below it, so no column is squeezed
// at 1024 px; the padding tightens below xl. The Level column is sized for the bars plus the longest level label
// ("Fortgeschritten" in de) at the 960 px minimum, since ListChip truncates.
const HEAD_CLASS = 'px-2 py-3.5 text-meta font-semibold xl:px-4';
const CELL_CLASS = 'px-2 py-2.75 align-middle xl:px-4';
const BODY_PART_LIMIT = 3;
const LEVEL_BARS: Record<ExerciseDifficulty, number> = {
  [ExerciseDifficulty.Beginner]: 1,
  [ExerciseDifficulty.Intermediate]: 2,
  [ExerciseDifficulty.Advanced]: 3,
};
const LEVEL_BAR_HEIGHTS = ['h-1.5', 'h-2.25', 'h-3'];

/** Three ascending bars, filled up to the level; decorative, the level name sits beside it. */
function LevelBars({ difficulty }: { difficulty: ExerciseDifficulty }) {
  const filled = LEVEL_BARS[difficulty] ?? 0;
  return (
    <span className="inline-flex items-end gap-0.5" aria-hidden="true">
      {LEVEL_BAR_HEIGHTS.map((height, index) => (
        <span key={height} className={`w-1 rounded-[1px] ${height} ${index < filled ? 'bg-ink' : 'bg-line'}`} />
      ))}
    </span>
  );
}

interface Props {
  sessions: SessionTemplateSummaryDto[];
  onCopy: (session: SessionTemplateSummaryDto) => void;
  onDelete: (session: SessionTemplateSummaryDto) => void;
}

/** "3 blocks · 9 exercises"; a session with no content yet says so. */
function contentSummary(session: SessionTemplateSummaryDto, t: TFunction): string {
  const blocks = session.blockCount ?? 0;
  const exercises = session.exerciseCount ?? 0;
  if (blocks === 0 && exercises === 0) {
    return t('sessionsPage.content.empty');
  }
  const exercisesText = t('sessionsPage.content.exercises', { count: exercises });
  return blocks === 0 ? exercisesText : `${t('sessionsPage.content.blocks', { count: blocks })} · ${exercisesText}`;
}

/** The sessions table. Presentational: loading, empty and error states are the page's. */
export default function SessionsTable({ sessions, onCopy, onDelete }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Table className="min-w-240 table-fixed [&_td]:whitespace-normal">
      <TableHeader className="sticky top-0 z-10 bg-card">
        <TableRow className="border-line hover:bg-transparent">
          <TableHead className={`w-[18%] ${HEAD_CLASS}`}>{t('sessionsPage.table.session')}</TableHead>
          <TableHead className={`w-[13%] ${HEAD_CLASS}`}>{t('sessionsPage.table.content')}</TableHead>
          <TableHead className={`w-[18%] ${HEAD_CLASS}`}>{t('sessionsPage.table.formats')}</TableHead>
          <TableHead className={`w-[16%] ${HEAD_CLASS}`}>{t('sessionsPage.table.bodyParts')}</TableHead>
          <TableHead className={`w-[7%] ${HEAD_CLASS}`}>{t('sessionsPage.table.time')}</TableHead>
          <TableHead className={`w-[18%] ${HEAD_CLASS}`}>{t('sessionsPage.table.level')}</TableHead>
          <TableHead className={`w-[10%] ${HEAD_CLASS}`}>{t('sessionsPage.table.usedIn')}</TableHead>
          <TableHead className={`w-12 ${HEAD_CLASS}`}>
            <span className="sr-only">{t('sessionsPage.table.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((session) => {
          const name = session.name ?? '';
          const bodyParts = session.bodyParts ?? [];
          const hiddenBodyParts = bodyParts.length - BODY_PART_LIMIT;
          const formats = session.formats ?? [];
          return (
            <TableRow
              key={session.templateId}
              className="cursor-pointer border-line"
              onClick={() => navigate(`/sessions/${session.templateId}`)}
            >
              <TableCell className={CELL_CLASS}>
                <div className="flex items-center gap-3">
                  <span
                    className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-training-soft text-training-ink"
                    aria-hidden="true"
                  >
                    <ListChecks className="size-4.5" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {/* The row click is the mouse shortcut; this link is the keyboard and screen-reader way in. */}
                      <Link
                        to={`/sessions/${session.templateId}`}
                        title={name}
                        onClick={(event) => event.stopPropagation()}
                        className="line-clamp-2 text-copy font-semibold break-words text-ink outline-none focus-visible:underline"
                      >
                        {name}
                      </Link>
                      <LibraryBadge
                        isPublic={session.visibility === LibraryVisibility.Public}
                        iconOnly
                        className="inline-flex shrink-0 text-muted-foreground"
                      />
                    </span>
                    {session.description && (
                      <span className="line-clamp-1 text-meta text-muted-foreground">{session.description}</span>
                    )}
                    {!session.isOwn && session.ownerName && (
                      <span className="truncate text-meta text-muted-foreground">
                        {t('sessionsPage.by', { name: session.ownerName })}
                      </span>
                    )}
                    {/* An exercise or workout change the owner has not handled yet; the list sends notes to the owner only. */}
                    {(session.attention?.length ?? 0) > 0 && (
                      <AttentionPill label={t('sessionsPage.attention.pill')} className="mt-1" />
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-copy text-ink`}>{contentSummary(session, t)}</TableCell>
              <TableCell className={CELL_CLASS}>
                <div className="flex flex-wrap items-center gap-1">
                  {formats.map((entry, index) => (
                    <WorkoutFormatChip key={`${entry.format}-${index}`} workout={entry} />
                  ))}
                </div>
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <div className="flex flex-wrap items-center gap-1">
                  {bodyParts.slice(0, BODY_PART_LIMIT).map((muscle) => (
                    <ListChip key={muscle}>{t(`enums.muscleGroup.${muscle}`)}</ListChip>
                  ))}
                  {hiddenBodyParts > 0 && (
                    <span className="text-meta font-semibold text-muted-foreground">+{hiddenBodyParts}</span>
                  )}
                </div>
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-copy whitespace-nowrap text-ink`}>
                {session.durationMinutes ? t('sessionsPage.minutes', { count: session.durationMinutes }) : '—'}
              </TableCell>
              <TableCell className={CELL_CLASS}>
                {session.difficulty && (
                  <ListChip icon={<LevelBars difficulty={session.difficulty} />}>
                    {t(`enums.difficulty.${session.difficulty}`)}
                  </ListChip>
                )}
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-copy whitespace-nowrap text-ink`}>
                {session.usedInPlanCount ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {t('sessionsPage.table.planCount', { count: session.usedInPlanCount })}
                  </span>
                ) : (
                  '—'
                )}
              </TableCell>
              {/* The menu content is portalled but still bubbles through React, so the cell swallows its clicks. */}
              <TableCell className={`${CELL_CLASS} text-right`} onClick={(event) => event.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('sessionsPage.rowMenu.label', { name })}
                    >
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link to={`/sessions/${session.templateId}`}>{t('sessionsPage.rowMenu.open')}</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onCopy(session)}>{t('sessionsPage.rowMenu.copy')}</DropdownMenuItem>
                    {session.isOwn && (
                      <DropdownMenuItem variant="destructive" onSelect={() => onDelete(session)}>
                        {t('sessionsPage.rowMenu.delete')}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
