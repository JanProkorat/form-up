import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import type { OnboardingDataDto, TrainingPlanTemplateDetailDto } from '@/api/generated';
import { getTrainingTemplate, listTrainingTemplates } from '@/api/training-plan-templates';
import ReplaceWithTemplateDialog from '@/components/client-plan-editor/ReplaceWithTemplateDialog';
import GoalDot from '@/components/plan-templates/GoalDot';
import { applyTrainingTemplate, needsTemplateConfirmation } from '@/components/training/plan-editor/applyTrainingTemplate';
import type { ClientPlanDoc } from '@/components/training/plan-editor/clientPlanDoc';
import {
  matchTrainingTemplates,
  trainingCriteria,
  type MatchedTemplate,
} from '@/components/training/plan-editor/trainingTemplateMatching';
import { changesPublishedWeek } from '@/components/training/plan-editor/weekGuard';
import { MAX_SESSIONS_PER_WEEK, weekSessionCount, type LockSkips } from '@/components/training/templates/editor/templateEditorModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorStatus, showApiError, showError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/toast';

/** The tab shows one page; searching runs on the server. */
const PAGE_SIZE = 50;

interface Props {
  doc: ClientPlanDoc;
  edit: (update: (doc: ClientPlanDoc) => ClientPlanDoc) => boolean;
  /** Week numbers the client already sees. */
  published: ReadonlySet<number>;
  /** Past days and locked sessions the template leaves in place. */
  skips?: LockSkips;
  onboarding?: OnboardingDataDto;
  clientFirstName: string;
}

interface CardProps {
  item: MatchedTemplate;
  best: boolean;
  wantedDays: number | undefined;
  hasGoal: boolean;
  busy: boolean;
  onUse: (item: MatchedTemplate) => void;
}

function TemplateCard({ item, best, wantedDays, hasGoal, busy, onUse }: CardProps) {
  const { t } = useTranslation();
  const { template } = item;
  const name = template.name ?? '';
  const meta = [
    t('clientPlanEditor.templates.weeksShort', { count: template.weekCount ?? 0 }),
    t('clientTrainingEditor.templates.days', { count: template.daysPerWeek ?? 0 }),
    template.avgSessionMinutes != null
      ? t('trainingTemplates.editor.program.duration.minutes', { minutes: template.avgSessionMinutes })
      : null,
  ].filter((part): part is string => part !== null);
  const chips = [
    hasGoal ? t(item.goalMatch ? 'clientPlanEditor.templates.match.goal' : 'clientPlanEditor.templates.match.goalDiffers') : null,
    wantedDays === undefined
      ? null
      : item.daysMatch
        ? t('clientTrainingEditor.templates.daysMatch')
        : t('clientTrainingEditor.templates.daysOf', { days: template.daysPerWeek ?? 0, wanted: wantedDays }),
  ].filter((part): part is string => part !== null);

  return (
    <li
      data-testid="template-card"
      className={cn('flex flex-col gap-1.5 rounded-xl bg-card shadow-panel', best ? 'border-2 border-training p-2.75' : 'border border-line p-3')}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-copy font-semibold text-ink">{name}</span>
        {best && (
          <span className="shrink-0 rounded-full bg-training-soft px-2 py-0.5 text-label font-semibold tracking-label text-training-ink uppercase">
            {t('clientPlanEditor.templates.bestMatch')}
          </span>
        )}
      </div>
      <span className="flex min-w-0 items-center gap-1.5 text-meta text-muted-foreground">
        {template.goal && <GoalDot goal={template.goal} />}
        {template.goal && <span className="shrink-0 font-semibold text-ink">{t(`trainingTemplates.goals.goal_${template.goal}`)}</span>}
        <span className="truncate">{meta.join(' · ')}</span>
      </span>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 flex-1 text-meta text-muted-foreground">{chips.join(' · ')}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={busy}
          aria-label={t('clientPlanEditor.templates.useNamed', { name })}
          onClick={() => onUse(item)}
        >
          {t('clientPlanEditor.templates.use')}
        </Button>
      </div>
    </li>
  );
}

