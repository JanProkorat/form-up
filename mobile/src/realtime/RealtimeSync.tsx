import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { MY_REQUESTS_KEY } from '@/api/clientRequests';
import { COLLABORATIONS_QUERY_KEY } from '@/api/collaborations';
import { CONVERSATIONS_QUERY_KEY } from '@/api/conversations';
import { INVITES_QUERY_KEY } from '@/api/invites';
import { NOTIFICATIONS_QUERY_KEY } from '@/api/notifications';
import { PAYMENTS_QUERY_KEY } from '@/api/payments';
import { PLANS_QUERY_KEY } from '@/api/plans';
import { PROFILE_QUERY_KEY, PROFILE_SUMMARY_QUERY_KEY } from '@/api/profile';
import { PENDING_QUESTIONNAIRES_QUERY_KEY, SUBMITTED_QUESTIONNAIRES_QUERY_KEY } from '@/api/questionnaires';
import { TRAINING_KEY } from '@/api/queryKeys';
import { useRefetchOnRecovery } from '@/hooks/useRefetchOnRecovery';

import { useRealtimeEvent, useRealtimeReconnected } from './useRealtimeEvent';

/** There is no "notification created" event, so every event that can create one refreshes the lists. */
const REFRESH_EVENTS = [
  'invitationreceived',
  'invitationcancelled',
  'newmessage',
  'conversationunarchived',
  'clientrequestaccepted',
  'clientrequestrejected',
  'clientrequestcancelled',
  'clientrequestpackageproposed',
  'clientrequestproposalwithdrawn',
  'newnotification',
] as const;

/** A proposal appearing or being withdrawn changes the request the proposal screen reads. */
const REQUEST_EVENTS: readonly string[] = [
  'clientrequestaccepted',
  'clientrequestrejected',
  'clientrequestcancelled',
  'clientrequestpackageproposed',
  'clientrequestproposalwithdrawn',
];

/**
 * Events that link a coach without any action on the phone: the profile, the collaborations Today
 * lists its coaches from, the plans and the nutrition week plan all change. An invitation links only
 * once the client accepts it, which the accept mutation refreshes itself.
 */
const LINK_EVENTS: readonly string[] = ['clientrequestaccepted'];

/** A coach asking for a payment arrives as a new notification, and changes what is owed. */
const PAYMENT_EVENTS: readonly string[] = ['newnotification'];

/** Query key prefix of everything on the Nutrition tab. */
const NUTRITION_QUERY_KEY = ['nutrition'] as const;

/** Plan events and the queries of their area; published and completed also create a notification. */
const PLAN_EVENTS = [
  { event: 'nutritionplanpublished', areaKey: NUTRITION_QUERY_KEY, notifies: true },
  { event: 'nutritionplanupdated', areaKey: NUTRITION_QUERY_KEY, notifies: false },
  { event: 'nutritionplancompleted', areaKey: NUTRITION_QUERY_KEY, notifies: true },
  { event: 'trainingplanpublished', areaKey: TRAINING_KEY, notifies: true },
  { event: 'trainingplanupdated', areaKey: TRAINING_KEY, notifies: false },
  { event: 'trainingplancompleted', areaKey: TRAINING_KEY, notifies: true },
] as const;

function PlanRefresh({ event, areaKey, notifies }: { event: string; areaKey: readonly string[]; notifies: boolean }) {
  const queryClient = useQueryClient();
  useRealtimeEvent(event, () => {
    void queryClient.invalidateQueries({ queryKey: areaKey });
    void queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
    if (notifies) void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
  });
  return null;
}

/** A coach assigning a form (accepting a request sends one for the onboarding form) changes the questionnaire lists. */
function QuestionnaireRefresh() {
  const queryClient = useQueryClient();
  useRealtimeEvent('questionnaireassigned', () => {
    void queryClient.invalidateQueries({ queryKey: PENDING_QUESTIONNAIRES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: SUBMITTED_QUESTIONNAIRES_QUERY_KEY });
  });
  return null;
}

function EventRefresh({ event }: { event: string }) {
  const queryClient = useQueryClient();
  useRealtimeEvent(event, () => {
    void queryClient.invalidateQueries({ queryKey: INVITES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_QUERY_KEY });
    if (REQUEST_EVENTS.includes(event)) {
      void queryClient.invalidateQueries({ queryKey: MY_REQUESTS_KEY });
    }
    if (LINK_EVENTS.includes(event)) {
      void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: PROFILE_SUMMARY_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: COLLABORATIONS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
      // The Nutrition tab's week plan reads the nutrition prefix and was empty before the link.
      void queryClient.invalidateQueries({ queryKey: NUTRITION_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: TRAINING_KEY });
    }
    if (PAYMENT_EVENTS.includes(event)) {
      void queryClient.invalidateQueries({ queryKey: PAYMENTS_QUERY_KEY });
      // Each collaboration carries its first payment's status, which Today's Get ready row reads.
      void queryClient.invalidateQueries({ queryKey: COLLABORATIONS_QUERY_KEY });
    }
  });
  return null;
}

/** Keeps invites, notifications and conversations fresh from the hub; renders nothing. */
export function RealtimeSync() {
  const queryClient = useQueryClient();

  const refreshAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: INVITES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: MY_REQUESTS_KEY });
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PROFILE_SUMMARY_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PENDING_QUESTIONNAIRES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: SUBMITTED_QUESTIONNAIRES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PAYMENTS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: COLLABORATIONS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: NUTRITION_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: TRAINING_KEY });
    void queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY });
  }, [queryClient]);
  useRealtimeReconnected(refreshAll);
  useRefetchOnRecovery();

  return (
    <>
      {REFRESH_EVENTS.map((event) => (
        <EventRefresh key={event} event={event} />
      ))}
      <QuestionnaireRefresh />
      {PLAN_EVENTS.map(({ event, areaKey, notifies }) => (
        <PlanRefresh key={event} event={event} areaKey={areaKey} notifies={notifies} />
      ))}
    </>
  );
}
