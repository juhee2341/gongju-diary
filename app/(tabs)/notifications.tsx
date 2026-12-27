/** [F1] 알림 — screens.md 'F1 알림', 시안 design/screens/F1-Notifications.png */
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart } from '@/components/art';
import { AvatarView } from '@/components/AvatarView';
import { Button } from '@/components/Button';
import { Lace } from '@/components/Lace';
import { Text } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { MIN_TOUCH, NOTI_PAGE } from '@/constants/policy';
import { errorCopy, ko } from '@/copy/ko';
import { useMyProfile, useAvatarUri } from '@/features/profile/useMyProfile';
import {
  markAllRead,
  markRead,
  useInvalidateNotifications,
  useNotifications,
  type NotificationRow,
} from '@/features/notification/api';
import { notificationLine } from '@/features/notification/format';
import { isEntryNotification, notificationHref } from '@/features/notification/route';
import { decideRequest, useInvalidateSharing } from '@/features/sharing/api';
import { useOnline } from '@/hooks/useOnline';
import { formatTime, notificationGroup, type NotificationGroup } from '@/lib/date';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

const AVATAR = 40;
const DOT = 8;
const GROUP_HEART = 12;
const GONE_OPACITY = 0.5;
const GROUP_ORDER: NotificationGroup[] = ['today', 'yesterday', 'week', 'earlier'];

export default function Notifications() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const list = useNotifications();
  const invalidate = useInvalidateNotifications();
  const invalidateSharing = useInvalidateSharing();
  const weekStart = useMyProfile().data?.week_start ?? 1;
  const [busy, setBusy] = useState<string | null>(null);

  const rows = useMemo(() => list.data?.pages.flat() ?? [], [list.data]);
  const sections = useMemo(() => {
    const by = new Map<NotificationGroup, NotificationRow[]>();
    for (const n of rows) {
      const g = notificationGroup(n.created_at, weekStart);
      by.set(g, [...(by.get(g) ?? []), n]);
    }
    return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({ key: g, title: ko.notifications.groups[g], data: by.get(g)! }));
  }, [rows, weekStart]);
  const hasUnread = rows.some((n) => !n.read_at);

  const fail = (e: unknown) => toast(errorCopy[e instanceof AppError ? e.code : 'network']);

  const open = (n: NotificationRow) => {
    if (!n.read_at) void markRead(n.id).then(invalidate, () => undefined);
    if (n.gone) return toast(isEntryNotification(n.type) ? ko.notifications.goneEntry : ko.notifications.goneDiary);
    const href = notificationHref(n);
    if (href) router.push(href);
  };

  const readAll = async () => {
    if (!online) return toast(ko.common.offline);
    try {
      await markAllRead();
      await invalidate();
    } catch (e) {
      fail(e);
    }
  };

  const decide = async (n: NotificationRow, approve: boolean) => {
    if (!online) return toast(ko.common.offline);
    if (!n.request_id) return;
    setBusy(n.id);
    try {
      await decideRequest(n.request_id, approve);
      if (!n.read_at) await markRead(n.id).catch(() => undefined);
    } catch (e) {
      fail(e); // 이미 처리됨: "이미 처리된 요청이에요"(request_closed)
    } finally {
      setBusy(null);
      void invalidate();
      void invalidateSharing();
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={{ backgroundColor: colors.surface, paddingTop: insets.top }}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {ko.notifications.title}
          </Text>
          {hasUnread && (
            <Pressable accessibilityRole="button" onPress={() => void readAll()} style={styles.readAll}>
              <Text style={[styles.readAllText, { color: colors.primaryText }]}>{ko.notifications.markAllRead}</Text>
            </Pressable>
          )}
        </View>
      </View>
      <Lace />
      <SectionList
        sections={sections}
        keyExtractor={(n) => n.id}
        stickySectionHeadersEnabled={false}
        initialNumToRender={NOTI_PAGE}
        contentContainerStyle={[styles.list, rows.length === 0 && styles.listEmpty]}
        refreshControl={
          <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.primary} />
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        renderSectionHeader={({ section }) => (
          <View style={styles.group}>
            <Heart size={GROUP_HEART} color={colors.deco} stroke={colors.outline} />
            <Text style={[styles.groupText, { color: colors.textSub }]}>{section.title}</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <NotificationItem
            n={item}
            busy={busy === item.id}
            onPress={() => open(item)}
            onDecide={(approve) => void decide(item, approve)}
          />
        )}
        ListEmptyComponent={
          list.isLoading ? undefined : (
            <Text style={[styles.empty, { color: colors.textSub }]}>{ko.notifications.empty}</Text>
          )
        }
      />
    </View>
  );
}

