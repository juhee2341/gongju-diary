/**
 * 원형 아바타: 사진 또는 아바타 그림(avatar_emoji → avatar-map.json), 1.5 outline 테두리.
 * 탈퇴·미작성은 흐림 + 흑백 — docs/design.md '부품'
 */
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { avatarArt } from '@/components/art/registry';
import { ko, fill } from '@/copy/ko';
import { avatarArtOf } from '@/theme/avatars';
import { useTheme } from '@/theme/ThemeProvider';
import { avatarBackgrounds, stroke } from '@/theme/tokens';

type Props = { size: number; emoji?: string | null; photoUri?: string | null; faded?: boolean };

const ART_RATIO = 0.78;
const FADED_OPACITY = 0.45;

export function AvatarView({ size, emoji, photoUri, faded }: Props) {
  const { colors } = useTheme();
  const art = avatarArtOf(emoji);
  const Art = avatarArt[art];
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={fill(ko.profile.avatarLabel, { E: ko.avatarNames[art] })}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: colors.outline,
          backgroundColor: avatarBackgrounds[art],
          opacity: faded ? FADED_OPACITY : 1,
          filter: faded ? 'grayscale(1)' : undefined,
        },
      ]}
    >
      {photoUri ? (
        <Image source={{ uri: photoUri }} style={{ width: size, height: size }} contentFit="cover" cachePolicy="disk" />
      ) : (
        <Art width={size * ART_RATIO} height={size * ART_RATIO} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: stroke.thin },
});
