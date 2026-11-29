import { describe, expect, it } from 'vitest';
import { AVATAR_EMOJIS, AVATAR_EMOJI_DEFAULT } from '@/constants/avatars';
import { avatarArtOf } from './avatars';
import map from './avatar-map.json';
import { avatarBackgrounds } from './tokens';

describe('[A4] 아바타 그림 매핑', () => {
  it('24종 이모지가 모두 그림과 배경색을 가진다', () => {
    for (const e of AVATAR_EMOJIS) {
      const art = avatarArtOf(e);
      expect(map[e as keyof typeof map]).toBe(art);
      expect(avatarBackgrounds[art]).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(new Set(Object.values(map)).size).toBe(AVATAR_EMOJIS.length);
  });

  it('모르는 값·빈 값은 기본 아바타 그림', () => {
    expect(avatarArtOf(null)).toBe(avatarArtOf(AVATAR_EMOJI_DEFAULT));
    expect(avatarArtOf('🙂')).toBe(avatarArtOf(AVATAR_EMOJI_DEFAULT));
  });
});
