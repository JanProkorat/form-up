import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { InviteActions } from '@/components/invites/InviteActions';
import { InvitePackageCard } from '@/components/invites/InvitePackageCard';
import { expiryLabel, firstName, parseCoachRoles } from '@/components/invites/format';
import { OfferScreen } from '@/components/messages/OfferScreen';
import { useInviteActions } from '@/hooks/useInviteActions';
import { useInviteCoach } from '@/hooks/useInviteCoach';
import { useInvites } from '@/hooks/useInvites';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { useTheme } from '@/theme';

export default function InviteDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { data: invites, isPending } = useInvites();
  const invite = invites?.find((candidate) => candidate.id === id);
  const coach = useInviteCoach(invite?.coachPublicId);
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const left = useRef(false);
  // Both the action callback and the "gone" effect can fire; leave exactly once.
  const leave = () => {
    if (left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const { accept, decline, pendingId } = useInviteActions({ onSettled: leave });

  // An invite that is no longer pending (answered, cancelled, expired) has nothing to show.
  const gone = !isPending && invites !== undefined && !invite;
  useEffect(() => {
    if (gone) leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);

  if (!invite) {
    return <View style={{ flex: 1, backgroundColor: theme.colors.bg }} />;
  }

  const name = invite.coachName ?? '';
  const first = firstName(name);
  const profile = coach.data;
  const expiry = expiryLabel(t, invite.expiresAt);
  const avatarUrl = profile?.avatarBlobUrl?.startsWith('http') ? profile.avatarBlobUrl : undefined;

  return (
    <OfferScreen
      icon="envelope"
      eyebrow={[t('invites.detail.eyebrow'), expiry].filter(Boolean).join(' · ')}
      name={name}
      roles={parseCoachRoles(invite.coachRole)}
      avatarUrl={avatarUrl}
      backLabel={t('invites.detail.back')}
      onBack={leave}
      onOpenProfile={
        invite.coachPublicId
          ? () =>
              router.push({
                pathname: '/coach/[publicId]',
                params: { publicId: invite.coachPublicId ?? '', from: 'invite' },
              })
          : undefined
      }
      profileLabel={t('invites.detail.viewProfile', { name: first })}
      message={invite.message || undefined}
      footnote={t(invite.package ? 'invites.detail.shareNoteWithPackage' : 'invites.detail.shareNote', { name: first })}
      actions={
        <InviteActions
          busy={pendingId !== null}
          onAccept={() => accept(invite.id ?? id)}
          onDecline={() => decline(invite.id ?? id)}
        />
      }
    >
      {invite.package ? (
        <InvitePackageCard pack={invite.package} coachFirstName={first} showPrices={paymentsEnabled} />
      ) : null}
    </OfferScreen>
  );
}
