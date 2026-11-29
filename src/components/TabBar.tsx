/**
 * 하단 탭: 홈·알림·설정 — docs/design.md '부품', screens.md 공통 규칙.
 * 위 가장자리 레이스, 선택 탭은 56×30 primarySoft 알약 + primaryText. 알림 배지 18(8단계에서 연결).
 * B1, C1~C4, F1, G1에서만 보이고 하위 화면(D2, E1, E2, B4 등)에서는 숨긴다.
 */
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useSegments } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/art';
import { Lace } from '@/components/Lace';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing } from '@/theme/tokens';

const TAB_ICONS: Record<string, IconName> = { home: 'home', notifications: 'bell', settings: 'settings' };
const PILL = { width: 56, height: 30 } as const;
const ICON = 22;

/** 홈 스택에서 탭을 보이는 화면: B1(index), C1~C3(diary/[id]), C4(diary/[id]/day/[date]) */
export function isTabBarVisible(segments: readonly string[]): boolean {
  const i = segments.indexOf('home');
  if (i < 0) return true;
  const rest = segments.slice(i + 1).join('/');
  return rest === '' || rest === 'diary/[id]' || rest === 'diary/[id]/day/[date]';
}

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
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
              accessibilityLabel={label}
              onPress={onPress}
              style={styles.tab}
            >
              <View style={[styles.pill, focused && { backgroundColor: colors.primarySoft }]}>
                <Icon name={TAB_ICONS[route.name] ?? 'home'} size={ICON} color={color} />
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
});
