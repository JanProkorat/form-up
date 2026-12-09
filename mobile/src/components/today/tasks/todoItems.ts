import { useEffect, useState } from 'react';
import type { Href } from 'expo-router';

import { isOverdue } from '@/api/payments';
import { hasOpenProposal } from '@/api/clientRequests';
import { usePhotoRequestLists } from '@/components/photoRequest/hooks';
import { asCoachRole, bannerRequests, requestDays, requestMode } from '@/components/photoRequest/model';
import type { PhotoRoute } from '@/components/photoRequest/model';
import { useCollaborations } from '@/hooks/useCollaborations';
import { useInvites } from '@/hooks/useInvites';
import { useMeasurementHistory } from '@/hooks/useMeasurementHistory';
import { useMyClientRequests } from '@/hooks/useMyClientRequests';
import { usePayments } from '@/hooks/usePayments';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { usePendingQuestionnaires } from '@/hooks/usePendingQuestionnaires';
import { usePhotos } from '@/hooks/usePhotos';

import { coveredCollaborations } from '../collaborationRoles';
import type { CoachRole } from '../collaborationRoles';
import { fillableForms, fillRoute, formKey, isCheckInForm } from '../pendingForms';
import type { FillRoute } from '../pendingForms';

/** Every kind of thing Today asks the client to do. */
export type TodoKind = 'checkIn' | 'form' | 'photos' | 'payment' | 'invite' | 'proposal' | 'weight';

type TodoBase = {
  /** Stable React key. */
  key: string;
  /** The coach who asks; undefined for the client's own tasks (weight). */
  coachName?: string;
  role?: CoachRole;
};

