import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isoWeekday } from '@/components/training/model';
import { WeekStrip } from '@/components/training/WeekStrip';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

import type { CoachRole } from '../collaborationRoles';
import { TodoRows } from '../tasks/TodoRows';
import type { AreaBlock } from '../todayBlocks';

import { AddRoleRow } from './AddRoleRow';
import { BuildingRow, ShoppingRow, StartsRow, TomorrowRow } from './AreaRows';
import { DoneCard } from './DoneCard';
import { NutritionCard } from './NutritionCard';
import { NutritionSource, TrainingSource } from './RunningSources';
import type { NutritionData, TrainingData } from './RunningSources';
import { noticeLabel, planNotice, runningStrip, tomorrowSession } from './runningModel';
import { SessionCarousel } from './SessionCarousel';

type RunningViewProps = {
  blocks: readonly AreaBlock[];
  /** Roles no coach covers yet. */
  missing: readonly CoachRole[];
  /** Device day, `yyyy-MM-dd`. */
  today: string;
  onAddCoach: (role: CoachRole) => void;
};

/** Today while a plan is under way: the week strip, today's sessions and meals, and what the other area is doing. */
export function RunningView({ blocks, missing, today, onAddCoach }: RunningViewProps) {
  const trainingBlock = blocks.find((block) => block.role === 'Trainer');
  const nutritionBlock = blocks.find((block) => block.role === 'Nutritionist');

  return (
    <TrainingSource active={trainingBlock?.state.kind === 'running'}>
      {(training) => (
        <NutritionSource active={nutritionBlock?.state.kind === 'running'} deviceToday={today}>
          {(nutrition) => (
            <RunningLayout
              training={training}
              nutrition={nutrition}
              trainingBlock={trainingBlock}
              nutritionBlock={nutritionBlock}
              missing={missing}
              today={today}
              onAddCoach={onAddCoach}
            />
          )}
        </NutritionSource>
      )}
    </TrainingSource>
  );
}

type RunningLayoutProps = Omit<RunningViewProps, 'blocks'> & {
  training: TrainingData;
  nutrition: NutritionData;
  trainingBlock: AreaBlock | undefined;
  nutritionBlock: AreaBlock | undefined;
};

function RunningLayout({ training, nutrition, trainingBlock, nutritionBlock, missing, today, onAddCoach }: RunningLayoutProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  // From `today`, with a time so it parses as local midnight and not as UTC.
  const weekday = isoWeekday(new Date(`${today}T00:00:00`));

  const trainingReady = training.status === 'ready';
  const nutritionReady = nutrition.status === 'ready';
  const pending = training.status === 'pending' || nutrition.status === 'pending';

  const trainingWork = trainingReady && training.sessions.length > 0;
  const nutritionWork = nutritionReady && nutrition.meals.length > 0;
  const allDone =
    !pending &&
    (trainingWork || nutritionWork) &&
    (!trainingReady || training.sessions.every((session) => session.done)) &&
    (!nutritionReady || nutrition.meals.every(({ state }) => state === 'done'));

  // Without the full plan the training week is unknown; the strip then has nothing to show.
  const showStrip = !pending && (nutritionReady || (trainingReady && training.plan !== undefined));
  const strip = showStrip
    ? runningStrip({
        weekday,
        training: trainingReady ? training.plan : undefined,
        trainingRuns: trainingReady,
        nutrition: nutritionReady
          ? {
              week: nutrition.week,
              weekStart: nutrition.weekStart,
              today: nutrition.today,
              todayLog: nutrition.todayLog,
              weekLog: nutrition.weekLog,
            }
          : undefined,
      })
    : null;

  const tomorrow = trainingReady ? tomorrowSession(training.plan, weekday) : undefined;
  const nutritionNotice = nutritionBlock ? planNotice(nutritionBlock, today) : undefined;
  const others = [trainingBlock, nutritionBlock].filter((block): block is AreaBlock => block !== undefined);

  return (
    <View style={styles.stack}>
      {strip ? <WeekStrip cells={strip} label={t('training.week.stripLabel')} /> : null}

      {allDone ? (
        <>
          <DoneCard />
          {tomorrow ? <TomorrowRow name={tomorrow} /> : null}
        </>
      ) : (
        <>
          {trainingReady ? (
            <SessionCarousel
              sessions={training.sessions}
              planId={training.planId}
              notice={planNotice(trainingBlock, today)}
            />
          ) : null}
          {nutritionReady ? (
            <NutritionCard
              variant={trainingReady ? 'compact' : 'hero'}
              meals={nutrition.meals}
              kcalLeft={nutrition.kcalLeft}
              notice={nutritionNotice ? noticeLabel(t, i18n.language, nutritionNotice) : undefined}
              onPress={() => router.push('/nutrition')}
            />
          ) : null}
        </>
      )}

      {nutritionReady && trainingBlock?.state.kind === 'noCoach' && nutrition.weekNumber !== undefined ? (
        <ShoppingRow weekNumber={nutrition.weekNumber} />
      ) : null}

      {others.map((block) => {
        const { state } = block;
        if (state.kind === 'startsLater') return <StartsRow key={block.role} role={block.role} plan={state.plan} />;
        if (state.kind === 'building') {
          return <BuildingRow key={block.role} role={block.role} collaboration={state.collaboration} />;
        }
        return null;
      })}

      <TodoRows />

      {missing.map((role) => (
        <AddRoleRow key={role} role={role} onPress={() => onAddCoach(role)} />
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: {
      gap: theme.spacing.md,
    },
  });
