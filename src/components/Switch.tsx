/**
 * 스위치 52×30, 손잡이(24) 안 하트 — docs/design.md '부품', design/html/G3-NotiSettings.dc.html
 * 켜짐: primary 바탕 + primary 하트 / 꺼짐: locked 바탕 + deco 하트. 테두리 outline 1.5, 터치 영역 44
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { Heart } from '@/components/art';
import { MIN_TOUCH } from '@/constants/policy';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, stroke } from '@/theme/tokens';

const TRACK = { width: 52, height: 30 } as const;
const KNOB = 24;
const HEART = 14;

type Props = { value: boolean; onValueChange: (v: boolean) => void; accessibilityLabel: string; disabled?: boolean };

export function Switch({ value, onValueChange, accessibilityLabel, disabled }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={styles.hit}
    >
      <View
        style={[
          styles.track,
          {
            backgroundColor: value ? colors.primary : colors.locked,
            borderColor: colors.outline,
            justifyContent: value ? 'flex-end' : 'flex-start',
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <View style={[styles.knob, { backgroundColor: colors.surface }]}>
          <Heart size={HEART} color={value ? colors.primary : colors.deco} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: TRACK.width, minHeight: MIN_TOUCH, justifyContent: 'center' },
  track: {
    ...TRACK,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, alignItems: 'center', justifyContent: 'center' },
});
