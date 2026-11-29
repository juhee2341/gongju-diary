/**
 * [B1] 오늘 카드: 오늘의 질문 + 빠른 감정 5개 + 더보기 / 이번 주 7일 점 + "이번 주 N일 기록"
 * 모두 썼으면 질문·감정 자리에 "오늘 일기를 다 썼어요" + 보기. 끊김 경고·벌칙 문구는 쓰지 않는다
 */
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useState } from 'react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmotionIcon, Icon } from '@/components/art';
import { Text } from '@/components/Text';
import type { Emotion } from '@/constants/emotions';
import { DAILY_PROMPTS } from '@/constants/prompts';
import { HOME_QUICK_EMOTIONS, MIN_TOUCH, TODAY_CARD_EMOTION_SIZE, WEEK_DOT_ICON_SIZE } from '@/constants/policy';
import { emotionLabels, fill, ko } from '@/copy/ko';
import { dayOfWeek, promptIndexFor, weekDays, weekdayLabel, type LocalDate } from '@/lib/date';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';
import type { MyEntryLite } from './api';
import { latestByDate } from './memory';

type Props = {
  today: LocalDate;
  weekStart: LocalDate;
  weekEntries: MyEntryLite[];
  allDone: boolean;
  onPick: (emotion: Emotion | null) => void;
  onViewToday: () => void;
};

const DOT = 6;
const TODAY_RING = 18;
const MORE_ICON = 20;

export function TodayCard({ today, weekStart, weekEntries, allDone, onPick, onViewToday }: Props) {
  const { colors } = useTheme();
  const byDate = latestByDate(weekEntries);
  const days = weekDays(weekStart);
  const written = days.filter((d) => byDate.has(d)).length;

  return (
    <Card style={styles.card}>
      {allDone ? (
        <View style={styles.done}>
          <Text style={[styles.question, { color: colors.text }]}>{ko.home.allDone}</Text>
          <Button label={ko.home.viewToday} variant="soft" size="small" onPress={onViewToday} />
        </View>
      ) : (
        <>
          <View style={styles.qWrap}>
            <Text style={[styles.qLabel, { color: colors.textSub }]}>{ko.home.todayQuestion}</Text>
            <Text style={[styles.question, { color: colors.text }]}>{DAILY_PROMPTS[promptIndexFor(today)]}</Text>
          </View>
          <View style={styles.emotions}>
            {HOME_QUICK_EMOTIONS.map((e) => (
              <Pressable
                key={e}
                accessibilityRole="button"
                accessibilityLabel={emotionLabels[e]}
                accessibilityHint={ko.home.quickEmotionHint}
                onPress={() => onPick(e)}
                style={({ pressed }) => [styles.emotion, { opacity: pressed ? 0.6 : 1 }]}
              >
                <EmotionIcon emotion={e} size={TODAY_CARD_EMOTION_SIZE} />
                <Text style={[styles.emotionLabel, { color: colors.text }]} numberOfLines={1}>
                  {emotionLabels[e]}
                </Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ko.home.moreEmotions}
              onPress={() => onPick(null)}
              style={({ pressed }) => [styles.emotion, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={[styles.more, { borderColor: colors.deco }]}>
                <Icon name="plus" size={MORE_ICON} color={colors.primaryText} />
              </View>
              <Text style={[styles.emotionLabel, { color: colors.text }]}>{ko.home.moreEmotions}</Text>
            </Pressable>
          </View>
        </>
      )}

      <DashedRule color={colors.deco} />

      <View style={styles.week}>
        <View style={styles.days}>
          {days.map((d) => {
            const entry = byDate.get(d);
            const dow = weekdayLabel(dayOfWeek(d));
            const label = entry
              ? fill(ko.home.weekDayWritten, { 요일: dow, 감정: emotionLabels[entry.emotion] })
              : d === today
                ? fill(ko.home.weekDayToday, { 요일: dow })
                : fill(ko.home.weekDayEmpty, { 요일: dow });
            return (
              <View key={d} style={styles.day} accessible accessibilityLabel={label}>
                <Text style={[styles.dow, { color: colors.textSub }]}>{dow}</Text>
                <View style={styles.mark}>
                  {entry ? (
                    <EmotionIcon emotion={entry.emotion} size={WEEK_DOT_ICON_SIZE} />
                  ) : d === today ? (
                    <View style={[styles.ring, { borderColor: colors.primary }]} />
                  ) : (
                    <View style={[styles.dot, { backgroundColor: colors.line }]} />
                  )}
                </View>
              </View>
            );
          })}
        </View>
        <View style={styles.count}>
          <Text style={[styles.countText, { color: colors.textSub }]}>{ko.home.weekLabel}</Text>
          <Text style={[styles.countText, { color: colors.textSub }]}>{fill(ko.home.weekCount, { N: written })}</Text>
        </View>
      </View>
    </Card>
  );
}

/** 한 변 점선은 플랫폼마다 안 그려질 수 있어 SVG Line으로 — docs/design.md */
function DashedRule({ color }: { color: string }) {
  const [w, setW] = useState(0);
  return (
    <View style={styles.rule} onLayout={(e) => setW(e.nativeEvent.layout.width)} aria-hidden>
      {w > 0 && (
        <Svg width={w} height={2}>
          <Line x1={0} y1={1} x2={w} y2={1} stroke={color} strokeWidth={1} strokeDasharray="3 3" />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  qWrap: { gap: spacing.xs },
  qLabel: { fontSize: fontSize.caption },
  question: { fontFamily: fonts.title, fontSize: fontSize.title - 1 },
  done: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: MIN_TOUCH },
  emotions: { flexDirection: 'row', justifyContent: 'space-between' },
  emotion: { alignItems: 'center', gap: spacing.xs, minWidth: MIN_TOUCH, flex: 1 },
  emotionLabel: { fontSize: fontSize.caption },
  more: {
    width: TODAY_CARD_EMOTION_SIZE,
    height: TODAY_CARD_EMOTION_SIZE,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rule: { height: 2 },
  week: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  days: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: spacing.xs, flex: 1 },
  dow: { fontSize: fontSize.caption },
  mark: { height: WEEK_DOT_ICON_SIZE, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT },
  ring: { width: TODAY_RING, height: TODAY_RING, borderRadius: TODAY_RING, borderWidth: stroke.bold },
  count: { alignItems: 'flex-end' },
  countText: { fontSize: fontSize.caption },
});
