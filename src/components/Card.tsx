/** 카드: surface, 1.5 line 테두리, 아래로 3 딱딱한 그림자(blur 0) — docs/design.md '모양' */
import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, shadowOffset, spacing, stroke } from '@/theme/tokens';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** 그림자 없이 테두리만(목록 안쪽 칸 등) */
  flat?: boolean;
};

export function hardShadow(color: string, y: number): ViewStyle {
  // 문자열 형식: 네이티브(새 아키텍처)와 웹 모두 지원. Android elevation으로 대신하지 않는다
  return { boxShadow: `0px ${y}px 0px ${color}` };
}

export function Card({ children, style, onPress, accessibilityLabel, flat }: Props) {
  const { colors } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: stroke.thin,
    borderRadius: radius.card,
    padding: spacing.lg,
    ...(flat ? null : hardShadow(colors.line, shadowOffset.card)),
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, style, pressed && { transform: [{ translateY: 1 }] }]}
    >
      {children}
    </Pressable>
  );
}
