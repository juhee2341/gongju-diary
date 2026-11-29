/**
 * [C1] 오늘 현황 카드: 먼저 쓴 멤버 아바타 + "오늘 {N}명이 썼어요" / "내 일기를 쓰면 바로 열려요" + 자물쇠. 탭 → D1(오늘)
 * 함께 쓰기 + 내가 오늘 안 씀 + 다른 멤버 1명 이상 썼을 때만. 감정·내용은 보여주지 않는다(작성자·날짜만 쓰는 meta).
 * 차단 관계 제외는 서버 meta가 맡는다(10단계 #9에서 차단 연결)
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { hardShadow } from '@/components/Card';
import { Icon } from '@/components/art';
import { Text } from '@/components/Text';
import { CARD_AVATAR_SIZE, HOME_AVATAR_PREVIEW, MIN_TOUCH } from '@/constants/policy';
import { fill, ko } from '@/copy/ko';
import type { MyDiary } from '@/features/diary/api';
import { MemberAvatar } from '@/features/diary/MemberAvatar';
import type { LocalDate } from '@/lib/date';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, shadowOffset, spacing, stroke } from '@/theme/tokens';
import { useEntriesMeta } from './api';
import { todayWriters } from './todayStatus';

const LOCK_ICON = 20;
const AVATAR = CARD_AVATAR_SIZE + 4;

export function TodayStatusCard({ diary, today, myId, onPress }: { diary: MyDiary; today: LocalDate; myId: string; onPress: () => void }) {
  const { colors } = useTheme();
  const meta = useEntriesMeta(diary.id, today, today);
  const writers = todayWriters(diary, (meta.data ?? []).filter((r) => r.entry_date === today).map((r) => r.author_id), myId);
  if (writers.length === 0) return null;
  const title = fill(ko.diaryMain.todayStatus, { N: writers.length });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${ko.diaryMain.todayStatusHint}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.primarySoft, borderColor: colors.deco },
        hardShadow(colors.line, shadowOffset.card),
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.avatars}>
        {writers.slice(0, HOME_AVATAR_PREVIEW).map((m, i) => (
          <View key={m.user_id} style={i > 0 && styles.overlap}>
            <MemberAvatar member={m} size={AVATAR} />
          </View>
        ))}
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.hint, { color: colors.textSub }]}>{ko.diaryMain.todayStatusHint}</Text>
      </View>
      <Icon name="lock" size={LOCK_ICON} color={colors.primaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.card,
    borderWidth: stroke.thin,
  },
  avatars: { flexDirection: 'row' },
  overlap: { marginLeft: -spacing.sm },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.title, fontSize: fontSize.body + 1 },
  hint: { fontSize: fontSize.caption },
});
