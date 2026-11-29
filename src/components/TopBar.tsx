/**
 * 상단 바: surface + 아래 레이스, 좌우 44 아이콘 버튼, 가운데 Jua 19 — docs/design.md '부품'
 * 스택 헤더(StackHeader)와 모달 화면에서 직접 쓰는 TopBar 두 가지로 쓴다.
 */
import type { NativeStackHeaderProps } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/art';
import { Lace } from '@/components/Lace';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, spacing } from '@/theme/tokens';

type Props = {
  title?: ReactNode;
  /** 왼쪽 버튼: 뒤로(back) 또는 닫기(close) */
  left?: { icon: Extract<IconName, 'back' | 'close'>; onPress: () => void };
  right?: ReactNode;
  /** 안전 영역 위 여백 포함(화면 맨 위에 올 때) */
  inset?: boolean;
};

export function TopBar({ title, left, right, inset = true }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View>
      <View style={[styles.bar, { backgroundColor: colors.surface, paddingTop: inset ? insets.top : 0 }]}>
        <View style={styles.side}>
          {left && <IconButton icon={left.icon} onPress={left.onPress} label={left.icon === 'back' ? ko.common.back : ko.common.close} />}
        </View>
        <View style={styles.center}>
          {typeof title === 'string' ? (
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            title
          )}
        </View>
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
      {/* 물결 사이 빈 곳은 화면 배경색으로 채운다(스택 헤더 뒤 기본 배경이 비치지 않게) */}
      <View style={{ backgroundColor: colors.background }}>
        <Lace />
      </View>
    </View>
  );
}

/** 상단 바·카드 안의 44×44 아이콘 버튼 */
export function IconButton({ icon, onPress, label, color }: { icon: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={spacing.xs}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

/** expo-router Stack의 header로 쓴다: options.title·headerRight를 그대로 반영 */
export function StackHeader({ navigation, options, back }: NativeStackHeaderProps) {
  const { colors } = useTheme();
  const right = options.headerRight?.({ tintColor: colors.text, canGoBack: !!back });
  // headerTitle은 문자열 또는 함수(C1의 커버 점 + 이름처럼 직접 그리는 제목)
  const { headerTitle } = options;
  const title =
    typeof headerTitle === 'function'
      ? headerTitle({ children: options.title ?? '', tintColor: colors.text })
      : (headerTitle ?? options.title);
  return (
    <TopBar
      title={title}
      left={back ? { icon: 'back', onPress: navigation.goBack } : undefined}
      right={right}
    />
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH + spacing.md, paddingHorizontal: spacing.xs },
  side: { minWidth: MIN_TOUCH, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center' },
  title: { fontFamily: fonts.title, fontSize: fontSize.bar },
  iconButton: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
