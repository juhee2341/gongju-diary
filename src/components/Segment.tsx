/** 세그먼트: 알약 틀(surface, 1.5 line) 안에 44 알약, 선택은 primary + outline 테두리 — design/html/G4-Delete.dc.html */
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { MIN_TOUCH } from '@/constants/policy';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

type Props<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (v: T) => void;
  accessibilityLabel: string;
};

export function Segment<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: colors.surface, borderColor: colors.line }]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.item, { backgroundColor: on ? colors.primary : 'transparent', borderColor: on ? colors.outline : 'transparent' }]}
          >
            <Text style={[styles.label, { color: on ? colors.onPrimary : colors.textSub }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: spacing.xs, padding: 3, borderRadius: radius.full, borderWidth: stroke.thin },
  item: { flex: 1, minHeight: MIN_TOUCH, borderRadius: radius.full, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.title, fontSize: fontSize.body },
});