function NotificationItem({
  n,
  busy,
  onPress,
  onDecide,
}: {
  n: NotificationRow;
  busy: boolean;
  onPress: () => void;
  onDecide: (approve: boolean) => void;
}) {
  const { colors } = useTheme();
  const unread = !n.read_at;
  const photo = useAvatarUri(n.actor_avatar_type === 'photo' ? n.actor_avatar_path : null);
  const line = notificationLine(n);
  // 행동한 사람 아바타, 없으면(일기장 단위 알림) 일기장 커버 색 원
  const showCover = !n.actor_id || ['join_approved', 'join_rejected', 'member_removed', 'diary_deleted', 'owner_transferred'].includes(n.type);
  const showDecide = n.type === 'join_requested' && n.request_status === 'pending' && !n.gone;

  // 승인·거절 버튼은 탭 영역(Pressable) 밖에 형제로 둔다: 웹 <button> 중첩 방지, 버튼 탭이 항목 탭으로 번지지 않게
  return (
    <View
      style={[
        styles.item,
        { backgroundColor: unread ? colors.primarySoft : colors.surface, borderColor: colors.line },
        n.gone && { opacity: GONE_OPACITY },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? `${ko.notifications.unreadLabel}, ${line}` : line}
        onPress={onPress}
        style={styles.itemMain}
      >
        <View style={[styles.dot, unread && { backgroundColor: colors.primary }]} />
        {showCover ? (
          <View
            style={[
              styles.cover,
              { backgroundColor: n.diary_cover ? colors.cover[n.diary_cover] : colors.locked, borderColor: colors.outline },
            ]}
          />
        ) : (
          <AvatarView size={AVATAR} emoji={n.actor_avatar_emoji} photoUri={photo} faded={!n.actor_avatar_emoji} />
        )}
        <View style={styles.body}>
          <Text style={[styles.line, { color: colors.text }]}>{line}</Text>
          <Text style={[styles.time, { color: colors.textSub }]}>{formatTime(n.created_at)}</Text>
        </View>
      </Pressable>
      {showDecide && (
        <View style={styles.actions}>
          <Button label={ko.notifications.reject} variant="line" size="small" disabled={busy} onPress={() => onDecide(false)} />
          <Button label={ko.notifications.approve} size="small" loading={busy} onPress={() => onDecide(true)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.xl - 4, paddingRight: spacing.md, paddingTop: spacing.md, paddingBottom: 6 },
  title: { flex: 1, fontFamily: fonts.title, fontSize: fontSize.heading },
  readAll: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.sm },
  readAllText: { fontSize: fontSize.body },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  listEmpty: { flexGrow: 1, justifyContent: 'center' },
  group: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs, paddingTop: spacing.sm, paddingBottom: 2 },
  groupText: { fontFamily: fonts.title, fontSize: fontSize.body },
  item: {
    paddingVertical: 9,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radius.card,
    borderWidth: stroke.thin,
    marginBottom: 7,
  },
  itemMain: { flexDirection: 'row', gap: spacing.sm },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: (AVATAR - DOT) / 2 },
  cover: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, borderWidth: stroke.thin },
  body: { flex: 1, minWidth: 0, gap: 2 },
  line: { fontSize: fontSize.body - 1 },
  time: { fontSize: fontSize.caption - 1 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: 6 + 2, marginLeft: DOT + AVATAR + spacing.sm * 2 },
  empty: { textAlign: 'center', fontSize: fontSize.body },
});
