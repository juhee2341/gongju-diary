/** [E3] 일기장 나가기 — screens.md 'E3', 시안 design/screens/E3-Leave.png. 멤버 / 주인(다른 멤버 있음) / 주인(혼자) */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Illust } from '@/components/art';
import { BusyOverlay } from '@/components/BusyOverlay';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { LaceMedal } from '@/components/LaceMedal';
import { Radio } from '@/components/Radio';
import { Text, TextInput } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { MIN_TOUCH } from '@/constants/policy';
import { errorCopy, fill, ko } from '@/copy/ko';
import { useDiary } from '@/features/diary/api';
import { MemberAvatar } from '@/features/diary/MemberAvatar';
import { leaveMissingDiary, useMissingDiary } from '@/features/diary/useMissingDiary';
import { deleteDiary, errorCodeOf, leaveDiary, useInvalidateMembership, useLeaveSummary } from '@/features/leave/api';
import { nameMatches } from '@/features/leave/rules';
import { savePhotosToAlbum } from '@/features/leave/savePhotos';
import { useMyUserId } from '@/hooks/useMyUserId';
import { useOnline } from '@/hooks/useOnline';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, spacing, stroke } from '@/theme/tokens';

const MEDAL = 124;
const CLOUD = 92;
const AVATAR = 32;

type Mode = 'transfer' | 'delete';

