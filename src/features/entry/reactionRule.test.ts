import { describe, expect, it } from 'vitest';
import { nextReaction } from './reactionRule';

describe('[C4·D2] 리액션 추가·교체·취소 — T31', () => {
  it('없으면 추가, 다르면 교체, 같으면 취소', () => {
    expect(nextReaction(null, 'heart')).toBe('heart');
    expect(nextReaction('heart', 'crown')).toBe('crown');
    expect(nextReaction('crown', 'crown')).toBeNull();
  });
});
