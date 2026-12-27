import { describe, expect, it } from 'vitest';
import { notificationLine } from './format';
import { notificationHref } from './route';

describe('[F1] 알림 문구', () => {
  it('spec 알림 종류 표의 문구', () => {
    const snap = { nickname: '공주', diary_name: '딸기 클럽', entry_date: '2026-11-19' };
    expect(notificationLine({ type: 'entry_created', snapshot: snap, actor_count: 1 })).toBe(
      '공주님이 11월 19일 일기를 썼어요 · 딸기 클럽',
    );
    expect(notificationLine({ type: 'reaction_created', snapshot: snap, actor_count: 1 })).toBe('공주님이 일기에 반응했어요');
    expect(notificationLine({ type: 'reaction_created', snapshot: snap, actor_count: 3 })).toBe(
      '공주님 외 2명이 일기에 반응했어요',
    );
    expect(notificationLine({ type: 'join_approved', snapshot: snap, actor_count: 1 })).toBe('딸기 클럽에 들어왔어요!');
  });
  it('댓글은 앞 20자(grapheme), 닉네임 없으면 떠난 공주', () => {
    const excerpt = '👩‍👩‍👧'.repeat(25);
    const line = notificationLine({ type: 'comment_created', snapshot: { excerpt }, actor_count: 1 });
    expect(line).toBe(`떠난 공주님이 댓글을 남겼어요: ${'👩‍👩‍👧'.repeat(20)}`);
  });
});

describe('[F1] 탭하면 갈 곳', () => {
  it('종류별 화면', () => {
    expect(notificationHref({ type: 'entry_created', entry_id: 'e' })).toEqual({ pathname: '/home/entry/[id]', params: { id: 'e' } });
    expect(notificationHref({ type: 'join_requested', diary_id: 'd' })).toEqual({
      pathname: '/home/diary/[id]/members',
      params: { id: 'd' },
    });
    expect(notificationHref({ type: 'join_approved', diary_id: 'd' })).toEqual({ pathname: '/home/diary/[id]', params: { id: 'd' } });
    expect(notificationHref({ type: 'join_rejected' })).toBe('/home/requests');
    expect(notificationHref({ type: 'member_removed' })).toBe('/home');
    expect(notificationHref({ type: 'reminder' })).toBe('/home');
    expect(notificationHref({ type: 'comment_created', entry_id: null })).toBeNull();
  });
});

describe('[공통] 알림 권한 요청 시점', async () => {
  const { shouldAskPermission } = await import('./permissionRule');
  const now = new Date('2026-12-27T12:00:00Z');
  it('처음엔 묻고, 나중에면 7일 뒤 한 번 더, 좋아요면 다시 묻지 않음', () => {
    expect(shouldAskPermission(null, now)).toBe(true);
    expect(shouldAskPermission({ count: 1, answer: 'later', lastAskedAt: '2026-12-21T12:00:00Z' }, now)).toBe(false);
    expect(shouldAskPermission({ count: 1, answer: 'later', lastAskedAt: '2026-12-20T12:00:00Z' }, now)).toBe(true);
    expect(shouldAskPermission({ count: 2, answer: 'later', lastAskedAt: '2026-11-01T12:00:00Z' }, now)).toBe(false);
    expect(shouldAskPermission({ count: 1, answer: 'yes', lastAskedAt: '2026-11-01T12:00:00Z' }, now)).toBe(false);
  });
});
