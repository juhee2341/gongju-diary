/** 처리 중 전체 덮개(E3 "정리하는 중", 계정 삭제). 뒤로 가기·탭을 막는다 */
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, spacing } from '@/theme/tokens';

export function BusyOverlay({ visible, label }: { visible: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => undefined}>
      <View style={[styles.root, { backgroundColor: colors.scrim }]}>
        <Card style={styles.card}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.label, { color: colors.text }]} accessibilityLiveRegion="polite">
            {label}
          </Text>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { fontFamily: fonts.title, fontSize: fontSize.body },
});
