/**
 * [A2] 잠금 화면 — screens.md 'A2', 시안 design/screens/A2-Lock.png
 * 라우트가 아니라 모든 화면 위에 덮는다. 풀면 잠기기 전 화면(또는 그 사이 푸시·링크가 연 화면)이 그대로 나온다.
 * 최근 앱 화면 가리기: iOS는 앱이 비활성일 때 심볼 화면으로 덮고, 안드로이드는 화면 캡처 방지(FLAG_SECURE)로 가린다.
 * TODO(11단계 #10) 계정을 연결한 사용자는 "잊었어요"에서 재인증 → 잠금 해제 + 비밀번호 다시 정하기
 */
import { usePathname } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, Keyboard, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { Symbol } from '@/components/art';
import { Button } from '@/components/Button';
import { Lace } from '@/components/Lace';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, spacing } from '@/theme/tokens';
import { isExternalOpen } from './external';
import { PinVerify } from './PinVerify';
import { shouldLock } from './rule';
import { lockStore, useLock } from './store';

const SYMBOL = 104;
const COVER_SYMBOL = 160;
const SHEET_LACE = 13;
const CAPTURE_KEY = 'app-lock';

export function LockGate() {
  const { ready, enabled, locked } = useLock();
  const splash = usePathname() === '/';
  const [covered, setCovered] = useState(false);
  const left = useRef<{ at: number; external: boolean } | null>(null);

  useEffect(() => {
    void lockStore.load();
    const sub = AppState.addEventListener('change', (next) => {
      const { enabled: on, delay } = lockStore.get();
      if (!on) return;
      if (next === 'active') {
        const l = left.current;
        left.current = null;
        if (l && !l.external && shouldLock(l.at, Date.now(), delay)) lockStore.lock();
        setCovered(false);
        return;
      }
      const external = isExternalOpen();
      if (!external) setCovered(true);
      if (next === 'background') {
        left.current ??= { at: Date.now(), external };
        if (!external && delay === 0) lockStore.lock();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void (enabled ? ScreenCapture.preventScreenCaptureAsync(CAPTURE_KEY) : ScreenCapture.allowScreenCaptureAsync(CAPTURE_KEY)).catch(() => undefined);
  }, [enabled]);

  useEffect(() => {
    if (locked) Keyboard.dismiss();
  }, [locked]);

  // A1은 잠금보다 먼저 끝나야 하는 화면이라 덮지 않는다(강제 업데이트·이용 제한 안내)
  if (splash) return null;
  if (locked) {
    return (
      <Overlay>
        <LockScreen />
      </Overlay>
    );
  }
  if (covered || !ready) {
    return (
      <Overlay>
        <Cover />
      </Overlay>
    );
  }
  return null;
}

/** 열려 있는 시트·모달보다 위에 덮는다 */
function Overlay({ children }: { children: ReactNode }) {
  if (Platform.OS === 'ios') {
    return (
      <FullWindowOverlay>
        <View style={StyleSheet.absoluteFill}>{children}</View>
      </FullWindowOverlay>
    );
  }
  if (Platform.OS === 'android') {
    return (
      <Modal visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => BackHandler.exitApp()}>
        {children}
      </Modal>
    );
  }
  return <View style={[StyleSheet.absoluteFill, styles.web]}>{children}</View>;
}

function Cover() {
  const { colors } = useTheme();
  return (
    <View style={[styles.cover, { backgroundColor: colors.background }]}>
      <Symbol size={COVER_SYMBOL} />
    </View>
  );
}

function LockScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [forgot, setForgot] = useState(false);
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + spacing.sm }]}>
      <PinVerify title={ko.lock.enter} onSuccess={lockStore.unlock} top={<Symbol size={SYMBOL} />} />
      <Pressable accessibilityRole="button" onPress={() => setForgot(true)} style={styles.forgot}>
        <Text style={[styles.forgotText, { color: colors.textSub }]}>{ko.lock.forgot}</Text>
      </Pressable>

      {/* 공통 BottomSheet는 Modal이라 iOS에서 이 덮개 아래에 깔린다. 여기서는 화면 안에 직접 그린다 */}
      {forgot && (
        <View style={StyleSheet.absoluteFill}>
          <Pressable
            style={[styles.flex, { backgroundColor: colors.scrim }]}
            onPress={() => setForgot(false)}
            accessibilityRole="button"
            accessibilityLabel={ko.common.close}
          />
          <View style={{ backgroundColor: colors.scrim }}>
            <Lace direction="up" height={SHEET_LACE} />
          </View>
          <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.lg }]}>
            <Text style={[styles.sheetText, { color: colors.text }]}>{ko.lock.forgotUnlinked}</Text>
            <Button label={ko.common.close} variant="line" onPress={() => setForgot(false)} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  web: { zIndex: 1000 },
  flex: { flex: 1 },
  root: { flex: 1 },
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'center', minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.sm, marginTop: spacing.md },
  forgotText: { fontSize: fontSize.body, textDecorationLine: 'underline' },
  sheet: { padding: spacing.xl, paddingTop: spacing.md, gap: spacing.lg },
  sheetText: { fontSize: fontSize.body, textAlign: 'center' },
});
