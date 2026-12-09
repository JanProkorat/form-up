import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarRange, MoreHorizontal, Users } from 'lucide-react';
import { LibraryVisibility, type TrainingPlanTemplateSummaryDto } from '@/api/generated';
import GoalDot from '@/components/plan-templates/GoalDot';
import { LibraryBadge } from '@/components/training/workouts/WorkoutParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const EMPTY_VALUE = '—';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Edits older than this show a calendar date instead of a relative phrase. */
const RELATIVE_DAYS_LIMIT = 7;

// The table keeps this much width and the panel around it scrolls sideways below it.
const HEAD_CLASS = 'px-2 py-3.5 text-meta font-semibold xl:px-4';
const CELL_CLASS = 'px-2 py-2.75 align-middle xl:px-4';

function editedLabel(iso: string | undefined, language: string): string {
  if (!iso) {
    return EMPTY_VALUE;
  }
  const edited = new Date(iso);
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysAgo = Math.round((startOfDay(new Date()) - startOfDay(edited)) / DAY_MS);
  if (daysAgo >= 0 && daysAgo < RELATIVE_DAYS_LIMIT) {
    const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-daysAgo, 'day');
    return relative.charAt(0).toLocaleUpperCase(language) + relative.slice(1);
  }
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(edited);
}

interface Props {
  templates: TrainingPlanTemplateSummaryDto[];
  onCopy: (template: TrainingPlanTemplateSummaryDto) => void;
  onDelete: (template: TrainingPlanTemplateSummaryDto) => void;
}

/** The training templates table. Presentational: loading, empty and error states are the page's. */
export default function TrainingTemplatesTable({ templates, onCopy, onDelete }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  return (
    <Table className="min-w-240 table-fixed [&_td]:whitespace-normal">
      <TableHeader className="sticky top-0 z-10 bg-card">
        <TableRow className="border-line hover:bg-transparent">
          <TableHead className={`w-[28%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.template')}</TableHead>
          <TableHead className={`w-[15%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.goal')}</TableHead>
          <TableHead className={`w-[10%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.length')}</TableHead>
          <TableHead className={`w-[10%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.daysPerWeek')}</TableHead>
          <TableHead className={`w-[11%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.avgSession')}</TableHead>
          <TableHead className={`w-[9%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.usedBy')}</TableHead>
          <TableHead className={`w-[12%] ${HEAD_CLASS}`}>{t('trainingTemplates.table.edited')}</TableHead>
          <TableHead className={`w-12 ${HEAD_CLASS}`}>
            <span className="sr-only">{t('trainingTemplates.table.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {templates.map((template) => {
          const templateId = template.templateId ?? '';
          const name = template.name ?? '';
          const isOwned = template.isOwnedByCurrentUser === true;
          const href = `/training-templates/${templateId}`;
          return (
            <TableRow key={templateId} className="cursor-pointer border-line" onClick={() => navigate(href)}>
              <TableCell className={CELL_CLASS}>
                <div className="flex items-center gap-3">
                  <span
                    className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-training-soft text-training-ink"
                    aria-hidden="true"
                  >
                    <CalendarRange className="size-4.5" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {/* The row click is the mouse shortcut; this link is the keyboard and screen-reader way in. */}
                      <Link
                        to={href}
                        title={name}
                        onClick={(event) => event.stopPropagation()}
                        className="line-clamp-2 text-copy font-semibold break-words text-ink outline-none focus-visible:underline"
                      >
                        {name}
                      </Link>
                      <LibraryBadge
                        isPublic={template.visibility === LibraryVisibility.Public}
                        iconOnly
                        className="inline-flex shrink-0 text-muted-foreground"
                      />
                    </span>
                    {template.description && (
                      <span className="line-clamp-1 text-meta text-muted-foreground">{template.description}</span>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className={CELL_CLASS}>
                {template.goal ? (
                  <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-meta font-semibold">
                    <GoalDot goal={template.goal} />
                    {t(`trainingTemplates.goals.goal_${template.goal}`)}
                  </Badge>
                ) : isOwned ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-full border-dashed px-2.5 text-meta font-semibold text-muted-foreground"
                    onClick={(event) => {
                      event.stopPropagation();
                      navigate(href);
                    }}
                  >
                    {t('trainingTemplates.table.setGoal')}
                  </Button>
                ) : (
                  <span className="text-body text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-body whitespace-nowrap text-ink`}>
                {t('trainingTemplates.table.weeks', { count: template.weekCount ?? 0 })}
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-body whitespace-nowrap text-ink`}>
                {template.daysPerWeek ? t('trainingTemplates.table.days', { count: template.daysPerWeek }) : EMPTY_VALUE}
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-body whitespace-nowrap text-ink`}>
                {template.avgSessionMinutes ? t('trainingTemplates.table.minutes', { count: template.avgSessionMinutes }) : EMPTY_VALUE}
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-body text-ink`}>
                {template.usedByClientCount ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {template.usedByClientCount}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </TableCell>
              <TableCell className={`${CELL_CLASS} text-body text-muted-foreground`}>
                {editedLabel(template.dateUpdated ?? template.dateCreated, i18n.language)}
              </TableCell>
              {/* The menu content is portalled but still bubbles through React, so the cell swallows its clicks. */}
              <TableCell className={`${CELL_CLASS} text-right`} onClick={(event) => event.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('trainingTemplates.rowMenu.label', { name })}
                    >
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link to={href}>{t('trainingTemplates.rowMenu.open')}</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onCopy(template)}>{t('trainingTemplates.rowMenu.copy')}</DropdownMenuItem>
                    {isOwned && (
                      <DropdownMenuItem variant="destructive" onSelect={() => onDelete(template)}>
                        {t('trainingTemplates.rowMenu.delete')}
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
