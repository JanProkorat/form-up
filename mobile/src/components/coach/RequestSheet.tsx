import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import { REQUEST_MESSAGE_MAX_LENGTH, classifySendRequestError } from '@/api/clientRequests';
import type { SendRequestFailure } from '@/api/clientRequests';
import type { PublicProfilePackageDto } from '@/api/generated';
import { coachRoles } from '@/api/professionals';
import { billingUnit, formatMoney } from '@/components/payments/format';
import { Text } from '@/components/Text';
import { Button, FormField, OptionCard, SectionLabel, Sheet } from '@/components/ui';
import { useCoachProfile } from '@/hooks/useCoachProfile';
import { useSendClientRequest } from '@/hooks/useSendClientRequest';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

export type RequestSheetCoach = {
  publicId: string;
  firstName?: string;
  lastName?: string;
  avatarBlobUrl?: string;
};

type RequestSheetProps = {
  visible: boolean;
  coach: RequestSheetCoach;
  /** The coach's packages from their profile; none hides the picker. */
  packages?: PublicProfilePackageDto[];
  /** False while payments are hidden: the options leave their prices out. */
  showPrices?: boolean;
  onClose: () => void;
  onSent: () => void;
};

/** Share of the window the form may take before it scrolls. */
const FORM_MAX_SHARE = 0.7;

/** Failures that sending again cannot fix; the message stays readable until the sheet is closed. */
const FINAL_FAILURES: SendRequestFailure[] = ['notAccepting', 'alreadyPending', 'alreadyLinked', 'notFound'];

/** Bottom sheet to ask a coach to work together: package, message and whether to share history. */
export function RequestSheet({ visible, coach, ...rest }: RequestSheetProps) {
  const { t } = useTranslation();
  // The form starts empty each time the sheet opens, not while it slides out.
  const [session, setSession] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setSession(session + 1);
  }

  return (
    <Sheet visible={visible} title={t('requestSheet.title', { name: coach.firstName ?? '' })} onClose={rest.onClose}>
      <RequestForm key={session} coach={coach} {...rest} />
    </Sheet>
  );
}

function RequestForm({
  coach,
  packages = [],
  showPrices = true,
  onSent,
}: Omit<RequestSheetProps, 'visible' | 'onClose'>) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { height: windowHeight } = useWindowDimensions();
  const [message, setMessage] = useState('');
  const [shareHistory, setShareHistory] = useState(false);
  const [packagePublicId, setPackagePublicId] = useState<string | undefined>(undefined);
  const mutation = useSendClientRequest(coach.publicId);
  const name = coach.firstName ?? '';
  // The profile is already cached behind the sheet; a coach holding both roles gets the neutral hint.
  const profile = useCoachProfile(coach.publicId);
  const heldRoles = coachRoles(profile.data?.roles);
  const historyHintKey = `requestSheet.historyHint.${heldRoles.length === 1 ? heldRoles[0] : 'Any'}`;
  const selectable = packages.filter((pack) => Boolean(pack.publicId));

  const failure = mutation.isError ? classifySendRequestError(mutation.error) : null;
  const isFinal = failure !== null && FINAL_FAILURES.includes(failure);
  const disabled = mutation.isPending || mutation.isSuccess || isFinal;

  const submit = () => {
    if (disabled) return;
    mutation.mutate(
      { message, shareHistory, packagePublicId },
      {
        onSuccess: onSent,
        onError: (error) => {
          // A package that is gone cannot be sent again; the coach profile refetches behind the sheet.
          if (classifySendRequestError(error) === 'packageUnavailable') setPackagePublicId(undefined);
        },
      },
    );
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      bounces={false}
      style={{ maxHeight: windowHeight * FORM_MAX_SHARE }}
      contentContainerStyle={styles.content}
    >
      {selectable.length > 0 ? (
        <View style={styles.group}>
          <SectionLabel>{t('requestSheet.packageLabel')}</SectionLabel>
          {selectable.map((pack) => (
            <OptionCard
              key={pack.publicId}
              title={pack.name ?? ''}
              subtitle={
                showPrices
                  ? `${formatMoney(pack.price, pack.currency, i18n.language)} ${billingUnit(t, pack.billing, pack.intervalWeeks)}`
                  : undefined
              }
              selected={packagePublicId === pack.publicId}
              onPress={() => {
                if (mutation.isPending || mutation.isSuccess) return;
                setPackagePublicId(packagePublicId === pack.publicId ? undefined : pack.publicId);
                if (mutation.isError) mutation.reset();
              }}
            />
          ))}
          <Text variant="mixSub" color="mu">
            {t('requestSheet.packageHint', { name })}
          </Text>
        </View>
      ) : null}

      <FormField
        label={t('requestSheet.messageLabel')}
        value={message}
        onChangeText={(value) => {
          setMessage(value);
          if (mutation.isError) mutation.reset();
        }}
        placeholder={t('requestSheet.messagePlaceholder', { name })}
        maxLength={REQUEST_MESSAGE_MAX_LENGTH}
        multiline
      />

      <View style={styles.toggleRow}>
        <View style={styles.toggleCopy}>
          <Text variant="mixRowTitle">{t('requestSheet.historyLabel')}</Text>
          <Text variant="mixSub" color="mu">
            {t(historyHintKey)}
          </Text>
        </View>
        <Switch
          accessibilityLabel={t('requestSheet.historyLabel')}
          value={shareHistory}
          onValueChange={setShareHistory}
          trackColor={{ true: theme.colors.act, false: theme.colors.soft }}
        />
      </View>
      <Text variant="mixSub" color="mu">
        {t('requestSheet.onboardingCaption', { name })}
      </Text>

      {failure ? (
        <Text variant="mixSub" color="redI" accessibilityRole="alert">
          {t(`requestSheet.errors.${failure}`)}
        </Text>
      ) : null}
      <Button label={t('requestSheet.submit')} size="full" onPress={submit} disabled={disabled} />
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
    },
    group: {
      gap: theme.spacing.sm,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    toggleCopy: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing.hair,
    },
  });
