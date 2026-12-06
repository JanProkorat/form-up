import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import type { WorkoutTemplateListItem } from '@/api/generated';
import { BodyPartChips, LibraryLabel, NeedsAttentionPill, TagChips } from '@/components/training/workouts/WorkoutParts';
import WorkoutFormatChip from '@/components/training/workouts/WorkoutFormatChip';
import { workoutMeta } from '@/components/training/workouts/workoutFormatModel';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

// The table keeps this much width and the panel around it scrolls sideways below it, so no column is squeezed
// at 1024 px; the padding tightens below xl.
const HEAD_CLASS = 'px-2 py-3.5 text-meta font-semibold xl:px-4';
const CELL_CLASS = 'px-2 py-2.75 align-middle xl:px-4';

interface Props {
  workouts: WorkoutTemplateListItem[];
  onDelete: (workout: WorkoutTemplateListItem) => void;
}

/** The workouts table. Presentational: loading, empty and error states are the page's. */
export default function WorkoutsTable({ workouts, onDelete }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Table className="min-w-240 table-fixed [&_td]:whitespace-normal">
      <TableHeader className="sticky top-0 z-10 bg-card">
        <TableRow className="border-line hover:bg-transparent">
          <TableHead className={`w-[24%] ${HEAD_CLASS}`}>{t('workoutsPage.table.name')}</TableHead>
          <TableHead className={`w-[14%] ${HEAD_CLASS}`}>{t('workoutsPage.table.exercises')}</TableHead>
          <TableHead className={`w-[22%] ${HEAD_CLASS}`}>{t('workoutsPage.table.bodyParts')}</TableHead>
          <TableHead className={`w-[15%] ${HEAD_CLASS}`}>{t('workoutsPage.table.format')}</TableHead>
          <TableHead className={`w-[12%] ${HEAD_CLASS}`}>{t('workoutsPage.table.tags')}</TableHead>
          <TableHead className={`w-[10%] ${HEAD_CLASS}`}>{t('workoutsPage.table.library')}</TableHead>
          <TableHead className={`w-12 ${HEAD_CLASS}`}>
            <span className="sr-only">{t('workoutsPage.table.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {workouts.map((workout) => {
          const name = workout.name ?? '';
          return (
            <TableRow
              key={workout.templateId}
              className="cursor-pointer border-line"
              onClick={() => navigate(`/workouts/${workout.templateId}`)}
            >
              <TableCell className={CELL_CLASS}>
                <div className="flex min-w-0 flex-col gap-0.5">
                  {/* The row click is the mouse shortcut; this link is the keyboard and screen-reader way in. */}
                  <Link
                    to={`/workouts/${workout.templateId}`}
                    title={name}
                    onClick={(event) => event.stopPropagation()}
                    className="line-clamp-2 text-copy font-semibold break-words text-ink outline-none focus-visible:underline"
                  >
                    {name}
                  </Link>
                  {!workout.isOwn && workout.ownerName && (
                    <span className="truncate text-meta text-muted-foreground">
                      {t('workoutsPage.card.by', { name: workout.ownerName })}
                    </span>
                  )}
                  <NeedsAttentionPill workout={workout} className="mt-1" />
                </div>
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-copy text-ink`}>{workoutMeta(workout, t)}</TableCell>
              <TableCell className={CELL_CLASS}>
                <BodyPartChips workout={workout} />
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <WorkoutFormatChip workout={workout} />
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <TagChips workout={workout} />
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <LibraryLabel workout={workout} className="inline-flex items-center gap-1.5 text-copy text-ink" />
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-right`}>
                {workout.isOwn && (
                  <button
                    type="button"
                    aria-label={t('workoutsPage.delete.button', { name })}
                    title={t('workoutsPage.delete.button', { name })}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDelete(workout);
                    }}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
