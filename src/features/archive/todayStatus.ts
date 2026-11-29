/** [C1] 오늘 현황 카드 표시 판단 — screens.md C1 배치 3 */
import type { MemberPreview, MyDiary } from '@/features/diary/api';

/** 오늘 먼저 쓴 다른 멤버(멤버 목록 순서 = 아바타 순서 규칙). 카드를 보일지 판단에도 쓴다 */
export function todayWriters(diary: Pick<MyDiary, 'is_shared' | 'wrote_today' | 'members'>, authorIds: string[], myId: string): MemberPreview[] {
  if (!diary.is_shared || diary.wrote_today) return [];
  const ids = new Set(authorIds.filter((a) => a !== myId));
  return diary.members.filter((m) => ids.has(m.user_id));
}
