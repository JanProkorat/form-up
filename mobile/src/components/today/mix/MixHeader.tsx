import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { coachInitials } from '@/api/professionals';
import { AddMeasurementSheet } from '@/components/measurements/AddMeasurementSheet';
import { Text } from '@/components/Text';
import { Card, GhostNumber, ListRow, Sheet } from '@/components/ui';
import { useMeasurementHistory } from '@/hooks/useMeasurementHistory';
import { useUnreadCount } from '@/hooks/useNotifications';
import { useProfile } from '@/hooks/useProfile';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Wait for the quick-add sheet to slide out before the next sheet opens. */
const SHEET_HANDOVER_MS = 300;

type MixHeaderProps = {
  /** Giant faint number behind the title; the board uses the step the client is on. */
  ghost?: string | number;
};

/** The Today title with the quick-add, bell and profile buttons (board `Today` header). */
export function MixHeader({ ghost }: MixHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const unread = useUnreadCount();
  const { data: profile } = useProfile();
  const { data: entries } = useMeasurementHistory();
  const [addOpen, setAddOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const initials = coachInitials({ firstName: profile?.firstName, lastName: profile?.lastName });

  const openWeight = () => {
    setAddOpen(false);
    setTimeout(() => setWeightOpen(true), SHEET_HANDOVER_MS);
  };
  const openPhotos = () => {
    setAddOpen(false);
    router.push('/profile/photos');
  };

  return (
    <View style={styles.wrap}>
      {ghost !== undefined ? <GhostNumber>{ghost}</GhostNumber> : null}
      <View style={styles.row}>
        <Text variant="mixH1" accessibilityRole="header" style={styles.title}>
          {t('todayMix.title')}
        </Text>
        <View style={styles.actions}>
          <RoundButton label={t('todayMix.add.open')} onPress={() => setAddOpen(true)}>
            <SymbolView name="plus" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.bellGlyph} />
          </RoundButton>
          <RoundButton
            label={unread > 0 ? t('today.notificationsUnread', { count: unread }) : t('today.notifications')}
            onPress={() => router.push('/notifications')}
          >
            <SymbolView name="bell" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.bellGlyph} />
            {unread > 0 ? <View style={styles.dot} /> : null}
          </RoundButton>
          <RoundButton label={t('today.profile')} onPress={() => router.push('/profile')}>
            {initials ? (
              <Text variant="mixPill">{initials}</Text>
            ) : (
              <SymbolView name="person" weight="medium" tintColor={theme.colors.ink} size={theme.sizes.bellGlyph} />
            )}
          </RoundButton>
        </View>
      </View>
      <Sheet visible={addOpen} title={t('todayMix.add.title')} onClose={() => setAddOpen(false)}>
        <Card>
          <ListRow
            title={t('today.own.logWeight')}
            icon="scalemass"
            iconTone="brand"
            onPress={openWeight}
          />
          <ListRow title={t('today.own.addPhoto')} icon="camera" iconTone="brand" divider onPress={openPhotos} />
        </Card>
      </Sheet>
      <AddMeasurementSheet visible={weightOpen} entries={entries ?? []} onClose={() => setWeightOpen(false)} />
    </View>
  );
}

type RoundButtonProps = { label: string; onPress: () => void; children: ReactNode };

function RoundButton({ label, onPress, children }: RoundButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      paddingTop: theme.spacing.xxxl,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.xl,
    },
    title: {
      flex: 1,
      minWidth: 0,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    round: {
      width: theme.sizes.bellButton,
      height: theme.sizes.bellButton,
      borderRadius: theme.radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    pressed: {
      opacity: theme.opacity.pressed,
    },
    dot: {
      position: 'absolute',
      top: theme.spacing.xs,
      right: theme.spacing.xs,
      width: theme.sizes.bellDot,
      height: theme.sizes.bellDot,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.red,
    },
  });
