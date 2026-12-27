/** [G4] 계정 삭제 — screens.md 'G4', 시안 design/screens/G4-Delete.png (차단 목록은 blocked.tsx) */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, Icon } from '@/components/art';
import { BusyOverlay } from '@/components/BusyOverlay';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Radio } from '@/components/Radio';
import { Segment } from '@/components/Segment';
import { Text, TextInput } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { MIN_TOUCH } from '@/constants/policy';
import { errorCopy, fill, ko } from '@/copy/ko';
import { isAccountGone, resetDevice } from '@/features/auth/resetDevice';
import { useAllMembers, useMyDiaries } from '@/features/diary/api';
import { MemberAvatar } from '@/features/diary/MemberAvatar';
import { deleteAccount, errorCodeOf, useInvalidateMembership } from '@/features/leave/api';
import { needsChoice, toOwnerChoices, type Choice } from '@/features/leave/rules';
import { useMyUserId } from '@/hooks/useMyUserId';
import { useOnline } from '@/hooks/useOnline';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

const WARN_ICON = 24;
const HEADER_HEART = 12;
const COVER = 20;
const AVATAR = 32;
const ACTIONS = [
  { value: 'transfer', label: ko.deleteAccount.transfer },
  { value: 'delete', label: ko.deleteAccount.remove },
] as const;

export default function DeleteAccount() {
  const { colors, setMode } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const online = useOnline();
  const myId = useMyUserId();
  const diaries = useMyDiaries();
  const invalidate = useInvalidateMembership();
  const [choices, setChoices] = useState<Record<string, Choice | undefined>>({});
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const mine = (diaries.data ?? []).filter(needsChoice);
  const all = useAllMembers(mine.map((d) => d.id));
  const owned = mine.map((d) => ({ ...d, members: all.of(d.id) }));
  const payload = diaries.isSuccess ? toOwnerChoices(owned, choices) : null;
  const ready = payload !== null && typed.trim() === ko.deleteAccount.confirmWord;

  const choose = (id: string, patch: Partial<Choice>) =>
    setChoices((prev) => ({ ...prev, [id]: { action: 'transfer', to: null, ...prev[id], ...patch } }));

  const finish = async () => {
    setMode('system');
    await resetDevice(); // 먼저 비워야 A1이 옛 세션으로 시작하지 않는다
    router.dismissAll();
    router.replace('/');
  };

  const submit = async () => {
    if (!payload) return;
    if (!online) return toast(ko.common.offline);
    setBusy(true);
    try {
      await deleteAccount(payload);
      await finish();
    } catch (e) {
      // 응답만 못 받고 서버에서는 끝났을 수 있다
      if (await isAccountGone().catch(() => false)) return finish();
      setBusy(false);
      toast(errorCopy[errorCodeOf(e)]);
      void invalidate();
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Card style={[styles.warn, { backgroundColor: colors.primarySoft }]}>
          <Icon name="warn" size={WARN_ICON} color={colors.danger} />
          <Text style={[styles.warnText, { color: colors.text }]}>{ko.deleteAccount.warning}</Text>
        </Card>

        {owned.length > 0 && <SectionTitle label={ko.deleteAccount.ownedTitle} />}
        {owned.map((d) => {
          const c = choices[d.id];
          return (
            <Card key={d.id} style={styles.card}>
              <View style={styles.nameRow}>
                <View style={[styles.cover, { backgroundColor: colors.cover[d.cover_color], borderColor: colors.outline }]} />
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {d.name}
                </Text>
              </View>
              <Segment
                options={ACTIONS}
                value={c?.action ?? null}
                onChange={(action) => choose(d.id, { action })}
                accessibilityLabel={d.name}
              />
              {c?.action === 'transfer' && (
                <View accessibilityRole="radiogroup" accessibilityLabel={ko.leave.pickHeir}>
                  {d.members
                    .filter((m) => m.user_id !== myId)
                    .map((m) => (
                      <Radio
                        key={m.user_id}
                        label={fill(ko.leave.memberName, { 닉네임: m.nickname })}
                        selected={c.to === m.user_id}
                        onPress={() => choose(d.id, { to: m.user_id })}
                        left={<MemberAvatar member={m} size={AVATAR} />}
                      />
                    ))}
                </View>
              )}
            </Card>
          );
        })}

        <SectionTitle label={fill(ko.deleteAccount.typeWord, { 문구: ko.deleteAccount.confirmWord })} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder={ko.deleteAccount.confirmWord}
          placeholderTextColor={colors.textSub}
          accessibilityLabel={ko.deleteAccount.inputLabel}
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: colors.deco, backgroundColor: colors.surface }]}
        />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button label={ko.deleteAccount.title} icon="trash" variant="danger" disabled={!ready} onPress={() => void submit()} />
      </View>
      <BusyOverlay visible={busy} label={ko.leave.working} />
    </View>
  );
}

function SectionTitle({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Heart size={HEADER_HEART} color={colors.deco} stroke={colors.outline} />
      <Text style={[styles.sectionText, { color: colors.textSub }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.xl - 4, paddingVertical: 6, gap: 10 },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  warnText: { flex: 1, fontSize: fontSize.body - 1 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  sectionText: { fontFamily: fonts.title, fontSize: fontSize.body },
  card: { padding: 14, gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cover: { width: COVER, height: COVER, borderRadius: 6, borderWidth: stroke.thin },
  name: { flex: 1, fontFamily: fonts.title, fontSize: fontSize.body + 1 },
  input: { minHeight: MIN_TOUCH + spacing.sm, borderWidth: stroke.bold, borderRadius: radius.card, paddingHorizontal: spacing.lg, fontSize: fontSize.body + 1 },
  footer: { paddingHorizontal: spacing.xl - 4, paddingTop: 10 },
});
