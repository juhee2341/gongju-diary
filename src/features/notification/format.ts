/** [F1] 알림 행 → 문구. 푸시(send_push)와 같은 문구 표를 쓴다(src/copy/push.ts) */
import { NOTI_EXCERPT_CHARS } from '@/constants/policy';
import { notificationText } from '@/copy/ko';
import { formatMonthDay } from '@/lib/date';
import { clampGraphemes } from '@/lib/text';
import type { NotificationRow } from './api';

export function notificationLine(n: Pick<NotificationRow, 'type' | 'snapshot' | 'actor_count'>): string {
  const s = n.snapshot ?? {};
  return notificationText(n.type, {
    nickname: s.nickname,
    diary: s.diary_name,
    date: s.entry_date ? formatMonthDay(s.entry_date) : '',
    excerpt: clampGraphemes(s.excerpt ?? '', NOTI_EXCERPT_CHARS).value,
    others: Math.max(0, n.actor_count - 1),
    days: s.days,
  });
}
