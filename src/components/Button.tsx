/**
 * 공통 버튼 — docs/design.md '모양'. 요청 중에는 비활성 + 버튼 안 로딩 표시(연타 방지)
 * primary: 높이 52, 2 outline 테두리, 아래 4 deco 그림자, 안쪽 6에 1.5 점선(onPrimary)
 * line: surface, 2 text 테두리, 아래 4 line 그림자 / soft: primarySoft, 1.5 deco 테두리, primaryText
 * danger: danger, 2 outline 테두리 / 비활성: locked, 2 line 테두리, textSub / text: 글자만
 * size small: 높이 44, 글자 15, 좌우 여백 16(primary는 안쪽 점선도 같음)
 */
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { hardShadow } from '@/components/Card';
import { Icon, type IconName } from '@/components/art';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, shadowOffset, spacing, stroke } from '@/theme/tokens';

type Variant = 'primary' | 'line' | 'soft' | 'danger' | 'text';

const HEIGHT = 52;
const STITCH_INSET = 6;
const ICON = 18;

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: 'regular' | 'small';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  /** 오프라인 등: 비활성처럼 보이지만 탭하면 onBlockedPress(안내 토스트) */
  blocked?: boolean;
  onBlockedPress?: () => void;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  icon,
  disabled,
  loading,
  style,
  accessibilityHint,
  blocked,
  onBlockedPress,
}: Props) {
  const { colors } = useTheme();
  const isBlocked = !!blocked && !disabled && !loading;
  const off = disabled || isBlocked;
  const small = size === 'small';

  const look = off
    ? { bg: colors.locked, fg: colors.textSub, border: colors.line, width: stroke.bold, shadow: undefined }
    : {
        primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.outline, width: stroke.bold, shadow: colors.deco },
        line: { bg: colors.surface, fg: colors.text, border: colors.text, width: stroke.bold, shadow: colors.line },
        soft: { bg: colors.primarySoft, fg: colors.primaryText, border: colors.deco, width: stroke.thin, shadow: undefined },
        danger: { bg: colors.danger, fg: colors.onPrimary, border: colors.outline, width: stroke.bold, shadow: undefined },
        text: { bg: 'transparent', fg: colors.textSub, border: 'transparent', width: 0, shadow: undefined },
      }[variant];
  const stitch = !off && variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!(off || loading), busy: !!loading }}
      disabled={(disabled || loading) && !isBlocked}
      onPress={isBlocked ? onBlockedPress : onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: small ? MIN_TOUCH : HEIGHT,
          backgroundColor: look.bg,
          borderColor: look.border,
          borderWidth: look.width,
          paddingHorizontal: variant === 'text' ? spacing.md : small ? spacing.lg : spacing.xl - 4,
        },
        look.shadow && !pressed ? hardShadow(look.shadow, shadowOffset.button) : null,
        pressed && look.shadow ? { transform: [{ translateY: shadowOffset.button / 2 }] } : null,
        style,
      ]}
    >
      {stitch && (
        <View pointerEvents="none" style={[styles.stitch, { borderColor: colors.onPrimary }]} />
      )}
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon && <Icon name={icon} size={ICON} color={look.fg} />}
          <Text style={[styles.label, { color: look.fg, fontSize: small ? fontSize.body : fontSize.button }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.button,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stitch: {
    position: 'absolute',
    top: STITCH_INSET,
    bottom: STITCH_INSET,
    left: STITCH_INSET,
    right: STITCH_INSET,
    borderRadius: radius.button - STITCH_INSET,
    borderWidth: stroke.thin,
    borderStyle: 'dashed',
  },
  label: { fontFamily: fonts.title },
});