export default function LeaveDiary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const online = useOnline();
  const myId = useMyUserId();
  const { diary, missing } = useDiary(id);
  const [busy, setBusy] = useState(false);
  // 처리 중에는 목록에서 먼저 사라져도 "사라진 일기장" 안내를 띄우지 않는다
  useMissingDiary(missing && !busy);
  const invalidate = useInvalidateMembership();
  const isOwner = diary?.role === 'owner';
  const summary = useLeaveSummary(id, !!diary && !isOwner);

  const [picked, setPicked] = useState<Mode | null>(null);
  const [heir, setHeir] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [progress, setProgress] = useState<number | null>(null);

  if (!diary) return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  const others = diary.members.filter((m) => m.user_id !== myId);
  const alone = others.length === 0;
  const mode: Mode | null = !isOwner ? null : alone ? 'delete' : picked;
  const heirOk = others.some((m) => m.user_id === heir);
  const deleting = mode === 'delete';
  const ready = !isOwner || (deleting ? nameMatches(typed, diary.name) : mode === 'transfer' && heirOk);

  const submit = async () => {
    if (!online) return toast(ko.common.offline);
    setBusy(true);
    try {
      if (deleting) await deleteDiary(id);
      else await leaveDiary(id, isOwner ? heir! : undefined);
      router.dismissTo('/home');
      toast(fill(deleting ? ko.leave.deleted : ko.leave.left, { 일기장: diary.name }));
      void invalidate();
    } catch (e) {
      const code = errorCodeOf(e);
      setBusy(false);
      if (code === 'not_member') leaveMissingDiary(toast);
      else toast(errorCopy[code]);
      if (code === 'transfer_target_missing') setHeir(null);
      void invalidate();
    }
  };

  const photos = summary.data?.photos ?? [];
  const savePhotos = async () => {
    if (!online) return toast(ko.common.offline);
    setProgress(0);
    try {
      const r = await savePhotosToAlbum(photos, setProgress);
      if (r.status === 'denied') {
        toast(ko.leave.photoDenied, { label: ko.common.openSettings, onPress: () => void Linking.openSettings() });
      } else {
        toast(r.failed > 0 ? fill(ko.leave.photosPartly, { N: r.saved, F: r.failed }) : fill(ko.leave.photosSaved, { N: r.saved }));
      }
    } catch (e) {
      toast(errorCopy[errorCodeOf(e)]);
    } finally {
      setProgress(null);
    }
  };

  const nameInput = (
    <View style={styles.confirm}>
      <Text style={[styles.sub, { color: colors.textSub }]}>{fill(ko.leave.typeName, { 일기장: diary.name })}</Text>
      <TextInput
        value={typed}
        onChangeText={setTyped}
        placeholder={diary.name}
        placeholderTextColor={colors.textSub}
        accessibilityLabel={ko.leave.nameLabel}
        autoCorrect={false}
        style={[styles.input, { color: colors.text, borderColor: colors.deco, backgroundColor: colors.surface }]}
      />
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.hero}>
          <LaceMedal size={MEDAL} fill={colors.primarySoft} stroke={colors.deco}>
            <Illust name="cloud" size={CLOUD} />
          </LaceMedal>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {isOwner ? ko.leave.ownerTitle : ko.leave.memberTitle}
          </Text>
        </View>

        {!isOwner && (
          <>
            <Card style={styles.card}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{ko.leave.lostTitle}</Text>
              {[
                fill(ko.leave.lostEntries, { N: summary.data?.entries ?? '-' }),
                fill(ko.leave.lostComments, { N: summary.data?.comments ?? '-' }),
                ko.leave.lostUnlocks,
              ].map((line) => (
                <Text key={line} style={[styles.body, { color: colors.text }]}>
                  {fill(ko.leave.bullet, { 내용: line })}
                </Text>
              ))}
            </Card>
            <Text style={[styles.sub, styles.centered, { color: colors.textSub }]}>{ko.leave.noReturn}</Text>
            {photos.length > 0 && Platform.OS !== 'web' && (
              <Button label={ko.leave.savePhotos} icon="download" variant="text" onPress={() => void savePhotos()} />
            )}
          </>
        )}

        {isOwner && !alone && (
          <Card style={[styles.card, mode === 'transfer' && { borderColor: colors.primary, borderWidth: stroke.bold }]}>
            <Radio title label={ko.leave.transferTitle} selected={mode === 'transfer'} onPress={() => setPicked('transfer')} />
            {mode === 'transfer' && (
              <View style={styles.members} accessibilityRole="radiogroup" accessibilityLabel={ko.leave.pickHeir}>
                {others.map((m) => (
                  <Radio
                    key={m.user_id}
                    label={fill(ko.leave.memberName, { 닉네임: m.nickname })}
                    selected={heir === m.user_id}
                    onPress={() => setHeir(m.user_id)}
                    left={<MemberAvatar member={m} size={AVATAR} />}
                  />
                ))}
              </View>
            )}
          </Card>
        )}

        {isOwner && (
          <Card style={[styles.card, deleting && { borderColor: colors.primary, borderWidth: stroke.bold }]}>
            <Radio title label={ko.leave.deleteTitle} selected={deleting} onPress={() => setPicked('delete')} />
            <Text style={[styles.sub, styles.indent, { color: colors.textSub }]}>{ko.leave.deleteDesc}</Text>
            {deleting && nameInput}
          </Card>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button
          label={deleting ? ko.leave.deleteButton : ko.leave.leaveButton}
          icon={deleting ? 'trash' : 'door'}
          variant="danger"
          disabled={!ready}
          onPress={() => void submit()}
        />
      </View>

      <BusyOverlay
        visible={busy || progress !== null}
        label={progress !== null ? fill(ko.leave.savingPhotos, { N: progress, MAX: photos.length }) : ko.leave.working}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.xl - 4, paddingVertical: spacing.xs, gap: spacing.md },
  hero: { alignItems: 'center', gap: 6 },
  title: { fontFamily: fonts.title, fontSize: fontSize.title, textAlign: 'center' },
  card: { padding: 14, gap: spacing.xs },
  cardTitle: { fontFamily: fonts.title, fontSize: fontSize.body + 1 },
  body: { fontSize: fontSize.body },
  sub: { fontSize: fontSize.sub },
  centered: { textAlign: 'center' },
  indent: { paddingLeft: 36 },
  members: { paddingLeft: spacing.md },
  confirm: { gap: spacing.sm, marginTop: spacing.sm },
  input: { minHeight: MIN_TOUCH + spacing.sm, borderWidth: stroke.bold, borderRadius: radius.card, paddingHorizontal: spacing.lg, fontSize: fontSize.body + 1 },
  footer: { paddingHorizontal: spacing.xl - 4, paddingTop: 10 },
});
