/**
 * [B1] 홈 (내 일기장 목록)
 * 순서: 인사 → 오늘 카드 → 대기 띠 → 일기장 카드 → 지난 오늘 → (계정 연결 안내) → 하단 버튼
 * TODO(11단계 #10) 계정 연결 안내 카드(LINK_NUDGE)는 계정 연결과 함께 붙인다
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import type { Emotion } from '@/constants/emotions';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lace } from '@/components/Lace';
import { AvatarView } from '@/components/AvatarView';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { SheetRow } from '@/components/SheetRow';
import { useToast } from '@/components/Toast';
import { HOME_AVATAR_SIZE, HOME_SEARCH_THRESHOLD, MIN_TOUCH } from '@/constants/policy';
import { errorCopy, fill, ko } from '@/copy/ko';
import { useMyDiaries, useSetMemberFlags, type MyDiary } from '@/features/diary/api';
import { useMyJoinRequests } from '@/features/sharing/api';
import { DiaryCard } from '@/features/diary/DiaryCard';
import { useMemory, useMyWeekEntries } from '@/features/home/api';
import { MemoryCard } from '@/features/home/MemoryCard';
import { PickDiarySheet } from '@/features/home/PickDiarySheet';
import { TodayCard } from '@/features/home/TodayCard';
import { useAvatarUri, useMyProfile } from '@/features/profile/useMyProfile';
import { useMyUserId } from '@/hooks/useMyUserId';
import { useOnline } from '@/hooks/useOnline';
import { useToday } from '@/hooks/useToday';
import { formatListDate, startOfWeek } from '@/lib/date';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, Symbol } from '@/components/art';
import { fontSize, radius, spacing, stroke } from '@/theme/tokens';

/** [B1] 빈 상태 일기장 심볼 크기 */
const EMPTY_ART = 120;
const BAND_ICON = 20;

