/** [B1] 지난 오늘 카드: "1년 전 오늘"/"한 달 전 오늘" + 날짜 · "나만 보여요", 사진 썸네일, 감정, 본문 2줄. 탭 → D2 */
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/Card';
import { EmotionIcon, ReactionIcon } from '@/components/art';
import { Text } from '@/components/Text';
import { MEMORY_CARD_LINES, MEMORY_THUMB_SIZE } from '@/constants/policy';
import { emotionLabels, ko } from '@/copy/ko';
import { usePhotoUrls } from '@/features/entry/api';
import { formatListDate, type LocalDate } from '@/lib/date';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, lineHeightRatio, radius, spacing, stroke } from '@/theme/tokens';
import type { Memory } from './memory';

const TITLE_ICON = 26;
const EMO_ICON = 18;

export function MemoryCard({ memory, today, onPress }: { memory: Memory; today: LocalDate; onPress: () => void }) {
  const { colors } = useTheme();
  const { entry, offset } = memory;
  const thumbs = usePhotoUrls(entry.photo_paths.slice(0, 1), true);
  const thumb = thumbs.data?.[0];
  const title = offset.unit === 'year' ? ko.home.memoryYear : ko.home.memoryMonth;
  const meta = `${formatListDate(entry.entry_date, today)} · ${ko.home.memoryPrivate}`;

  return (
    <Card onPress={onPress} accessibilityLabel={`${title}, ${meta}, ${emotionLabels[entry.emotion]}. ${entry.content}`} style={styles.card}>
      <View style={styles.head}>
        <ReactionIcon reaction="heart" size={TITLE_ICON} />
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.meta, { color: colors.textSub }]}>{meta}</Text>
      </View>
      <View style={styles.body}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={[styles.thumb, { borderColor: colors.line, backgroundColor: colors.locked }]} contentFit="cover" cachePolicy="disk" />
        ) : null}
        <View style={styles.text}>
          <View style={styles.emo}>
            <EmotionIcon emotion={entry.emotion} size={EMO_ICON} />
            <Text style={[styles.emoLabel, { color: colors.textSub }]}>{emotionLabels[entry.emotion]}</Text>
          </View>
          {entry.content ? (
            <Text style={[styles.content, { color: colors.text }]} numberOfLines={MEMORY_CARD_LINES}>
              {entry.content}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.title, fontSize: fontSize.body + 2, flex: 1 },
  meta: { fontSize: fontSize.caption },
  body: { flexDirection: 'row', gap: spacing.md },
  thumb: { width: MEMORY_THUMB_SIZE, height: MEMORY_THUMB_SIZE, borderRadius: radius.chip, borderWidth: stroke.thin },
  text: { flex: 1, gap: spacing.xs },
  emo: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  emoLabel: { fontSize: fontSize.caption },
  content: { fontSize: fontSize.body, lineHeight: fontSize.body * lineHeightRatio },
});
