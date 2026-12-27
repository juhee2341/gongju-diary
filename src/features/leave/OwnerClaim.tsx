/**
 * [E1] 주인 맡기 요청(주인 장기 미접속) — screens.md 'E1 주인 맡기 요청'
 * 주인: 상단 배너(계속 맡을게요 / 넘겨줄게요), 멤버: 진행 중 안내 또는 요청 버튼
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { OWNER_CLAIM_WAIT_DAYS } from '@/constants/policy';
import { errorCopy, fill, ko } from '@/copy/ko';
import type { MyDiary } from '@/features/diary/api';
import { useMyProfile } from '@/features/profile/useMyProfile';
import { useOnline } from '@/hooks/useOnline';
import { confirm } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, spacing } from '@/theme/tokens';
import { decideOwnerClaim, errorCodeOf, requestOwnerClaim, useInvalidateMembership, useOwnerClaim } from './api';

export function OwnerClaim({ diary, place }: { diary: MyDiary; place: 'top' | 'bottom' }) {
  const { colors } = useTheme();
  const toast = useToast();
  const online = useOnline();
  const isOwner = diary.role === 'owner';
  const status = useOwnerClaim(diary.id, diary.is_shared).data;
  const me = useMyProfile().data;
  const invalidate = useInvalidateMembership();
  const [busy, setBusy] = useState<'keep' | 'give' | 'ask' | null>(null);

  const claim = status?.claim ?? null;
  const run = async (kind: 'keep' | 'give' | 'ask', action: () => Promise<unknown>) => {
    if (!online) return toast(ko.common.offline);
    setBusy(kind);
    try {
      await action();
    } catch (e) {
      toast(errorCopy[errorCodeOf(e)]);
    } finally {
      setBusy(null);
      void invalidate();
    }
  };

  if (claim) {
    if (place !== 'top') return null;
    return (
      <Card style={[styles.card, { backgroundColor: colors.primarySoft }]}>
        {isOwner && <Text style={[styles.title, { color: colors.text }]}>{ko.ownerClaim.banner}</Text>}
        <Text style={[styles.body, { color: colors.text }]}>
          {fill(ko.ownerClaim.pending, { 닉네임: claim.nickname, N: claim.days_left })}
        </Text>
        {isOwner && (
          <View style={styles.actions}>
            <Button
              label={ko.ownerClaim.keep}
              size="small"
              style={styles.flex}
              loading={busy === 'keep'}
              disabled={busy === 'give'}
              onPress={() => void run('keep', () => decideOwnerClaim(claim.id, false))}
            />
            <Button
              label={ko.ownerClaim.give}
              variant="line"
              size="small"
              style={styles.flex}
              loading={busy === 'give'}
              disabled={busy === 'keep'}
              onPress={() => void run('give', () => decideOwnerClaim(claim.id, true))}
            />
          </View>
        )}
      </Card>
    );
  }

  if (place !== 'bottom' || !status?.can_claim) return null;
  const ask = async () => {
    const ok = await confirm({
      title: ko.ownerClaim.askTitle,
      message: fill(ko.ownerClaim.askDesc, { D: OWNER_CLAIM_WAIT_DAYS, 닉네임: me?.nickname ?? '' }),
      ok: ko.ownerClaim.askOk,
    });
    if (ok) await run('ask', () => requestOwnerClaim(diary.id));
  };
  return (
    <Card style={styles.card}>
      <Text style={[styles.body, { color: colors.textSub }]}>{ko.ownerClaim.inactive}</Text>
      <Button label={ko.ownerClaim.ask} variant="soft" loading={busy === 'ask'} onPress={() => void ask()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  title: { fontFamily: fonts.title, fontSize: fontSize.body + 1 },
  body: { fontSize: fontSize.body },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
