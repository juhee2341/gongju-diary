/** [G2] 앱 잠금 설정 — screens.md 'G2', 시안 design/screens/G2-AppLock.png */
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Heart, Icon, Illust } from '@/components/art';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Segment } from '@/components/Segment';
import { Switch } from '@/components/Switch';
import { Text } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { LOCK_DELAY_OPTIONS, MIN_TOUCH } from '@/constants/policy';
import { errorCopy, fill, ko } from '@/copy/ko';
import { lockStore, useLock } from '@/features/lock/store';
import { confirm } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, spacing, stroke } from '@/theme/tokens';

const ART = 140;
const ROW_ICON = 20;
const WARN_ICON = 22;
const CHEVRON = 18;
const HEADER_HEART = 12;
const DELAYS = LOCK_DELAY_OPTIONS.map((s) => ({
  value: String(s),
  label: s === 0 ? ko.appLock.now : fill(ko.appLock.afterMinutes, { N: s / 60 }),
}));

export default function AppLock() {
  const { colors } = useTheme();
  const toast = useToast();
  const { enabled, delay } = useLock();

  // TODO(11단계 #10) 계정 연결이 되면 연결한 사용자에게는 경고 카드·확인창을 보이지 않는다
  const link = () => toast(ko.onboarding.restoreComingSoon);
  const toggle = async (on: boolean) => {
    if (!on) return router.push({ pathname: '/settings/pin', params: { mode: 'off' } });
    if (await confirm({ title: ko.appLock.warnTitle, message: ko.appLock.warnDesc, ok: ko.appLock.turnOn })) {
      router.push({ pathname: '/settings/pin', params: { mode: 'set' } });
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.root}>
      <View style={styles.art}>
        <Illust name="lock" size={ART} />
      </View>

      <Card style={[styles.warn, { backgroundColor: colors.primarySoft }]}>
        <View style={styles.warnRow}>
          <Icon name="warn" size={WARN_ICON} color={colors.danger} />
          <Text style={[styles.warnText, { color: colors.text }]}>{ko.appLock.noRecovery}</Text>
        </View>
        <Button label={ko.appLock.link} icon="link" variant="soft" size="small" onPress={link} />
      </Card>

      <Card style={styles.group}>
        <View style={styles.row}>
          <Icon name="lock" size={ROW_ICON} color={colors.primaryText} />
          <Text style={[styles.label, { color: colors.text }]}>{ko.appLock.title}</Text>
          <Switch value={enabled} onValueChange={(v) => void toggle(v)} accessibilityLabel={ko.appLock.title} />
        </View>
        {enabled && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/settings/pin', params: { mode: 'change' } })}
            style={[styles.row, styles.divider, { borderTopColor: colors.line }]}
          >
            <Icon name="pencil" size={ROW_ICON} color={colors.primaryText} />
            <Text style={[styles.label, { color: colors.text }]}>{ko.appLock.change}</Text>
            <Icon name="next" size={CHEVRON} color={colors.textSub} />
          </Pressable>
        )}
      </Card>

      {enabled && (
        <>
          <View style={styles.section}>
            <Heart size={HEADER_HEART} color={colors.deco} stroke={colors.outline} />
            <Text style={[styles.sectionText, { color: colors.textSub }]}>{ko.appLock.delay}</Text>
          </View>
          <Segment
            options={DELAYS}
            value={String(delay)}
            onChange={(v) => void lockStore.setDelay(Number(v)).catch(() => toast(errorCopy.network))}
            accessibilityLabel={ko.appLock.delay}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: spacing.xl - 4, paddingVertical: 6, gap: spacing.md },
  art: { alignItems: 'center' },
  warn: { padding: 14, gap: 10 },
  warnRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  warnText: { flex: 1, fontSize: fontSize.sub },
  // padding: 0을 함께 줘야 웹에서도 Card의 기본 padding을 덮는다
  group: { padding: 0, paddingVertical: 2, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH + 4 },
  divider: { borderTopWidth: stroke.thin, borderStyle: 'dashed' },
  label: { flex: 1, fontSize: fontSize.body },
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  sectionText: { fontFamily: fonts.title, fontSize: fontSize.body },
});
