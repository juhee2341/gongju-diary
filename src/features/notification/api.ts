/** 알림 데이터 (F1, G3, 탭 배지) — docs/spec.md 'notifications', 'user_settings' */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CoverColorKey } from '@/constants/policy';
import { NOTI_PAGE } from '@/constants/policy';
import type { NotificationType } from '@/copy/ko';
import { AppError, rpc, supabase, toErrorCode } from '@/lib/supabase';

export type NotificationRow = {
  id: string;
  type: NotificationType;
  diary_id: string | null;
  entry_id: string | null;
  comment_id: string | null;
  request_id: string | null;
  actor_id: string | null;
  actor_count: number;
  snapshot: { nickname?: string; diary_name?: string; entry_date?: string; excerpt?: string; days?: number };
  read_at: string | null;
  created_at: string;
  actor_avatar_type: 'emoji' | 'photo' | null;
  actor_avatar_emoji: string | null;
  actor_avatar_path: string | null;
  diary_cover: CoverColorKey | null;
  /** 대상(일기·댓글·일기장)이 사라졌거나 더 이상 멤버가 아님 */
  gone: boolean;
  request_status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired' | null;
};

export type NotiSettings = {
  push_entry: boolean;
  push_comment: boolean;
  push_reaction: boolean;
  push_membership: boolean;
  reminder_on: boolean;
  /** 'HH:mm:ss' */
  reminder_time: string;
};

export const notiKeys = {
  list: ['notifications', 'list'] as const,
  unread: ['notifications', 'unread'] as const,
  settings: ['notifications', 'settings'] as const,
};

/** [F1] 30개씩 무한 스크롤 */
export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notiKeys.list,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      rpc<NotificationRow[]>('my_notifications', { p_before: pageParam, p_limit: NOTI_PAGE }),
    getNextPageParam: (last) => (last.length < NOTI_PAGE ? undefined : last[last.length - 1]!.created_at),
  });
}

/** [공통] 탭 배지·앱 아이콘 배지: 안 읽은 알림 수 */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: notiKeys.unread,
    enabled,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null);
      if (error) throw new AppError(toErrorCode(error));
      return count ?? 0;
    },
  });
}

export function useInvalidateNotifications() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['notifications'] });
}

export async function markRead(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new AppError(toErrorCode(error));
}

export const markAllRead = () => rpc('mark_all_read');

/** [G3] */
export function useNotiSettings() {
  return useQuery({
    queryKey: notiKeys.settings,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_settings')
        .select('push_entry, push_comment, push_reaction, push_membership, reminder_on, reminder_time')
        .maybeSingle();
      if (error) throw new AppError(toErrorCode(error));
      return data as NotiSettings | null;
    },
  });
}

/** [G3] 바꾸면 바로 저장. 실패하면 원래 값으로 되돌린다(낙관적 갱신) */
export function useUpdateNotiSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<NotiSettings>) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from('user_settings').update(patch).eq('user_id', u.user?.id ?? '');
      if (error) throw new AppError(toErrorCode(error));
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: notiKeys.settings });
      const prev = qc.getQueryData<NotiSettings | null>(notiKeys.settings);
      if (prev) qc.setQueryData(notiKeys.settings, { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(notiKeys.settings, ctx.prev);
    },
  });
}

/** masked: 앱 잠금을 켠 기기라 푸시 미리보기를 가린다(G2) */
export const registerPushToken = (token: string, platform: 'ios' | 'android', masked: boolean) =>
  rpc('register_push_token', { p_token: token, p_platform: platform, p_masked: masked });
