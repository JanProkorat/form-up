import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorStatus } from '@/api/errors';
import { coachFullName, primaryRole } from '@/api/professionals';
import { ROLE_NUTRITIONIST } from '@/api/profile';
import type { CoachRole } from '@/api/professionals';
import { PlanState } from '@/components/nutrition/plan/PlanState';
import { MixHeader } from '@/components/MixHeader';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PackageCarousel } from '@/components/coach/PackageCarousel';
import { ProfileCard, ProfileRow, ProfileSection } from '@/components/coach/ProfileSection';
import { RequestSheet } from '@/components/coach/RequestSheet';
import { instagramUrl, linkLabel, linkedinUrl, websiteUrl } from '@/components/coach/links';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Chip, RoundButton } from '@/components/ui';
import { useCoachProfile } from '@/hooks/useCoachProfile';
import { useInvites } from '@/hooks/useInvites';
import { usePaymentsEnabled } from '@/hooks/usePaymentsEnabled';
import { isOfflineEmpty } from '@/lib/queryState';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const COLLABORATION_TYPES = ['online', 'inperson', 'both'] as const;
type CollaborationType = (typeof COLLABORATION_TYPES)[number];

function collaborationTypeOf(raw: string | undefined): CollaborationType | undefined {
  const value = raw?.trim().toLowerCase();
  return COLLABORATION_TYPES.find((type) => type === value);
}

const COLLABORATION_SYMBOLS = {
  online: 'laptopcomputer',
  inperson: 'figure.walk',
  both: 'person.2',
} as const satisfies Record<CollaborationType, string>;