/** The client editor's "Templates" library tab: the coach's templates matched to the client, each with Use. */
export default function TrainingTemplatesTab({ doc, edit, published, skips, onboarding, clientFirstName }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState<TrainingPlanTemplateDetailDto | null>(null);
  const criteria = useMemo(() => trainingCriteria(onboarding), [onboarding]);
  const params = { search: search.trim() || undefined, page: 1, pageSize: PAGE_SIZE };
  const list = useQuery({ queryKey: ['training-templates', 'list', params], queryFn: () => listTrainingTemplates(params) });
  const lists = useMemo(() => matchTrainingTemplates(list.data?.items ?? [], criteria), [list.data, criteria]);
  const load = useMutation({
    mutationFn: (templateId: string) =>
      queryClient.fetchQuery({
        queryKey: ['training-templates', 'detail', templateId],
        queryFn: () => getTrainingTemplate(templateId),
        staleTime: 0,
      }),
  });
  // The plan can change while the template loads: apply to what is there then.
  const latest = useRef({ doc, published, skips });
  useEffect(() => {
    latest.current = { doc, published, skips };
  });

  function apply(template: TrainingPlanTemplateDetailDto, keepLength: boolean) {
    setPending(null);
    const content = { weeks: template.weeks ?? [], trainingDays: template.trainingDays ?? [] };
    const current = latest.current;
    const next = applyTrainingTemplate(current.doc, content, current.published, keepLength, current.skips);
    if (next.weeks.some((week) => weekSessionCount(week) > MAX_SESSIONS_PER_WEEK)) {
      showError('trainingTemplates.editor.refused.weekSessions');
      return;
    }
    // `edit` is not guarded by the shell, so the published weeks are checked here.
    if (changesPublishedWeek(current.doc, next, current.published)) {
      useToastStore.getState().addToast(t('clientTrainingEditor.publishedWeek'), 'error');
      return;
    }
    // One edit, so a single Undo takes it all back.
    edit(() => next);
  }

  function use(item: MatchedTemplate) {
    const templateId = item.template.templateId;
    if (!templateId) {
      return;
    }
    load.mutate(templateId, {
      onSuccess: (detail) => {
        if (!(detail.weeks ?? []).some((week) => weekSessionCount(week) > 0)) {
          showError('clientTrainingEditor.templates.emptyTemplate');
          return;
        }
        if (needsTemplateConfirmation(latest.current.doc, latest.current.published)) {
          setPending(detail);
        } else {
          apply(detail, false);
        }
      },
      onError: (error) => {
        const status = getErrorStatus(error);
        if (status === 404 || status === 403) {
          showError('clientPlanEditor.templates.gone');
          void queryClient.invalidateQueries({ queryKey: ['training-templates', 'list'] });
        } else {
          showApiError(error, 'clientPlanEditor.templates.loadError');
        }
      },
    });
  }

  function renderCard(item: MatchedTemplate, best: boolean) {
    return (
      <TemplateCard
        key={item.template.templateId}
        item={item}
        best={best}
        wantedDays={criteria.daysPerWeek}
        hasGoal={criteria.goal !== undefined}
        busy={load.isPending}
        onUse={use}
      />
    );
  }

  const criteriaParts = [
    criteria.goal ? t('clientPlanEditor.templates.criteria.goal', { goal: t(`trainingTemplates.goals.goal_${criteria.goal}`) }) : null,
    criteria.daysPerWeek ? t('clientTrainingEditor.templates.criteriaDays', { count: criteria.daysPerWeek }) : null,
  ].filter((part): part is string => part !== null);
  const isEmpty = lists.matched.length === 0 && lists.others.length === 0;

  return (
    <div data-testid="templates-tab" className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('clientPlanEditor.templates.searchPlaceholder')}
          aria-label={t('clientPlanEditor.templates.searchPlaceholder')}
          className="h-9 pl-9"
        />
      </div>
      <p className="text-meta text-muted-foreground">
        {criteriaParts.length > 0
          ? t('clientPlanEditor.templates.introMatched', { name: clientFirstName, criteria: criteriaParts.join(', ') })
          : t('clientPlanEditor.templates.introAll')}
      </p>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {list.isPending && <Skeleton className="h-20 w-full shrink-0 rounded-xl" />}
        {list.isError && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-body text-muted-foreground">{t('clientPlanEditor.templates.listError')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void list.refetch()}>
              {t('planEditor.library.retry')}
            </Button>
          </div>
        )}
        {list.isSuccess && isEmpty && (
          <p className="text-body text-muted-foreground">
            {t(search.trim() === '' ? 'clientPlanEditor.templates.empty' : 'clientPlanEditor.templates.searchEmpty')}
          </p>
        )}
        {lists.matched.length > 0 && <ul className="flex flex-col gap-2">{lists.matched.map((item, index) => renderCard(item, index === 0))}</ul>}
        {lists.others.length > 0 && (
          <section className="flex flex-col gap-2">
            {criteria.goal !== undefined && (
              <h3 className="text-label font-bold tracking-label text-muted-foreground uppercase">
                {t('clientPlanEditor.templates.otherGoals')}
              </h3>
            )}
            <ul className="flex flex-col gap-2">{lists.others.map((item) => renderCard(item, false))}</ul>
          </section>
        )}
      </div>

      <ReplaceWithTemplateDialog
        variant="training"
        pending={pending ? { name: pending.name ?? '', weekCount: pending.weeks?.length ?? 0 } : null}
        doc={doc}
        publishedWeeks={[...published]}
        clientFirstName={clientFirstName}
        onConfirm={(keepLength) => pending && apply(pending, keepLength)}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
