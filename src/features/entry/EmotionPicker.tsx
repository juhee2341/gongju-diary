/**
 * [D1] 감정 10종 5열 × 2줄(아이콘 + 라벨, 선택 시 primarySoft 배경 + primary 테두리) — 선택 시 가벼운 진동.
 * 큰 글꼴에서도 라벨이 잘리지 않게 줄 높이는 최소 높이만 둔다(docs/design.md)
 */
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';
import { EmotionIcon } from '@/components/art';
import { Text } from '@/components/Text';
import { EMOTIONS, type Emotion } from '@/constants/emotions';
import { MIN_TOUCH, WRITE_EMOTION_COLUMNS } from '@/constants/policy';
import { emotionLabels } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, radius, spacing, stroke } from '@/theme/tokens';

const ICON = 34;

export function EmotionPicker({ value, onChange }: { value: Emotion | null; onChange: (e: Emotion) => void }) {
  const { colors } = useTheme();
  const rows = Array.from({ length: Math.ceil(EMOTIONS.length / WRITE_EMOTION_COLUMNS) }, (_, r) =>
    EMOTIONS.slice(r * WRITE_EMOTION_COLUMNS, (r + 1) * WRITE_EMOTION_COLUMNS),
  );
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((e) => {
            const on = value === e;
            return (
              <Pressable
                key={e}
                accessibilityRole="radio"
                accessibilityLabel={emotionLabels[e]}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  onChange(e);
                }}
                style={[
                  styles.item,
                  {
                    backgroundColor: on ? colors.primarySoft : colors.surface,
                    borderColor: on ? colors.primary : colors.surface,
                  },
                ]}
              >
                <EmotionIcon emotion={e} size={ICON} />
                <Text style={[styles.label, { color: on ? colors.primaryText : colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                  {emotionLabels[e]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  item: {
    flex: 1,
    minHeight: MIN_TOUCH + spacing.xl,
    borderRadius: radius.card,
    borderWidth: stroke.bold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
    gap: 2,
  },
  label: { fontSize: fontSize.caption },
});
