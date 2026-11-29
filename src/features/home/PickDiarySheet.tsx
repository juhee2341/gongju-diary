/**
 * [B1] "어디에 쓸까요?" — 오늘 안 쓴 일기장이 2개 이상일 때. 선택 → D1(오늘, 고른 감정)
 * 보조 문구: 혼자 쓰기 "나만 보는 일기" / 함께 쓰기 "{N}명이 먼저 썼어요"(0명이면 "아직 아무도 안 썼어요")
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon, ReactionIcon } from '@/components/art';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { fill, ko } from '@/copy/ko';
import type { MyDiary } from '@/features/diary/api';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

const SWATCH = 40;
const TITLE_ICON = 32;

export function pickSubtitle(d: Pick<MyDiary, 'is_shared' | 'today_count'>): string {
  if (!d.is_shared) return ko.home.pickSolo;
  return d.today_count > 0 ? fill(ko.home.pickShared, { N: d.today_count }) : ko.home.pickSharedNone;
}

type Props = { visible: boolean; diaries: MyDiary[]; onPick: (d: MyDiary) => void; onClose: () => void };

export function PickDiarySheet({ visible, diaries, onPick, onClose }: Props) {
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.titleRow}>
        <ReactionIcon reaction="crown" size={TITLE_ICON} />
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {ko.home.pickTitle}
        </Text>
      </View>
      {diaries.map((d) => (
        <Pressable
          key={d.id}
          accessibilityRole="button"
          accessibilityLabel={`${d.name}, ${pickSubtitle(d)}`}
          onPress={() => onPick(d)}
          style={({ pressed }) => [
            styles.row,
            { borderColor: colors.line, backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <View style={[styles.swatch, { backgroundColor: colors.cover[d.cover_color], borderColor: colors.outline }]} />
          <View style={styles.body}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {d.name}
            </Text>
            <Text style={[styles.sub, { color: colors.textSub }]}>{pickSubtitle(d)}</Text>
          </View>
          <Icon name="next" color={colors.text} />
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.title, fontSize: fontSize.title },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: stroke.thin,
  },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: radius.chip - 2, borderWidth: stroke.thin },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.title, fontSize: fontSize.body + 1 },
  sub: { fontSize: fontSize.caption },
});
