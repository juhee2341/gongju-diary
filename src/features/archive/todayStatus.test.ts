import { describe, expect, it } from 'vitest';
import type { MemberPreview } from '@/features/diary/api';
import { todayWriters } from './todayStatus';

const m = (user_id: string): MemberPreview => ({
  user_id,
  nickname: user_id,
  avatar_type: 'emoji',
  avatar_emoji: '👑',
  avatar_path: null,
  role: 'member',
  joined_date: '2026-11-01',
});
const members = [m('me'), m('a'), m('b'), m('c')];

describe('[C1] 오늘 현황 카드 — T30', () => {
  it('함께 쓰기·내가 안 씀·다른 멤버가 썼으면 쓴 멤버만(나 제외)', () => {
    const w = todayWriters({ is_shared: true, wrote_today: false, members }, ['a', 'c', 'me'], 'me');
    expect(w.map((x) => x.user_id)).toEqual(['a', 'c']);
  });
  it('내가 썼거나 혼자 쓰기면 숨김', () => {
    expect(todayWriters({ is_shared: true, wrote_today: true, members }, ['a'], 'me')).toEqual([]);
    expect(todayWriters({ is_shared: false, wrote_today: false, members }, ['a'], 'me')).toEqual([]);
  });
  it('아무도 안 썼으면 숨김, 멤버 목록에 없는 작성자(차단·탈퇴)는 세지 않음', () => {
    expect(todayWriters({ is_shared: true, wrote_today: false, members }, [], 'me')).toEqual([]);
    expect(todayWriters({ is_shared: true, wrote_today: false, members }, ['x'], 'me')).toEqual([]);
  });
});