export default function Home() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const online = useOnline();
  const today = useToday();
  const userId = useMyUserId();
  const profile = useMyProfile();
  const avatarUri = useAvatarUri(profile.data?.avatar_type === 'photo' ? profile.data.avatar_path : null);
  const diaries = useMyDiaries();
  const flags = useSetMemberFlags();
  const myRequests = useMyJoinRequests();
  const pendingCount = (myRequests.data ?? []).filter((r) => r.status === 'pending').length;

  const weekStart = startOfWeek(today, (profile.data?.week_start ?? 1) as 0 | 1);
  const week = useMyWeekEntries(userId, weekStart);
  const memory = useMemory(userId, today);

  const [menuFor, setMenuFor] = useState<MyDiary | null>(null);
  const [pickFor, setPickFor] = useState<{ emotion: Emotion | null } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const all = diaries.data ?? [];
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter((d) => d.name.toLowerCase().includes(q)) : all;
  }, [all, query]);
  const showSearch = all.length >= HOME_SEARCH_THRESHOLD;
  const hasShared = all.some((d) => d.is_shared);

  const unwritten = all.filter((d) => !d.wrote_today);

  const write = (diaryId: string, emotion: Emotion | null) =>
    router.push({ pathname: '/entry/write', params: emotion ? { diaryId, emotion } : { diaryId } });

  /** 오늘 카드 감정·더보기: 안 쓴 일기장이 1개면 바로 D1, 2개 이상이면 "어디에 쓸까요?" */
  const pickEmotion = (emotion: Emotion | null) => {
    if (unwritten.length === 1) write(unwritten[0]!.id, emotion);
    else if (unwritten.length > 1) setPickFor({ emotion });
  };

  /** 모두 썼을 때 "보기": 오늘 마지막으로 저장한 일기의 C4(오늘) */
  const viewToday = () => {
    const mine = (week.data ?? []).filter((e) => e.entry_date === today).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
    const diaryId = mine[0]?.diary_id ?? all.find((d) => d.wrote_today)?.id;
    if (diaryId) router.push({ pathname: '/home/diary/[id]/day/[date]', params: { id: diaryId, date: today } });
  };

  const openDiary = (d: MyDiary) => router.push({ pathname: '/home/diary/[id]', params: { id: d.id } });
  const goJoin = () => (online ? router.push('/join') : toast(ko.common.offline));
  const goCreate = () => (online ? router.push('/diary/new') : toast(ko.common.offline));

  const togglePin = async (d: MyDiary) => {
    setMenuFor(null);
    if (!userId) return;
    try {
      await flags.mutateAsync({ diaryId: d.id, userId, pinned: !d.pinned });
    } catch (e) {
      toast(errorCopy[e instanceof AppError ? e.code : 'network']);
    }
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={[styles.greeting, { color: colors.text }]} accessibilityRole="header" numberOfLines={1}>
          {profile.data ? fill(ko.home.greeting, { 닉네임: profile.data.nickname }) : ko.appName}
        </Text>
        <Text style={[styles.date, { color: colors.textSub }]}>{formatListDate(today, today)}</Text>
      </View>
      {showSearch && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ko.home.search}
          onPress={() => setSearchOpen((v) => !v)}
          style={styles.iconBtn}
        >
          <Icon name="search" />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ko.home.profileButton}
        onPress={() => router.navigate('/settings')}
        style={styles.iconBtn}
      >
        <AvatarView size={HOME_AVATAR_SIZE} emoji={profile.data?.avatar_emoji} photoUri={avatarUri} />
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={[]}>
      <View style={{ backgroundColor: colors.surface, paddingTop: insets.top }}>{header}</View>
      <Lace />
      {showSearch && searchOpen && (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={ko.home.searchPlaceholder}
          placeholderTextColor={colors.textSub}
          accessibilityLabel={ko.home.search}
          style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.line, color: colors.text }]}
          autoFocus
        />
      )}

      <FlatList
        data={list}
        keyExtractor={(d) => d.id}
        contentContainerStyle={[styles.list, list.length === 0 && styles.listEmpty]}
        refreshControl={
          <RefreshControl
            refreshing={diaries.isRefetching}
            onRefresh={() => {
              void diaries.refetch();
              void myRequests.refetch();
            }}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          all.length > 0 || pendingCount > 0 ? (
            <View style={styles.headerList}>
              {all.length > 0 && (
                <TodayCard
                  today={today}
                  weekStart={weekStart}
                  weekEntries={week.data ?? []}
                  allDone={unwritten.length === 0}
                  onPick={pickEmotion}
                  onViewToday={viewToday}
                />
              )}
              {pendingCount > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/home/requests')}
                  style={[styles.band, { borderColor: colors.deco, backgroundColor: colors.surface }]}
                >
                  <Icon name="clock" size={BAND_ICON} color={colors.text} />
                  <Text style={[styles.bandText, { color: colors.text }]}>{fill(ko.requests.band, { N: pendingCount })}</Text>
                  <Icon name="next" size={BAND_ICON} color={colors.text} />
                </Pressable>
              )}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <DiaryCard
            diary={item}
            onPress={() => openDiary(item)}
            onLongPress={() => setMenuFor(item)}
            onRibbonPress={() => router.push({ pathname: '/entry/write', params: { diaryId: item.id } })}
          />
        )}
        ListEmptyComponent={
          diaries.isLoading ? (
            <View style={styles.skeletonWrap}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.skeleton, { backgroundColor: colors.locked }]} />
              ))}
            </View>
          ) : diaries.isError && !diaries.data ? (
            <View style={styles.empty}>
              <Text style={{ color: colors.textSub }}>{errorCopy.network}</Text>
              <Button label={ko.common.retry} variant="soft" onPress={() => void diaries.refetch()} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Symbol size={EMPTY_ART} />
              <Text style={[styles.emptyText, { color: colors.textSub }]}>{ko.home.empty}</Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {memory.data && (
              <MemoryCard
                memory={memory.data}
                today={today}
                onPress={() => router.push({ pathname: '/home/entry/[id]', params: { id: memory.data!.entry.id } })}
              />
            )}
            {all.length > 0 && !hasShared && (
            <View style={[styles.together, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.togetherTitle, { color: colors.text }]}>{ko.home.togetherTitle}</Text>
              <View style={styles.row}>
                <Button label={ko.home.togetherCreate} style={styles.flex} onPress={goCreate} />
                <Button label={ko.home.togetherJoin} variant="soft" style={styles.flex} onPress={goJoin} />
              </View>
            </View>
            )}
          </View>
        }
      />

      {/* 하단 버튼: 일기장이 있으면 작은 버튼(만들기 soft), 0개일 때만 큰 버튼(만들기 primary) */}
      <View style={[styles.bottom, { backgroundColor: colors.background }]}>
        <Button
          label={ko.home.create}
          icon="plus"
          variant={all.length > 0 ? 'soft' : 'primary'}
          size={all.length > 0 ? 'small' : 'regular'}
          style={styles.flex}
          onPress={goCreate}
          blocked={!online}
          onBlockedPress={() => toast(ko.common.offline)}
        />
        <Button label={ko.home.join} variant="line" size={all.length > 0 ? 'small' : 'regular'} style={styles.flex} onPress={goJoin} />
      </View>

      <PickDiarySheet
        visible={!!pickFor}
        diaries={unwritten}
        onClose={() => setPickFor(null)}
        onPick={(d) => {
          const emotion = pickFor?.emotion ?? null;
          setPickFor(null);
          write(d.id, emotion);
        }}
      />

      <BottomSheet visible={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor?.name}>
        {menuFor && (
          <>
            <SheetRow label={menuFor.pinned ? ko.home.unpin : ko.home.pin} onPress={() => void togglePin(menuFor)} />
            <SheetRow
              label={ko.home.openSettings}
              onPress={() => {
                const id = menuFor.id;
                setMenuFor(null);
                router.push({ pathname: '/home/diary/[id]/settings', params: { id } });
              }}
            />
          </>
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerList: { gap: spacing.md, marginBottom: spacing.xs },
  footer: { gap: spacing.md, marginTop: spacing.xs },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    minHeight: MIN_TOUCH,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    borderStyle: 'dashed',
  },
  bandText: { flex: 1, fontSize: fontSize.body },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.md, gap: spacing.sm },
  headerText: { flex: 1 },
  greeting: { fontSize: fontSize.title + 2, fontWeight: '800' },
  date: { fontSize: fontSize.body, marginTop: spacing.xs },
  iconBtn: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  search: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: spacing.lg,
    minHeight: MIN_TOUCH,
    fontSize: fontSize.body,
  },
  list: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  listEmpty: { flexGrow: 1 },
  skeletonWrap: { gap: spacing.md },
  skeleton: { height: 96, borderRadius: radius.card },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  emptyText: { fontSize: fontSize.body },
  together: { borderRadius: radius.card, padding: spacing.lg, gap: spacing.md },
  togetherTitle: { fontSize: fontSize.body + 1, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  bottom: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
});
