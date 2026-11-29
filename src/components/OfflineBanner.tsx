/** [공통 네트워크] 오프라인 상단 띠 배너 */
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ko } from '@/copy/ko';
import { useOnline } from '@/hooks/useOnline';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon } from '@/components/art';
import { fontSize, spacing } from '@/theme/tokens';

const ICON = 16;

export function OfflineBanner() {
  const online = useOnline();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  if (online) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.bar, { paddingTop: insets.top + spacing.xs, backgroundColor: colors.outline }]}
    >
      <View style={styles.row}>
        <Icon name="offline" size={ICON} color={colors.onOutline} />
        <Text style={[styles.text, { color: colors.onOutline }]}>{ko.common.offline}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, paddingBottom: spacing.xs, alignItems: 'center', zIndex: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  text: { fontSize: fontSize.sub },
});
