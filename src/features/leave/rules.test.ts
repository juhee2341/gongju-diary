import { describe, expect, it } from 'vitest';
import { nameMatches, needsChoice, toOwnerChoices } from './rules';

describe('[E3] 일기장 삭제 확인', () => {
  it('이름이 정확히 같을 때만', () => {
    expect(nameMatches('딸기 클럽', '딸기 클럽')).toBe(true);
    expect(nameMatches('딸기클럽', '딸기 클럽')).toBe(false);
    expect(nameMatches('딸기 클럽 ', '딸기 클럽')).toBe(false);
  });
});

describe('[G4] 계정 삭제 전 주인 일기장 선택 — T22', () => {
  const d = (id: string) => ({ id, members: [{ user_id: 'me' }, { user_id: 'a' }] });
  it('다른 멤버가 있는 내 함께 쓰기 일기장만 고른다', () => {
    expect(needsChoice({ role: 'owner', is_shared: true, member_count: 2 })).toBe(true);
    expect(needsChoice({ role: 'owner', is_shared: true, member_count: 1 })).toBe(false);
    expect(needsChoice({ role: 'owner', is_shared: false, member_count: 1 })).toBe(false);
    expect(needsChoice({ role: 'member', is_shared: true, member_count: 3 })).toBe(false);
  });
  it('모두 골라야 하고, 맡길 멤버가 나갔으면 다시 골라야 한다', () => {
    expect(toOwnerChoices([], {})).toEqual({});
    expect(toOwnerChoices([d('x'), d('y')], { x: { action: 'delete', to: null } })).toBeNull();
    expect(toOwnerChoices([d('x')], { x: { action: 'transfer', to: null } })).toBeNull();
    expect(toOwnerChoices([d('x')], { x: { action: 'transfer', to: 'gone' } })).toBeNull();
    expect(
      toOwnerChoices([d('x'), d('y')], { x: { action: 'delete', to: null }, y: { action: 'transfer', to: 'a' } }),
    ).toEqual({ x: null, y: 'a' });
  });
});
