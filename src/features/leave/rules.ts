/** [E3][G4] 버튼 활성 조건 */
import type { MyDiary } from '@/features/diary/api';
import type { OwnerChoices } from './api';

/** 삭제 확인: 입력한 이름이 정확히 같을 때만 */
export const nameMatches = (input: string, name: string) => input === name;

/** [G4] 맡기기·삭제를 골라야 하는 일기장: 내가 주인이고 다른 멤버가 있는 함께 쓰기 */
export const needsChoice = (d: Pick<MyDiary, 'role' | 'is_shared' | 'member_count'>) =>
  d.role === 'owner' && d.is_shared && d.member_count > 1;

export type Choice = { action: 'transfer' | 'delete'; to: string | null };

/** 모두 골랐으면 서버에 보낼 값, 아니면 null. 맡길 멤버가 그 사이 나갔으면 다시 골라야 한다 */
export function toOwnerChoices(
  diaries: ReadonlyArray<Pick<MyDiary, 'id'> & { members: ReadonlyArray<{ user_id: string }> }>,
  choices: Readonly<Record<string, Choice | undefined>>,
): OwnerChoices | null {
  const out: OwnerChoices = {};
  for (const d of diaries) {
    const c = choices[d.id];
    if (!c) return null;
    if (c.action === 'delete') out[d.id] = null;
    else if (c.to && d.members.some((m) => m.user_id === c.to)) out[d.id] = c.to;
    else return null;
  }
  return out;
}
