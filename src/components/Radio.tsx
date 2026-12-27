/** 라디오: 22 원 + 2 테두리(text — 다크에서도 보이게), 선택하면 안에 primary 하트 — design/html/E3-Leave.dc.html */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Heart } from '@/components/art';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, stroke } from '@/theme/tokens';

const SIZE = 26;
const HEART = 12;
const GAP = 10;

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** 글자 앞에 놓는 것(아바타) */
  left?: ReactNode;
  /** 카드 제목으로 쓸 때 Jua */
  title?: boolean;
};

export function Radio({ label, selected, onPress, left, title }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.circle, { borderColor: colors.text, backgroundColor: colors.surface }]}>
        {selected && <Heart size={HEART} color={colors.primary} />}
      </View>
      {left}
      <Text style={[title ? styles.title : styles.label, { color: colors.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP, minHeight: MIN_TOUCH },
  circle: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: stroke.bold, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.title, fontSize: fontSize.body + 1 },
  label: { flex: 1, fontSize: fontSize.body },
});
