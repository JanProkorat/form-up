import { useRef } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { hasOpenProposal } from '@/api/clientRequests';
import { MixHeader } from '@/components/MixHeader';
import { Text } from '@/components/Text';
import { InviteActions } from '@/components/invites/InviteActions';
import { relativeTime } from '@/components/invites/format';
import { OfferScreen } from '@/components/messages/OfferScreen';
import { ProposalPackageCard } from '@/components/requests/ProposalPackageCard';
import { useCoachProfile } from '@/hooks/useCoachProfile';
import { useMyClientRequests } from '@/hooks/useMyClientRequests';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { useRequestProposal } from '@/hooks/useRequestProposal';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** A coach's package proposal on the client's request: the package, the coach's note, Accept package and Decline. */
export default function RequestProposalScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const requests = useMyClientRequests();
  const request = requests.data?.find((candidate) => candidate.publicId?.toLowerCase() === id.toLowerCase());
  const coach = useCoachProfile(request?.professionalPublicId ?? '');
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const left = useRef(false);
  // Both the action callback and the back button can fire; leave exactly once.
  const leave = () => {
    if (left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const { accept, decline, busy } = useRequestProposal({ onSettled: leave });

  const proposal = request?.proposal;
  const open = hasOpenProposal(request) && proposal !== undefined;

  if (requests.isPending) {
    return (
      <View style={[styles.root, styles.centered]}>
        <ActivityIndicator color={theme.colors.mu} />
      </View>
    );
  }

  // Withdrawn, answered or unknown: there is nothing to answer, and a withdrawal can arrive while the screen is open.
  if (!open || !proposal || !request) {
    return (
      <View style={styles.root}>
        <View style={styles.stateBar}>
          <MixHeader title={t('requestProposal.title')} backLabel={t('requestProposal.back')} onBack={leave} />
        </View>
        <View style={styles.state}>
          <Text variant="mixRowTitle" accessibilityRole="header" style={styles.centeredText}>
            {t('requestProposal.closed.title')}
          </Text>
          <Text variant="mixBody" color="mu" style={styles.centeredText}>
            {t('requestProposal.closed.body')}
          </Text>
        </View>
      </View>
    );
  }

  const name = request.professionalName ?? '';
  // The full display name, so two coaches who share a first name stay apart.
  const display = name.trim() || t('today.progress.coachFallback');
  const confirmDecline = () =>
    Alert.alert(t('requestProposal.declineConfirm.title'), t('requestProposal.declineConfirm.body', { name: display }), [
      { text: t('requestProposal.declineConfirm.keep'), style: 'cancel' },
      {
        text: t('requestProposal.declineConfirm.confirm'),
        style: 'destructive',
        onPress: () => decline(request.publicId ?? id),
      },
    ]);
  const profile = coach.data;
  const avatarUrl = profile?.avatarBlobUrl?.startsWith('http') ? profile.avatarBlobUrl : undefined;
  const pack = proposal.package;
  const profilePackage = profile?.packages?.find((candidate) => candidate.publicId === pack?.publicId);
  const questionnaireTitle = proposal.questionnaireTitle?.trim();
  const statement = proposal.statement?.trim();
  const notes = [
    t('requestProposal.noPackagePicked', { name: display }),
    questionnaireTitle ? t('requestProposal.questionnaire', { title: questionnaireTitle }) : undefined,
  ].filter((note): note is string => note !== undefined);

  return (
    <OfferScreen
      icon="flag"
      eyebrow={t('requestProposal.eyebrow', { time: relativeTime(t, proposal.proposedAt) })}
      name={name}
      roles={profile?.roles}
      avatarUrl={avatarUrl}
      backLabel={t('requestProposal.back')}
      onBack={leave}
      onOpenProfile={
        request.professionalPublicId
          ? () =>
              router.push({
                pathname: '/coach/[publicId]',
                params: { publicId: request.professionalPublicId ?? '' },
              })
          : undefined
      }
      profileLabel={t('invites.detail.viewProfile', { name: display })}
      message={statement || undefined}
      notes={notes}
      footnote={t('requestProposal.barNote', { name: display })}
      actions={
        <InviteActions
          busy={busy}
          acceptLabel={t('requestProposal.accept')}
          declineLabel={t('requestProposal.decline')}
          onAccept={() => accept(request.publicId ?? id)}
          onDecline={confirmDecline}
        />
      }
    >
      {pack ? (
        <ProposalPackageCard
          pack={pack}
          discount={proposal.discount}
          profilePackage={profilePackage}
          showPrices={paymentsEnabled}
        />
      ) : null}
    </OfferScreen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    stateBar: {
      paddingTop: theme.spacing.huge + theme.spacing.xxxl,
      paddingHorizontal: theme.spacing.xxl,
    },
    state: {
      flex: 1,
      justifyContent: 'center',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.xxl,
    },
    centeredText: {
      textAlign: 'center',
    },
  });