export type TodoItem =
  | (TodoBase & { kind: 'checkIn'; dueAt?: string; route: FillRoute })
  | (TodoBase & { kind: 'form'; questionCount?: number; answeredCount?: number; route: FillRoute })
  | (TodoBase & {
      kind: 'photos';
      mode: 'everyDay' | 'once';
      /** Day of an every-day request that is under way. */
      day?: number;
      total?: number;
      sentToday?: boolean;
      /** Length in days of a request not yet accepted. */
      days?: number;
      route: PhotoRoute;
    })
  | (TodoBase & {
      kind: 'payment';
      /** The payment is past its due date. */
      overdue: boolean;
      amount?: number;
      currency?: string;
      dueDate?: string;
      /** Whole days past the due date, 0 when not overdue. */
      daysLate: number;
    })
  | (TodoBase & { kind: 'invite'; inviteId: string; coachRole?: string; expiresAt?: string })
  | (TodoBase & { kind: 'proposal'; requestId: string })
  | (TodoBase & { kind: 'weight' });

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (time: number): number => {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

/** Monday 00:00 of the local week that contains `time`. */
const startOfWeek = (time: number): number => {
  const day = startOfDay(time);
  const weekday = (new Date(day).getDay() + 6) % 7;
  return day - weekday * DAY_MS;
};

const CLOCK_TICK_MS = 60 * 1000;

/** The current time in ms, refreshed every minute so deadlines move without a remount. */
function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * The client's open to-dos in board order: check-in, forms, photos, payments (overdue first), invites, package
 * proposals, weekly weight. Built from existing hooks only; `isLoading` is true until the first answers are in.
 */
export function useTodoItems(): { items: TodoItem[]; isLoading: boolean } {
  const pending = usePendingQuestionnaires();
  const lists = usePhotoRequestLists();
  const photos = usePhotos();
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const payments = usePayments(paymentsEnabled);
  const invites = useInvites();
  const requests = useMyClientRequests();
  const collaborations = useCollaborations();
  const history = useMeasurementHistory();

  const now = useClock();
  const items: TodoItem[] = [];

  const forms = fillableForms(pending.data?.questionnaires);
  for (const form of forms.filter(isCheckInForm)) {
    const route = fillRoute(form);
    if (!route) continue;
    items.push({
      kind: 'checkIn',
      key: `checkin-${formKey(form)}`,
      coachName: form.professionalName,
      role: asCoachRole(form.professionalRole),
      dueAt: form.checkInDueAtUtc,
      route,
    });
  }
  for (const form of forms.filter((entry) => !isCheckInForm(entry))) {
    const route = fillRoute(form);
    if (!route) continue;
    items.push({
      kind: 'form',
      key: `form-${formKey(form)}`,
      coachName: form.professionalName,
      role: asCoachRole(form.professionalRole),
      questionCount: form.questionCount,
      answeredCount: form.answeredCount,
      route,
    });
  }

  for (const entry of bannerRequests(pending.data?.diaryRequests, lists.data, photos.data, now)) {
    if (entry.kind === 'pending') {
      const id = entry.item.requestPublicId;
      if (!id) continue;
      items.push({
        kind: 'photos',
        key: `photos-${id}`,
        coachName: entry.item.professionalName,
        role: asCoachRole(entry.item.professionalRole),
        mode: requestMode(entry.item) === 'everyDay' ? 'everyDay' : 'once',
        days: requestDays(entry.item),
        route: { pathname: '/photo-request/[id]', params: { id } },
      });
    } else if (entry.kind === 'running') {
      items.push({
        kind: 'photos',
        key: `photos-${entry.request.id}`,
        coachName: entry.request.professionalName,
        role: asCoachRole(entry.request.professionalRole),
        mode: 'everyDay',
        day: entry.day,
        total: entry.total,
        sentToday: entry.sentToday,
        route: { pathname: '/photo-request/[id]', params: { id: entry.request.id } },
      });
    } else {
      items.push({
        kind: 'photos',
        key: `photos-${entry.request.id}`,
        coachName: entry.request.professionalName,
        role: asCoachRole(entry.request.professionalRole),
        mode: 'once',
        route: { pathname: '/photo-request/[id]', params: { id: entry.request.id } },
      });
    }
  }

  const due = (payments.data ?? [])
    .flatMap((coach) => (coach.requested ?? []).map((payment) => ({ coach, payment })))
    .map(({ coach, payment }) => {
      const overdue = isOverdue(payment);
      const dueAt = payment.dueDate ? Date.parse(payment.dueDate) : Number.NaN;
      const daysLate =
        overdue && !Number.isNaN(dueAt) ? Math.max(Math.round((startOfDay(now) - startOfDay(dueAt)) / DAY_MS), 0) : 0;
      return { coach, payment, overdue, daysLate };
    })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue));
  if (paymentsEnabled) {
    for (const { coach, payment, overdue, daysLate } of due) {
      items.push({
        kind: 'payment',
        key: `payment-${payment.paymentId ?? coach.coachId ?? items.length}`,
        coachName: coach.coachName,
        overdue,
        amount: payment.amount,
        currency: payment.currency,
        dueDate: payment.dueDate,
        daysLate,
      });
    }
  }

  for (const invite of invites.data ?? []) {
    if (!invite.id) continue;
    items.push({
      kind: 'invite',
      key: `invite-${invite.id}`,
      inviteId: invite.id,
      coachName: invite.coachName,
      coachRole: invite.coachRole,
      expiresAt: invite.expiresAt,
    });
  }
  for (const request of requests.data ?? []) {
    if (!request.publicId || !hasOpenProposal(request)) continue;
    items.push({
      kind: 'proposal',
      key: `proposal-${request.publicId}`,
      requestId: request.publicId,
      coachName: request.professionalName,
    });
  }

  // Weekly weight: only for a client with a coach, and only once the history has answered.
  const hasCoach = coveredCollaborations(collaborations.data ?? []).length > 0;
  if (hasCoach && history.data !== undefined) {
    const weekStart = startOfWeek(now);
    const logged = history.data.some(
      (entry) => entry.weightKg !== undefined && Number.isFinite(entry.weightKg) && entry.at >= weekStart,
    );
    if (!logged) items.push({ kind: 'weight', key: 'weight' });
  }

  const isLoading = pending.isPending || invites.isPending || requests.isPending;
  return { items, isLoading };
}

/** Where a to-do leads; null for the weight, which opens a sheet on Today. */
export function todoHref(item: TodoItem): Href | null {
  switch (item.kind) {
    case 'checkIn':
    case 'form':
    case 'photos':
      return item.route;
    case 'payment':
      return '/payments';
    case 'invite':
      return { pathname: '/invite/[id]', params: { id: item.inviteId } };
    case 'proposal':
      return { pathname: '/request/[id]', params: { id: item.requestId } };
    case 'weight':
      return null;
  }
}
