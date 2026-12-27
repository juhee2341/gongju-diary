/** [G4] 차단 목록 — screens.md 'G4', 시안 design/screens/G4-Blocked.png */
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { errorCopy, fill, ko } from '@/copy/ko';
import { MemberAvatar } from '@/features/diary/MemberAvatar';
import { unblockUser, useInvalidateSafety, useMyBlocks, type BlockedUser } from '@/features/safety/api';
import { useOnline } from '@/hooks/useOnline';
import { confirm } from '@/lib/confirm';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, fontSize, spacing, stroke } from '@/theme/tokens';

const AVATAR = 40;
const ROW = 64;

export default function Blocked() {
  const { colors } = useTheme();
  const toast = useToast();
  const online = useOnline();
  const blocks = useMyBlocks();
  const invalidate = useInvalidateSafety();
  const [busy, setBusy] = useState<string | null>(null);

  const unblock = async (u: BlockedUser) => {
    if (!online) return toast(ko.common.offline);
    if (!(await confirm({ title: ko.safety.unblockTitle, message: ko.safety.unblockDesc, ok: ko.safety.unblockOk }))) return;
    setBusy(u.user_id);
    try {
      await unblockUser(u.user_id);
    } catch (e) {
      toast(errorCopy[e instanceof AppError ? e.code : 'network']);
    } finally {
      setBusy(null);
      void invalidate();
    }
  };

  const list = blocks.data ?? [];
  return (
    <ScrollView
      contentContainerStyle={styles.root}
      refreshControl={<RefreshControl refreshing={blocks.isRefetching} onRefresh={() => void blocks.refetch()} tintColor={colors.primary} />}
    >
      {blocks.isLoading && <ActivityIndicator color={colors.primary} />}
      {blocks.isError && !blocks.data && (
        <View style={styles.center}>
          <Text style={{ color: colors.textSub }}>{errorCopy.network}</Text>
          <Button label={ko.common.retry} variant="soft" onPress={() => void blocks.refetch()} />
        </View>
      )}
      {blocks.isSuccess && list.length === 0 && <Text style={[styles.empty, { color: colors.textSub }]}>{ko.safety.empty}</Text>}
      {list.length > 0 && (
        <Card style={styles.card}>
          {list.map((u, i) => (
            <View key={u.user_id} style={[styles.row, i > 0 && [styles.divider, { borderTopColor: colors.line }]]}>
              <MemberAvatar member={{ ...u, role: 'member', joined_date: '' }} size={AVATAR} />
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {fill(ko.leave.memberName, { 닉네임: u.nickname })}
              </Text>
              <Button label={ko.safety.unblock} variant="line" size="small" loading={busy === u.user_id} onPress={() => void unblock(u)} />
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: spacing.xl - 4, paddingVertical: 10, gap: spacing.md },
  card: { padding: 0, paddingVertical: 2, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: ROW },
  divider: { borderTopWidth: stroke.thin, borderStyle: 'dashed' },
  name: { flex: 1, fontFamily: fonts.title, fontSize: fontSize.body },
  center: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl },
  empty: { textAlign: 'center', fontSize: fontSize.body, paddingTop: spacing.xxl },
});
