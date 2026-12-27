/** PIN 입력: 안내 문구, 하트 4칸, 숫자 키패드 3×4 — design/html/A2-Lock.dc.html. A2와 G2의 비밀번호 화면이 함께 쓴다 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Heart, Icon } from '@/components/art';
import { hardShadow } from '@/components/Card';
import { Text } from '@/components/Text';
import { PIN_LEN } from '@/constants/policy';
import { fill, ko } from '@/copy/ko';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, shadowOffset, spacing, stroke } from '@/theme/tokens';

const KEY = 72;
const KEY_GAP = 14;
const KEY_FONT = 26;
const HEART = 34;
const DELETE_ICON = 24;
const SHAKE = [10, -10, 8, -8, 0];
const SHAKE_STEP_MS = 55;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'delete'] as const;

type Props = {
  message: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  /** 값이 바뀔 때마다 하트를 좌우로 흔든다(틀림) */
  shake?: number;
  top?: ReactNode;
};

export function PinPad({ message, value, onChange, disabled, shake = 0, top }: Props) {
  const { colors } = useTheme();
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (shake === 0) return;
    Animated.sequence(SHAKE.map((toValue) => Animated.timing(x, { toValue, duration: SHAKE_STEP_MS, useNativeDriver: true }))).start();
  }, [shake, x]);

  // 빠르게 연달아 누르면 다시 그려지기 전에 다음 숫자가 들어온다. 최신 값을 따로 들고 이어 붙인다
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const press = (k: string) => {
    const v = latest.current;
    if (k !== 'delete' && v.length >= PIN_LEN) return;
    latest.current = k === 'delete' ? v.slice(0, -1) : v + k;
    onChange(latest.current);
  };

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        {top}
        <Text style={[styles.message, { color: colors.text }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
        <Animated.View
          style={[styles.hearts, { transform: [{ translateX: x }] }]}
          accessible
          accessibilityLabel={fill(ko.lock.progress, { N: value.length, MAX: PIN_LEN })}
        >
          {Array.from({ length: PIN_LEN }, (_, i) => (
            <Heart key={i} size={HEART} color={i < value.length ? colors.primary : colors.surface} stroke={colors.text} />
          ))}
        </Animated.View>
      </View>
      <View style={styles.pad}>
        {KEYS.map((k) =>
          k === '' ? (
            <View key="blank" style={styles.blank} />
          ) : (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityLabel={k === 'delete' ? ko.lock.deleteDigit : k}
              accessibilityState={{ disabled: !!disabled }}
              disabled={disabled}
              onPress={() => press(k)}
              style={({ pressed }) => [
                styles.key,
                { backgroundColor: pressed ? colors.primarySoft : colors.surface, borderColor: colors.deco, opacity: disabled ? 0.5 : 1 },
                hardShadow(colors.line, shadowOffset.card),
              ]}
            >
              {k === 'delete' ? (
                <Icon name="delete" size={DELETE_ICON} />
              ) : (
                <Text style={[styles.digit, { color: colors.text }]}>{k}</Text>
              )}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  head: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.xl },
  message: { fontFamily: fonts.title, fontSize: fontSize.title, textAlign: 'center' },
  hearts: { flexDirection: 'row', gap: KEY_GAP + 4 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', width: KEY * 3 + (KEY_GAP + 18) * 2, columnGap: KEY_GAP + 18, rowGap: KEY_GAP },
  blank: { width: KEY, height: KEY },
  key: { width: KEY, height: KEY, borderRadius: KEY / 2, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: fonts.title, fontSize: KEY_FONT },
});
