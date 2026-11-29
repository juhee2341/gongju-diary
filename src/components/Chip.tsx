/** 칩: 높이 약 22, 12px. soft / accent / line / primary / locked — docs/design.md '부품' */
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { Icon, type IconName } from '@/components/art';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, radius, spacing, stroke } from '@/theme/tokens';

export type ChipVariant = 'soft' | 'accent' | 'line' | 'primary' | 'locked';

const ICON = 12;
const MIN_HEIGHT = 22;

export function Chip({ label, variant = 'soft', icon, style }: { label: string; variant?: ChipVariant; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const look = {
    soft: { bg: colors.primarySoft, fg: colors.primaryText, border: colors.primarySoft },
    accent: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    line: { bg: colors.surface, fg: colors.textSub, border: colors.line },
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
    locked: { bg: colors.locked, fg: colors.textSub, border: colors.locked },
  }[variant];
  return (
    <View
      style={[{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing.xs,
        minHeight: MIN_HEIGHT,
        paddingHorizontal: spacing.sm + 2,
        borderRadius: radius.full,
        borderWidth: stroke.thin,
        backgroundColor: look.bg,
        borderColor: look.border,
      }, style]}
    >
      {icon && <Icon name={icon} size={ICON} color={look.fg} />}
      <Text style={{ fontSize: fontSize.caption, color: look.fg }}>{label}</Text>
    </View>
  );
}
