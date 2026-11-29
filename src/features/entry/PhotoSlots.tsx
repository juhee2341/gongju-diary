/**
 * [D1] 사진 칸(88×88): 처음엔 추가 칸 하나("0/3"), 채우면 옆에 추가 칸(3장이면 숨김).
 * 채운 칸은 썸네일 + 우상단 X. 길게 누르면 맨 앞으로 옮긴다(드래그 정렬 대신 단순화). 업로드 실패한 칸은 danger 느낌표.
 */
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/art';
import { Text } from '@/components/Text';
import { MAX_PHOTOS, PHOTO_SLOT_SIZE } from '@/constants/policy';
import { fill, ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, radius, spacing, stroke } from '@/theme/tokens';

const REMOVE = 24;
const REMOVE_ICON = 14;
const ADD_ICON = 22;
const BADGE = 22;

export type SlotPhoto = { key: string; preview: string | null };

type Props = {
  photos: SlotPhoto[];
  failed: number[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onMoveFirst: (index: number) => void;
};

export function PhotoSlots({ photos, failed, onAdd, onRemove, onMoveFirst }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {photos.map((p, i) => (
        <Pressable
          key={p.key}
          accessibilityRole="image"
          accessibilityLabel={fill(ko.write.photoLabel, { N: i + 1 })}
          accessibilityHint={ko.write.moveFirst}
          onLongPress={() => onMoveFirst(i)}
          style={[styles.slot, { borderColor: failed.includes(i) ? colors.danger : colors.line, backgroundColor: colors.locked }]}
        >
          {p.preview && <Image source={{ uri: p.preview }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />}
          {failed.includes(i) && (
            <View style={[styles.badge, { backgroundColor: colors.danger }]}>
              <Icon name="warn" size={REMOVE_ICON} color={colors.onPrimary} />
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ko.write.removePhoto}
            onPress={() => onRemove(i)}
            hitSlop={spacing.md}
            style={[styles.remove, { backgroundColor: colors.outline }]}
          >
            <Icon name="close" size={REMOVE_ICON} color={colors.onOutline} />
          </Pressable>
        </Pressable>
      ))}
      {photos.length < MAX_PHOTOS && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${ko.write.addPhoto} ${fill(ko.write.photoCount, { N: photos.length, MAX: MAX_PHOTOS })}`}
          onPress={onAdd}
          style={({ pressed }) => [
            styles.slot,
            styles.add,
            { borderColor: colors.deco, backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Icon name="camera" size={ADD_ICON} color={colors.primaryText} />
          <Text style={[styles.count, { color: colors.textSub }]}>{fill(ko.write.photoCount, { N: photos.length, MAX: MAX_PHOTOS })}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  slot: {
    width: PHOTO_SLOT_SIZE,
    height: PHOTO_SLOT_SIZE,
    borderRadius: radius.chip,
    borderWidth: stroke.thin,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: { borderWidth: stroke.bold, borderStyle: 'dashed', gap: spacing.xs },
  count: { fontSize: fontSize.caption },
  badge: { position: 'absolute', left: spacing.xs, top: spacing.xs, width: BADGE, height: BADGE, borderRadius: BADGE, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', right: spacing.xs, top: spacing.xs, width: REMOVE, height: REMOVE, borderRadius: REMOVE, alignItems: 'center', justifyContent: 'center' },
});
