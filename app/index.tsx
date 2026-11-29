/** [A1] 스플래시 */
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { CONTACT_EMAIL, STORE_URL } from '@/constants/app';
import { ANON_SIGNUP_FAIL_CONTACT } from '@/constants/policy';
import { errorCopy, ko } from '@/copy/ko';
import { bootstrap, type BootResult } from '@/features/auth/bootstrap';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { Heart, Symbol, Wordmark } from '@/components/art';
import { LaceMedal } from '@/components/LaceMedal';
import { Stripes } from '@/components/Stripes';
import { brand, fontSize, spacing } from '@/theme/tokens';

/** 시안 A1-Splash: 메달 190, 워드마크 270×96, 하트 점 12 */
const MEDAL = 190;
const SYMBOL_RATIO = 0.62;
const WORDMARK = { width: 270, height: 96 } as const;
const DOT = 12;

type ViewState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; showContact: boolean }
  | { kind: 'forceUpdate' }
  | { kind: 'suspended' };

export default function Splash() {
  const { colors } = useTheme();
  const [state, setState] = useState<ViewState>({ kind: 'loading' });
  const failures = useRef(0);

  const run = useCallback(async () => {
    setState({ kind: 'loading' });
    let result: BootResult;
    try {
      result = await bootstrap();
    } catch {
      result = { kind: 'error', reason: 'network' };
    }
    switch (result.kind) {
      case 'route':
        failures.current = 0;
        if (result.reconsent) router.replace('/reconsent');
        else router.replace(result.to);
        return;
      case 'forceUpdate':
        setState({ kind: 'forceUpdate' });
        return;
      case 'suspended':
        setState({ kind: 'suspended' });
        return;
      case 'error': {
        failures.current += 1;
        const message = result.reason === 'firstRunOffline' ? ko.splash.firstRunOffline : errorCopy[result.reason];
        setState({ kind: 'error', message, showContact: failures.current >= ANON_SIGNUP_FAIL_CONTACT });
      }
    }
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  const contact = () => CONTACT_EMAIL && Linking.openURL(`mailto:${CONTACT_EMAIL}`);
  // 줄무늬 위 문구는 outline 배경 말풍선 없이 자두색(라이트·다크 같음)
  const onPrimary = { color: colors.outline };

  return (
    <View style={styles.root}>
      <Stripes />
      <View style={styles.center}>
        <LaceMedal size={MEDAL}>
          <Symbol size={MEDAL * SYMBOL_RATIO} />
        </LaceMedal>
        <View accessibilityRole="header" accessible accessibilityLabel={ko.appName}>
          <Wordmark width={WORDMARK.width} height={WORDMARK.height} />
        </View>

        {!isSupabaseConfigured && __DEV__ && (
          <Text style={[styles.message, onPrimary]}>{ko.dev.supabaseMissing}</Text>
        )}

        {state.kind === 'error' && (
          <View style={styles.block}>
            <Text style={[styles.message, onPrimary]}>{state.message}</Text>
            <Button label={ko.common.retry} variant="soft" onPress={run} />
            {state.showContact && <Button label={ko.common.contact} variant="text" onPress={contact} />}
          </View>
        )}

        {state.kind === 'forceUpdate' && (
          <View style={styles.block}>
            <Text style={[styles.message, onPrimary]}>{ko.splash.forceUpdateTitle}</Text>
            <Button
              label={ko.splash.forceUpdateButton}
              variant="soft"
              onPress={() => {
                const url = Platform.OS === 'ios' ? STORE_URL.ios : STORE_URL.android;
                if (url) void Linking.openURL(url);
              }}
            />
          </View>
        )}

        {state.kind === 'suspended' && (
          <View style={styles.block}>
            <Text style={[styles.message, onPrimary]}>{errorCopy.suspended}</Text>
            <Button label={ko.common.contact} variant="soft" onPress={contact} />
          </View>
        )}
      </View>

      {state.kind === 'loading' && (
        <View style={styles.dots} accessibilityLabel={ko.splash.loadingLabel}>
          {[0, 1, 2].map((i) => (
            <Heart key={i} size={DOT} color={i === 2 ? colors.accent : colors.surface} stroke={colors.outline} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.stripeBase },
  center: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl },
  block: { alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  message: { fontSize: fontSize.body, textAlign: 'center' },
  dots: { position: 'absolute', bottom: spacing.xxl * 2, flexDirection: 'row', gap: spacing.sm },
});
