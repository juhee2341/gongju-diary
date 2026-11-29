/** 공통 바텀시트(Modal 기반): 위 가장자리 레이스, 뒤 scrim — docs/design.md '부품' */
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { Lace } from '@/components/Lace';
import { fonts, fontSize, spacing } from '@/theme/tokens';

/** 시트 위 레이스 높이 13 — docs/design.md '부품' */
const SHEET_LACE = 13;

type Props = { visible: boolean; onClose: () => void; title?: string; children: ReactNode };

export function BottomSheet({ visible, onClose, title, children }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={onClose} accessibilityRole="button" accessibilityLabel={ko.common.close} />
        <View style={{ backgroundColor: colors.scrim }}>
          <Lace direction="up" height={SHEET_LACE} />
        </View>
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.lg }]}>
          {title && (
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              {title}
            </Text>
          )}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1 },
  sheet: { padding: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  title: { fontSize: fontSize.title, fontFamily: fonts.title },
});
