/**
 * [A4] DB의 avatar_emoji 값은 그대로 두고 그림만 고른다 — docs/design.md '색'.
 * 매핑은 design/assets/theme/avatar-map.json을 옮긴 src/theme/avatar-map.json.
 */
import { AVATAR_EMOJI_DEFAULT } from '@/constants/avatars';
import type { avatarArt } from '@/components/art/registry';
import map from './avatar-map.json';

export type AvatarArt = keyof typeof avatarArt;

const table = map as Record<string, AvatarArt>;

/** 알 수 없는 값(옛 데이터 등)은 기본 아바타 그림 */
export function avatarArtOf(emoji: string | null | undefined): AvatarArt {
  return table[emoji ?? AVATAR_EMOJI_DEFAULT] ?? table[AVATAR_EMOJI_DEFAULT]!;
}
