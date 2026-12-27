/**
 * 하단 탭: 홈·알림·설정 — docs/design.md '부품', screens.md 공통 규칙.
 * 위 가장자리 레이스, 선택 탭은 56×30 primarySoft 알약 + primaryText. 알림 배지 18(안 읽은 수, BADGE_MAX 넘으면 99+).
 * B1, C1~C4, F1, G1에서만 보이고 하위 화면(D2, E1, E2, B4, G3 등)에서는 숨긴다.
 */
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useSegments } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/art';
import { Lace } from '@/components/Lace';
import { Text } from '@/components/Text';
import { BADGE_MAX, MIN_TOUCH } from '@/constants/policy';
import { fill, ko } from '@/copy/ko';
import { useUnreadCount } from '@/features/notification/api';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

const TAB_ICONS: Record<string, IconName> = { home: 'home', notifications: 'bell', settings: 'settings' };
const PILL = { width: 56, height: 30 } as const;
const ICON = 22;
const BADGE = 18;

/** 탭을 보이는 화면: 홈 스택의 B1(index)·C1~C3(diary/[id])·C4(diary/[id]/day/[date]), F1, 설정 스택의 G1(index) */
export function isTabBarVisible(segments: readonly string[]): boolean {
  const home = segments.indexOf('home');
  if (home >= 0) {
    const rest = segments.slice(home + 1).join('/');
    return rest === '' || rest === 'diary/[id]' || rest === 'diary/[id]/day/[date]';
  }
  const settings = segments.indexOf('settings');
  if (settings >= 0) return segments.slice(settings + 1).join('/') === '';
  return true;
}

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const unread = useUnreadCount().data ?? 0;
  if (!isTabBarVisible(segments)) return null;

  return (
    <View>
      <View style={{ backgroundColor: colors.background }}>
        <Lace direction="up" />
      </View>
      <View style={[styles.bar, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.xs }]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const name = route.name as keyof typeof ko.tabs;
          const label = ko.tabs[name];
          const a11yLabel = route.name === 'notifications' && unread > 0 ? `${label} ${unread}` : label;
          const color = focused ? colors.primaryText : colors.textSub;
          const onPress = () => {
            const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={a11yLabel}
              onPress={onPress}
              style={styles.tab}
            >
              <View style={[styles.pill, focused && { backgroundColor: colors.primarySoft }]}>
                <Icon name={TAB_ICONS[route.name] ?? 'home'} size={ICON} color={color} />
                {route.name === 'notifications' && unread > 0 && (
                  <View style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
                    <Text style={[styles.badgeText, { color: colors.onPrimary }]}>
                      {unread > BADGE_MAX ? fill(ko.notifications.badgeMax, { N: BADGE_MAX }) : unread}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: spacing.xs },
  tab: { flex: 1, alignItems: 'center', minHeight: MIN_TOUCH, gap: 2 },
  pill: { ...PILL, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.title, fontSize: fontSize.caption },
  badge: {
    position: 'absolute',
    top: -BADGE / 3,
    right: PILL.width / 2 - ICON / 2 - BADGE / 2,
    minWidth: BADGE,
    height: BADGE,
    paddingHorizontal: spacing.xs,
    borderRadius: BADGE / 2,
    borderWidth: stroke.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.title, fontSize: fontSize.caption - 1, lineHeight: BADGE - 4 },
});
