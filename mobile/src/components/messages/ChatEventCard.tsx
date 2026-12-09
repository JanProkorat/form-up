import { Alert } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { getErrorStatus, isNetworkError } from '@/api/errors';
import { CONVERSATIONS_QUERY_KEY, CONVERSATION_MESSAGES_QUERY_KEY } from '@/api/conversations';
import type { ChatMessage, Conversation } from '@/api/conversations';
import { ChatEventType, CooperationCardStatus, LinkCapabilityScope } from '@/api/generated';
import { hasOpenProposal } from '@/api/clientRequests';
import { firstName } from '@/components/invites/format';
import { useInvites } from '@/hooks/useInvites';
import { useCancelClientRequest, useMyClientRequests } from '@/hooks/useMyClientRequests';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';

import { EventCard } from './EventCard';
import type { EventCardDomain } from './EventCard';
import { proposalSummary, sortedRoles } from './format';

type ChatEventCardProps = {
  conversation: Conversation;
  /** The Invited, Requested or ProposalSent row. */
  message: ChatMessage;
  own: boolean;
};

function domainOf(conversation: Conversation, sourceId: string): EventCardDomain {
  const cooperation = conversation.cooperation;
  if (cooperation?.sourceId === sourceId && cooperation.requestedScope) {
    if (cooperation.requestedScope === LinkCapabilityScope.Both) return 'both';
    return cooperation.requestedScope === LinkCapabilityScope.TrainingOnly ? 'training' : 'nutrition';
  }
  const roles = sortedRoles(conversation.participant?.roles);
  if (roles.length > 1) return 'both';
  return roles[0] === 'Trainer' ? 'training' : 'nutrition';
}

/** Binds an Invited, Requested or ProposalSent row to its live status, package and actions. */
export function ChatEventCard({ conversation, message, own }: ChatEventCardProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const invites = useInvites();
  const requests = useMyClientRequests(message.eventType === ChatEventType.ProposalSent);
  const withdraw = useCancelClientRequest();
  const { enabled: paymentsEnabled } = usePaymentsEnabled();

  const sourceId = message.eventSourceId;
  const status = message.eventStatus;
  if (!sourceId || !status) return null;

  const kind =
    message.eventType === ChatEventType.ProposalSent
      ? 'proposal'
      : message.eventType === ChatEventType.Requested
        ? 'request'
        : 'invite';
  const pending = status === CooperationCardStatus.Pending;
  const cooperation = conversation.cooperation;
  const scope = cooperation?.sourceId === sourceId ? cooperation.requestedScope : undefined;
  const scopeText = scope ? t(`chat.card.scope.${scope}`) : undefined;
  const coach = firstName(conversation.participant?.name);

  const openInvite = invites.data?.find((invite) => invite.id === sourceId);
  const canView = kind === 'invite' && pending && !own && openInvite !== undefined;

  // Only an open proposal still exposes its package; a settled one shows its outcome alone.
  const openRequest = requests.data?.find((request) => request.publicId === sourceId);
  const openProposal = kind === 'proposal' && hasOpenProposal(openRequest) ? openRequest : undefined;
  const canViewProposal = pending && openProposal !== undefined;
  const canWithdraw = kind === 'request' && pending && own;

  const packageName = openInvite?.package?.name ?? openProposal?.proposal?.package?.name;
  const detail = (() => {
    if (kind === 'request') {
      return pending ? t('chat.card.request.details.Pending', { name: coach }) : t('chat.card.requestTo', { name: coach });
    }
    if (kind === 'proposal' && pending && openProposal) {
      const summary = proposalSummary(t, i18n.language, openProposal, paymentsEnabled);
      if (summary) return summary;
    }
    const subject = packageName ?? scopeText;
    return subject ? [coach, subject].join(' · ') : t(`chat.card.${kind}.details.${status}`, { name: coach });
  })();

  const onWithdraw = () => {
    withdraw.mutate(sourceId, {
      onError: (error) => {
        const gone = getErrorStatus(error) === 404 || getErrorStatus(error) === 409;
        const key = gone ? 'gone' : isNetworkError(error) ? 'network' : 'generic';
        Alert.alert(t(`chat.card.withdrawErrors.${key}.title`), t(`chat.card.withdrawErrors.${key}.body`));
      },
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: CONVERSATION_MESSAGES_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_QUERY_KEY });
      },
    });
  };

  const onView = canView
    ? () => router.push({ pathname: '/invite/[id]', params: { id: sourceId } })
    : canViewProposal
      ? () => router.push({ pathname: '/request/[id]', params: { id: sourceId } })
      : undefined;

  return (
    <EventCard
      kind={kind}
      status={status}
      name={coach}
      domain={domainOf(conversation, sourceId)}
      detail={detail}
      onView={onView}
      onWithdraw={canWithdraw ? onWithdraw : undefined}
      withdrawing={withdraw.isPending}
    />
  );
}
