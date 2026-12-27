/** [G3] 알림 설정 — screens.md 'G3 알림 설정', 시안 design/screens/G3-NotiSettings.png */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Heart, Icon, type IconName } from '@/components/art';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { SheetRow } from '@/components/SheetRow';
import { Switch } from '@/components/Switch';
import { Text } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { MIN_TOUCH, REMINDER_DEFAULT, REMINDER_STEP_MINUTES } from '@/constants/policy';
import { errorCopy, ko } from '@/copy/ko';
import { useNotiSettings, useUpdateNotiSettings, type NotiSettings } from '@/features/notification/api';
import { getPermission, registerDevice, requestPermission, type PermissionState } from '@/features/notification/device';
import { clockOptions, formatClock } from '@/lib/date';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

type SwitchKey = 'push_entry' | 'push_comment' | 'push_reaction' | 'push_membership';
// 리액션 줄의 하트는 UI 아이콘 세트에 없어 Heart 외곽선으로 그린다(시안과 같은 모양)
const SWITCHES: Array<{ key: SwitchKey; icon: IconName | 'heart'; label: string }> = [
  { key: 'push_entry', icon: 'pencil', label: ko.notiSettings.entry },
  { key: 'push_comment', icon: 'mail', label: ko.notiSettings.comment },
  { key: 'push_reaction', icon: 'heart', label: ko.notiSettings.reaction },
  { key: 'push_membership', icon: 'users', label: ko.notiSettings.membership },
];
const ROW_ICON = 20;
const WARN_ICON = 22;
const CHEVRON = 16;

export default function NotiSettingsScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const settings = useNotiSettings();
  const update = useUpdateNotiSettings();
  const [permission, setPermission] = useState<PermissionState>('granted');
  const [timeOpen, setTimeOpen] = useState(false);

  // 휴대폰 설정에서 돌아오면 권한을 다시 확인
  useFocusEffect(
    useCallback(() => {
      const check = () => void getPermission().then(setPermission).catch(() => undefined);
      check();
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => sub.remove();
    }, []),
  );

  const save = (patch: Partial<NotiSettings>) =>
    update.mutate(patch, {
      onError: (e) => toast(errorCopy[e instanceof AppError ? e.code : 'network']),
    });

  const openSystem = async () => {
    if (permission === 'undetermined') {
      const next = await requestPermission();
      setPermission(next);
      if (next === 'granted') void registerDevice().catch(() => undefined);
      return;
    }
    await Linking.openSettings();
  };

  const s = settings.data;
  const time = (s?.reminder_time ?? REMINDER_DEFAULT).slice(0, 5);
  const divider = { borderTopColor: colors.line };

  return (
    <ScrollView contentContainerStyle={styles.root}>
      {permission !== 'granted' && (
        <Card style={[styles.warn, { backgroundColor: colors.primarySoft }]}>
          <Icon name="warn" size={WARN_ICON} color={colors.danger} />
          <Text style={[styles.warnText, { color: colors.text }]}>{ko.notiSettings.systemOff}</Text>
          <Button label={ko.notiSettings.openSettings} variant="line" size="small" onPress={() => void openSystem()} />
        </Card>
      )}

      <Card style={styles.group}>
        {SWITCHES.map((row, i) => (
          <View key={row.key} style={[styles.row, i > 0 && [styles.divider, divider]]}>
            <View style={styles.icon}>
              {row.icon === 'heart' ? (
                <Heart size={ROW_ICON - 4} color="transparent" stroke={colors.primaryText} />
              ) : (
                <Icon name={row.icon} size={ROW_ICON} color={colors.primaryText} />
              )}
            </View>
            <Text style={[styles.label, { color: colors.text }]}>{row.label}</Text>
            <Switch
              value={s?.[row.key] ?? true}
              disabled={!s}
              onValueChange={(v) => save({ [row.key]: v })}
              accessibilityLabel={row.label}
            />
          </View>
        ))}
      </Card>

      <Card style={styles.group}>
        <View style={styles.row}>
          <Icon name="moon" size={ROW_ICON} color={colors.primaryText} />
          <Text style={[styles.label, { color: colors.text }]}>{ko.notiSettings.reminder}</Text>
          <Switch
            value={s?.reminder_on ?? true}
            disabled={!s}
            onValueChange={(v) => save({ reminder_on: v })}
            accessibilityLabel={ko.notiSettings.reminder}
          />
        </View>
        {(s?.reminder_on ?? true) && (
          <View style={[styles.row, styles.divider, divider]}>
            <Icon name="clock" size={ROW_ICON} color={colors.primaryText} />
            <Text style={[styles.label, { color: colors.text }]}>{ko.notiSettings.reminderTime}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${ko.notiSettings.reminderTime} ${formatClock(time)}`}
              disabled={!s}
              onPress={() => setTimeOpen(true)}
              style={styles.time}
            >
              <Text style={[styles.timeText, { color: colors.primaryText }]}>{formatClock(time)}</Text>
              <Icon name="down" size={CHEVRON} color={colors.primaryText} />
            </Pressable>
          </View>
        )}
      </Card>

      <Text style={[styles.note, { color: colors.textSub }]}>{ko.notiSettings.perDiaryNote}</Text>

      <BottomSheet visible={timeOpen} onClose={() => setTimeOpen(false)} title={ko.notiSettings.reminderTimeTitle}>
        <ScrollView style={styles.timeList}>
          {clockOptions(REMINDER_STEP_MINUTES).map((t) => (
            <SheetRow
              key={t}
              label={formatClock(t)}
              dot={t === time}
              onPress={() => {
                setTimeOpen(false);
                if (t !== time) save({ reminder_time: `${t}:00` });
              }}
            />
          ))}
        </ScrollView>
      </BottomSheet>
    </ScrollView>
  );
}

const TIME_LIST_MAX = 360;

const styles = StyleSheet.create({
  root: { padding: spacing.xl - 4, paddingTop: spacing.sm, gap: spacing.md },
  warn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  warnText: { flex: 1, fontSize: fontSize.sub },
  // padding: 0을 함께 줘야 웹에서도 Card의 기본 padding을 덮는다
  group: { padding: 0, paddingVertical: 2, paddingHorizontal: spacing.lg },
  icon: { width: ROW_ICON, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH + 4 },
  divider: { borderTopWidth: stroke.thin, borderStyle: 'dashed' },
  label: { flex: 1, fontSize: fontSize.body },
  time: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH },
  timeText: { fontFamily: fonts.title, fontSize: fontSize.button },
  note: { fontSize: fontSize.caption, paddingHorizontal: spacing.xs },
  timeList: { maxHeight: TIME_LIST_MAX, borderRadius: radius.card },
});