/** Opens an outbound link; a device with no app for it simply does nothing. */
function open(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

/** A coach's public profile, with the entry point to send them a request. */
export default function CoachProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = makeStyles(theme);
  const { publicId = '', from } = useLocalSearchParams<{ publicId: string; from?: string }>();
  const query = useCoachProfile(publicId);
  const invites = useInvites();
  const { enabled: paymentsEnabled } = usePaymentsEnabled();
  const [sheetOpen, setSheetOpen] = useState(false);
  const back = () => router.back();

  if (isOfflineEmpty(query)) {
    return <PlanState kind="offline" onBack={back} />;
  }

  if (query.isPending || query.data === undefined) {
    const notFound = getErrorStatus(query.error) === 404;
    return (
      <Screen>
        <MixHeader title={t('coachProfile.title')} backLabel={t('onboarding.back')} onBack={back} />
        <View style={styles.state}>
          {query.isPending ? (
            <ActivityIndicator color={theme.colors.mu} />
          ) : (
            <>
              <Text variant="mixRowTitle" accessibilityRole="header" style={styles.centered}>
                {notFound ? t('coachProfile.notFound.title') : t('coachProfile.error.title')}
              </Text>
              <Text variant="mixBody" color="mu" style={styles.centered}>
                {notFound ? t('coachProfile.notFound.body') : t('coachProfile.error.body')}
              </Text>
              {notFound ? null : (
                <Button label={t('coachProfile.retry')} onPress={() => void query.refetch()} />
              )}
            </>
          )}
        </View>
      </Screen>
    );
  }

  const coach = query.data;
  const role: CoachRole | undefined = primaryRole(coach.roles);
  const nutritionOnly = role === ROLE_NUTRITIONIST;
  const firstName = coach.firstName ?? '';
  const accepting = coach.acceptNewClients ?? false;
  const meta = [
    role ? t(`coachSearch.roles.${role}`) : undefined,
    coach.city,
    coach.online ? t('coachProfile.alsoOnline') : undefined,
    accepting ? t('coachSearch.open') : t('coachSearch.waitlist'),
  ]
    .filter(Boolean)
    .join(' · ');
  // The invite this coach sent, while it is still open: the profile then leads back to it.
  const openInvite = invites.data?.find(
    (invite) => invite.coachPublicId?.toLowerCase() === publicId.toLowerCase(),
  );
  const backToInvite = () => {
    if (from === 'invite' && router.canGoBack()) router.back();
    else if (openInvite?.id) router.push({ pathname: '/invite/[id]', params: { id: openInvite.id } });
  };
  const requestLabel = coach.hasPendingRequest ? t('coachProfile.pending') : t('coachProfile.invite');
  const requestDisabled = coach.hasPendingRequest || !accepting;
  const packages = coach.packages ?? [];
  const collaboration = collaborationTypeOf(coach.collaborationType);
  const certificates =
    (coach.certificateDetails ?? []).length > 0
      ? (coach.certificateDetails ?? []).map((certificate) => ({
          title: certificate.title ?? '',
          detail: [certificate.issuer, certificate.year].filter(Boolean).join(' · '),
        }))
      : (coach.certificates ?? []).map((title) => ({ title, detail: '' }));
  const languages = coach.languages ?? [];
  const links = [
    { kind: 'website', symbol: 'globe', url: websiteUrl(coach.website) },
    { kind: 'instagram', symbol: 'camera', url: instagramUrl(coach.instagram) },
    { kind: 'linkedin', symbol: 'link', url: linkedinUrl(coach.linkedIn) },
  ] as const;
  const visibleLinks = links.filter((link) => link.url !== null);
  const email = coach.contactEmail?.trim();
  const phone = coach.contactPhone?.trim();
  const showFooter = !coach.isLinked;
  const specializations = coach.specializations ?? [];

  return (
    <View style={styles.root}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={[styles.hero, { backgroundColor: nutritionOnly ? theme.colors.gT : theme.colors.oT }]}>
          {coach.avatarBlobUrl ? (
            <Image source={{ uri: coach.avatarBlobUrl }} style={styles.heroImage} contentFit="cover" />
          ) : (
            <SymbolView
              name="person"
              weight="medium"
              tintColor={nutritionOnly ? theme.colors.nutrition : theme.colors.training}
              size={theme.sizes.heroIcon}
            />
          )}
          <View style={[styles.back, { top: insets.top + theme.spacing.safeAreaGap, left: insets.left + theme.spacing.xxl }]}>
            <RoundButton icon="chevron.left" label={t('onboarding.back')} onPress={back} />
          </View>
        </View>
        <View style={styles.sheet}>
          <View style={styles.roleRow}>
            <View style={[styles.disc, { backgroundColor: nutritionOnly ? theme.colors.nutrition : theme.colors.training }]}>
              <SymbolView
                name={nutritionOnly ? 'fork.knife' : 'dumbbell'}
                weight="medium"
                tintColor={nutritionOnly ? theme.colors.onNutrition : theme.colors.onTraining}
                size={theme.sizes.coachGlyph}
              />
            </View>
            <Text variant="mixSectionLabel" color="mu" numberOfLines={2} style={styles.meta}>
              {meta}
            </Text>
          </View>
          <Text variant="mixH1" accessibilityRole="header">
            {coachFullName(coach)}
          </Text>
          <OfflineBanner />
          {coach.bio ? <Text variant="mixBody">{coach.bio}</Text> : null}
          {specializations.length > 0 ? (
            <View style={styles.pills}>
              {specializations.map((value) => (
                <Chip key={value} label={value} size="small" />
              ))}
            </View>
          ) : null}
          <PackageCarousel packages={packages} showPrices={paymentsEnabled} />
          {collaboration ? (
            <ProfileSection label={t('coachProfile.how.title', { name: firstName })}>
              <ProfileCard>
                <ProfileRow
                  first
                  symbol={COLLABORATION_SYMBOLS[collaboration]}
                  title={t(`coachProfile.how.${collaboration}.label`)}
                  subtitle={t(`coachProfile.how.${collaboration}.hint`)}
                />
              </ProfileCard>
            </ProfileSection>
          ) : null}
          {certificates.length > 0 ? (
            <ProfileSection label={t('coachProfile.certificates')}>
              <ProfileCard>
                {certificates.map((certificate, index) => (
                  <ProfileRow
                    key={`${certificate.title}-${index}`}
                    first={index === 0}
                    symbol="rosette"
                    title={certificate.title}
                    subtitle={certificate.detail || undefined}
                  />
                ))}
              </ProfileCard>
            </ProfileSection>
          ) : null}
          {languages.length > 0 ? (
            <ProfileSection label={t('coachProfile.languages')}>
              <View style={styles.pills}>
                {languages.map((language) => (
                  <Chip key={language} label={language} size="small" />
                ))}
              </View>
            </ProfileSection>
          ) : null}
          {visibleLinks.length > 0 ? (
            <ProfileSection label={t('coachProfile.links')}>
              <ProfileCard>
                {visibleLinks.map((link, index) => (
                  <ProfileRow
                    key={link.kind}
                    first={index === 0}
                    symbol={link.symbol}
                    title={t(`coachProfile.link.${link.kind}`)}
                    subtitle={link.url ? linkLabel(link.url, link.kind) : undefined}
                    onPress={() => (link.url ? open(link.url) : undefined)}
                  />
                ))}
              </ProfileCard>
            </ProfileSection>
          ) : null}
          {email || phone ? (
            <ProfileSection label={t('coachProfile.contact')} note={t('coachProfile.contactNote', { name: firstName })}>
              <ProfileCard>
                {email ? (
                  <ProfileRow
                    first
                    symbol="envelope"
                    title={t('coachProfile.email')}
                    subtitle={email}
                    onPress={() => open(`mailto:${email}`)}
                  />
                ) : null}
                {phone ? (
                  <ProfileRow
                    first={!email}
                    symbol="phone"
                    title={t('coachProfile.phone')}
                    subtitle={phone}
                    onPress={() => open(`tel:${phone.replace(/\s+/g, '')}`)}
                  />
                ) : null}
              </ProfileCard>
            </ProfileSection>
          ) : null}
        </View>
      </ScrollView>
      {showFooter ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, theme.spacing.xl) }]}>
          {openInvite ? (
            <Button label={t('coachProfile.backToInvite')} size="full" onPress={backToInvite} />
          ) : (
            <Button label={requestLabel} size="full" disabled={requestDisabled} onPress={() => setSheetOpen(true)} />
          )}
        </View>
      ) : null}
      <RequestSheet
        visible={sheetOpen}
        coach={{
          publicId,
          firstName: coach.firstName,
          lastName: coach.lastName,
          avatarBlobUrl: coach.avatarBlobUrl,
        }}
        packages={packages}
        showPrices={paymentsEnabled}
        onClose={() => setSheetOpen(false)}
        onSent={() => setSheetOpen(false)}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg,
    },
    scroll: {
      flexGrow: 1,
    },
    hero: {
      height: theme.sizes.coachHero,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroImage: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    back: {
      position: 'absolute',
    },
    sheet: {
      gap: theme.spacing.xl,
      marginTop: -theme.radii.mixSheet,
      padding: theme.spacing.xxl,
      paddingBottom: theme.spacing.huge,
      borderTopLeftRadius: theme.radii.mixSheet,
      borderTopRightRadius: theme.radii.mixSheet,
      backgroundColor: theme.colors.bg,
    },
    roleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    disc: {
      width: theme.sizes.backButton + theme.spacing.xxs,
      height: theme.sizes.backButton + theme.spacing.xxs,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    meta: {
      flex: 1,
    },
    pills: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    footer: {
      paddingHorizontal: theme.spacing.xxl,
      paddingTop: theme.spacing.md,
      backgroundColor: theme.colors.bg,
    },
    state: {
      flex: 1,
      justifyContent: 'center',
      gap: theme.spacing.xl,
    },
    centered: {
      textAlign: 'center',
    },
  });
