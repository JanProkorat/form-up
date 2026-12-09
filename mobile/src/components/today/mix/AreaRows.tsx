import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { Collaboration } from '@/api/collaborations';
import type { ClientOwnPlanItem } from '@/api/generated';
import { firstName } from '@/components/invites/format';
import { boughtCount, tickableItems } from '@/components/nutrition/shopping/model';
import { isoDay } from '@/components/nutrition/plan/model';
import { useShoppingList } from '@/hooks/useShoppingList';
import { useTheme } from '@/theme';

import type { CoachRole } from '../collaborationRoles';

import { AreaRow, RowDisc } from './AreaRow';
import { ChatButton } from './ChatButton';
import { MixAvatar } from './MixAvatar';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight of a `yyyy-MM-dd` day. */
const parseIsoDay = (day: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

type StartsRowProps = { role: CoachRole; plan: ClientOwnPlanItem };

/** The other area's plan begins later: "Starts Monday" and the days to go (board `TodayMixed`). */
export function StartsRow({ role, plan }: StartsRowProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const start = parseIsoDay(isoDay(plan.startDate));
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const days = start ? Math.max(Math.round((start.getTime() - midnight.getTime()) / DAY_MS), 0) : undefined;
  const weekday = start ? start.toLocaleDateString(i18n.language, { weekday: 'long' }) : '';

  const open = () =>
    role === 'Trainer' && plan.planId
      ? router.push({ pathname: '/training/plan/[planId]', params: { planId: plan.planId } })
      : router.push('/nutrition');

  return (
    <AreaRow
      badge={<MixAvatar role={role} size={theme.sizes.areaDisc} />}
      title={t('todayMix.starts.title', { weekday })}
      figure={days === undefined ? undefined : { value: String(days), unit: t('todayMix.starts.days', { count: days }) }}
      onPress={open}
    />
  );
}

type BuildingRowProps = { role: CoachRole; collaboration: Collaboration };

/** The coach is still making the other area's plan: avatar, "Building nutrition" and the chat button (board `TodayRunningPreparing`). */
export function BuildingRow({ role, collaboration }: BuildingRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullName = collaboration.professionalName?.trim() ?? '';
  const first = firstName(fullName) || t('today.progress.coachFallback');

  return (
    <AreaRow
      badge={<MixAvatar name={fullName} role={role} size={theme.sizes.areaDisc} />}
      title={t(role === 'Trainer' ? 'todayMix.running.building.training' : 'todayMix.running.building.nutrition')}
      trailing={<ChatButton collaboration={collaboration} name={first} />}
    />
  );
}

type ShoppingRowProps = { weekNumber: number };

/** What is still to buy this week; hidden while the list is empty or not loaded. */
export function ShoppingRow({ weekNumber }: ShoppingRowProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const list = useShoppingList(weekNumber);
  const items = tickableItems(list.data);
  const left = items.length - boughtCount(items);
  if (left <= 0) return null;

  return (
    <AreaRow
      badge={<RowDisc tone="neutral" symbol="cart" />}
      title={t('todayMix.running.shopping')}
      figure={{ value: String(left), unit: t('todayMix.running.items', { count: left }) }}
      onPress={() => router.push('/nutrition/shopping-list')}
    />
  );
}

type TomorrowRowProps = { name: string };

/** All done today: the next session in the plan (board `TodayDone`). */
export function TomorrowRow({ name }: TomorrowRowProps) {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <AreaRow
      badge={<RowDisc tone="training" symbol="calendar" />}
      eyebrow={t('todayMix.running.tomorrow')}
      title={name}
      compactTitle
      onPress={() => router.push('/training')}
    />
  );
}
