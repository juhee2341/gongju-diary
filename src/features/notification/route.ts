/**
 * 알림·푸시를 탭했을 때 갈 곳 — docs/spec.md '알림 종류'의 "탭하면" 열.
 * 열람 가능 여부는 도착 화면이 다시 확인한다(D2는 잠기면 C4로, 사라지면 토스트 후 뒤로).
 */
import type { Href } from 'expo-router';
import type { PushType } from '@/copy/push';

export type NotiTarget = {
  type: PushType;
  diary_id?: string | null;
  entry_id?: string | null;
};

const ENTRY_TYPES: readonly PushType[] = ['entry_created', 'comment_created', 'reaction_created'];

export function isEntryNotification(type: PushType): boolean {
  return ENTRY_TYPES.includes(type);
}

export function notificationHref(n: NotiTarget): Href | null {
  const diary = n.diary_id ?? null;
  switch (n.type) {
    case 'entry_created':
    case 'comment_created':
    case 'reaction_created':
      return n.entry_id ? { pathname: '/home/entry/[id]', params: { id: n.entry_id } } : null;
    case 'join_requested':
    case 'member_joined':
      return diary ? { pathname: '/home/diary/[id]/members', params: { id: diary } } : null;
    case 'join_approved':
    case 'member_left':
      return diary ? { pathname: '/home/diary/[id]', params: { id: diary } } : null;
    case 'owner_transferred':
    case 'owner_claim_requested':
    case 'owner_claim_rejected':
      return diary ? { pathname: '/home/diary/[id]/settings', params: { id: diary } } : null;
    case 'join_rejected':
      return '/home/requests';
    case 'member_removed':
    case 'diary_deleted':
    case 'reminder':
      return '/home';
  }
}
