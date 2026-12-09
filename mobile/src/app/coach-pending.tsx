import * as Clipboard from 'expo-clipboard';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { StatusHero } from '@/components/StatusHero';
import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Wordmark';
import { Button } from '@/components/ui';
import { WEB_PORTAL_URL } from '@/lib/config';
import { useAuthStore } from '@/stores/auth';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme';

const COPIED_MS = 2000;

/** Landing for coach accounts until the coach app exists. */
export default function CoachPendingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const copyAddress = async () => {
    if (!WEB_PORTAL_URL) return;
    await Clipboard.setStringAsync(WEB_PORTAL_URL);
    setCopied(true);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const openPortal = () => {
    if (!WEB_PORTAL_URL) return;
    Linking.openURL(WEB_PORTAL_URL).catch(() => undefined);
  };

  return (
    <Screen gutter={theme.spacing.xl} topGap={theme.spacing.xs} bottomInset={theme.spacing.xxxl}>
      <View style={styles.top}>
        <Wordmark />
      </View>
      <View style={styles.main}>
        <StatusHero
          symbol="person"
          title={t('coachPending.title')}
          body={t('coachPending.body')}
        />
        {WEB_PORTAL_URL ? (
          <View style={styles.address}>
            <Text variant="mixSectionLabel" color="mu" numberOfLines={1} style={styles.addressText}>
              {WEB_PORTAL_URL}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copied ? t('coachPending.copied') : t('coachPending.copyAddress')}
              onPress={() => void copyAddress()}
              style={styles.copy}
            >
              <SymbolView
                name={copied ? 'checkmark' : 'doc.on.doc'}
                weight="medium"
                tintColor={theme.colors.ink}
                size={theme.sizes.copyGlyph}
              />
            </Pressable>
          </View>
        ) : null}
      </View>
      <View style={styles.footer}>
        <Button
          label={t('common.signOut')}
          variant="soft"
          size="full"
          style={styles.signOut}
          onPress={() => void useAuthStore.getState().logout()}
        />
        {WEB_PORTAL_URL ? (
          <Button
            label={t('coachPending.openPortal')}
            size="full"
            icon={
              <SymbolView
                name="square.and.arrow.up"
                weight="medium"
                tintColor={theme.colors.onAct}
                size={theme.sizes.copyGlyph}
              />
            }
            style={styles.openPortal}
            onPress={openPortal}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    top: {
      paddingLeft: theme.spacing.xxs,
    },
    main: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'stretch',
      gap: theme.spacing.xl,
    },
    address: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      minHeight: theme.sizes.mixRow,
      paddingLeft: theme.spacing.xl,
      paddingRight: theme.spacing.roomy,
      borderRadius: theme.radii.mixHero,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
    },
    addressText: {
      flex: 1,
      // A web address keeps its case; the section-label role would uppercase it.
      textTransform: 'none',
    },
    copy: {
      width: theme.sizes.mixButton,
      height: theme.sizes.mixButton,
      borderRadius: theme.radii.pill,
      borderWidth: theme.sizes.border,
      borderColor: theme.colors.line,
      backgroundColor: theme.colors.sf,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    signOut: {
      flex: 1,
      alignSelf: 'auto',
    },
    openPortal: {
      flex: 2,
      alignSelf: 'auto',
    },
  });
