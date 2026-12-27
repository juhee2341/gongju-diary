/**
 * 알림 공통 UI(루트에 한 번): 알림 권한 요청 바텀시트(screens.md '알림 권한 요청')와
 * 앱 사용 중 받은 푸시의 상단 인앱 배너(IN_APP_BANNER_MS, 탭하면 이동).
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/art';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { hardShadow } from '@/components/Card';
import { Text } from '@/components/Text';
import { IN_APP_BANNER_MS } from '@/constants/policy';
import { ko } from '@/copy/ko';
import { deviceStore } from '@/lib/device';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, radius, shadowOffset, spacing, stroke } from '@/theme/tokens';
import { getPermission, pushSupported, registerDevice, requestPermission } from './device';
import { shouldAskPermission } from './permissionRule';

type Banner = { body: string; onPress: () => void };
type Ctx = {
  /** 함께 쓰기를 처음 시작한 직후(B2 만들기, B3 참여 요청, D1 함께 쓰기 첫 저장) 부른다 */
  maybeAskPermission: () => void;
  showBanner: (b: Banner) => void;
};

const NotificationContext = createContext<Ctx>({ maybeAskPermission: () => undefined, showBanner: () => undefined });
export const useNotificationUi = () => useContext(NotificationContext);

const BANNER_ICON = 20;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [asking, setAsking] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const maybeAskPermission = useCallback(() => {
    if (!pushSupported) return;
    void (async () => {
      const state = await getPermission().catch(() => 'denied' as const);
      if (state === 'granted') return void registerDevice().catch(() => undefined);
      if (state === 'denied') return; // 시스템에서 거절됨: G3에서만 켤 수 있다
      if (shouldAskPermission(await deviceStore.getNotiAsk())) setAsking(true);
    })();
  }, []);

  const answer = useCallback(async (yes: boolean) => {
    setAsking(false);
    const prev = await deviceStore.getNotiAsk();
    await deviceStore.setNotiAsk({
      count: (prev?.count ?? 0) + 1,
      lastAskedAt: new Date().toISOString(),
      answer: yes ? 'yes' : 'later',
    });
    if (yes && (await requestPermission().catch(() => 'denied')) === 'granted') {
      await registerDevice().catch(() => undefined);
    }
  }, []);

  const showBanner = useCallback((b: Banner) => {
    if (timer.current) clearTimeout(timer.current);
    setBanner(b);
    timer.current = setTimeout(() => setBanner(null), IN_APP_BANNER_MS);
  }, []);

  const value = useMemo(() => ({ maybeAskPermission, showBanner }), [maybeAskPermission, showBanner]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
      {banner && (
        <View pointerEvents="box-none" style={[styles.bannerWrap, { top: insets.top + spacing.sm }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLiveRegion="polite"
            onPress={() => {
              setBanner(null);
              banner.onPress();
            }}
            style={[
              styles.banner,
              { backgroundColor: colors.surface, borderColor: colors.line },
              hardShadow(colors.line, shadowOffset.card),
            ]}
          >
            <Icon name="bell" size={BANNER_ICON} color={colors.primaryText} />
            <Text style={[styles.bannerText, { color: colors.text }]} numberOfLines={2}>
              {banner.body}
            </Text>
          </Pressable>
        </View>
      )}
      <BottomSheet visible={asking} onClose={() => void answer(false)} title={ko.notiPermission.title}>
        <View style={styles.actions}>
          <Button label={ko.notiPermission.later} variant="line" onPress={() => void answer(false)} style={styles.flex} />
          <Button label={ko.notiPermission.yes} onPress={() => void answer(true)} style={styles.flex} />
        </View>
      </BottomSheet>
    </NotificationContext.Provider>
  );
}

const styles = StyleSheet.create({
  bannerWrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 20 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: stroke.thin,
  },
  bannerText: { flex: 1, fontSize: fontSize.sub },
  actions: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
