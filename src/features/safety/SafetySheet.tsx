/**
 * [D2] 남의 일기·댓글 메뉴: (삭제) / 신고 → 사유 선택 / 차단
 * 시트를 닫고 다른 시트를 열면 iOS에서 안 뜰 수 있어 한 시트 안에서 내용을 바꾼다.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Radio } from '@/components/Radio';
import { SheetRow } from '@/components/SheetRow';
import { TextInput } from '@/components/Text';
import { useToast } from '@/components/Toast';
import { REPORT_MEMO_MAX } from '@/constants/policy';
import { errorCopy, fill, ko } from '@/copy/ko';
import { useOnline } from '@/hooks/useOnline';
import { confirm } from '@/lib/confirm';
import { AppError } from '@/lib/supabase';
import { clampGraphemes } from '@/lib/text';
import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, radius, spacing, stroke } from '@/theme/tokens';
import { blockUser, reportTarget, type ReportReason } from './api';

const REASONS: ReportReason[] = ['abuse', 'photo', 'spam', 'etc'];
const MEMO_HEIGHT = 88;

export type SafetyTarget = { type: 'entry' | 'comment'; id: string; authorId: string; nickname: string };

type Props = {
  target: SafetyTarget | null;
  onClose: () => void;
  /** 신고가 접수된 뒤(이미 신고한 글도) */
  onReported: (t: SafetyTarget) => void;
  onBlocked: (t: SafetyTarget) => void;
  /** 내 일기에 달린 남의 댓글 */
  onDelete?: () => void;
};

export function SafetySheet({ target, onClose, onReported, onBlocked, onDelete }: Props) {
  const { colors } = useTheme();
  const toast = useToast();
  const online = useOnline();
  const [step, setStep] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) return;
    setStep('menu');
    setReason(null);
    setMemo('');
  }, [target]);

  const report = async () => {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await reportTarget(target.type, target.id, reason, reason === 'etc' ? memo : '');
      onClose();
      toast(ko.safety.reported);
      onReported(target);
    } catch (e) {
      const code = e instanceof AppError ? e.code : 'network';
      onClose();
      toast(errorCopy[code]);
      if (code === 'already_reported') onReported(target);
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    if (!target) return;
    onClose();
    const ok = await confirm({
      title: fill(ko.safety.blockTitle, { 닉네임: target.nickname }),
      message: ko.safety.blockDesc,
      ok: ko.safety.block,
      destructive: true,
    });
    if (!ok) return;
    if (!online) return toast(ko.common.offline);
    try {
      await blockUser(target.authorId);
      toast(fill(ko.safety.blocked, { 닉네임: target.nickname }));
      onBlocked(target);
    } catch (e) {
      toast(errorCopy[e instanceof AppError ? e.code : 'network']);
    }
  };

  return (
    <BottomSheet visible={!!target} onClose={onClose} title={step === 'report' ? ko.safety.reasonTitle : undefined}>
      {step === 'menu' ? (
        <View>
          {onDelete && <SheetRow label={ko.entry.deleteComment} danger onPress={onDelete} />}
          <SheetRow label={ko.safety.report} onPress={() => setStep('report')} />
          <SheetRow label={fill(ko.safety.blockMenu, { 닉네임: target?.nickname ?? '' })} danger onPress={() => void block()} />
        </View>
      ) : (
        <>
          <View accessibilityRole="radiogroup" accessibilityLabel={ko.safety.reasonTitle}>
            {REASONS.map((r) => (
              <Radio key={r} label={ko.safety.reasons[r]} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          {reason === 'etc' && (
            <TextInput
              value={memo}
              onChangeText={(t) => {
                const c = clampGraphemes(t, REPORT_MEMO_MAX);
                setMemo(c.value);
                if (c.truncated) toast(fill(ko.common.maxChars, { N: REPORT_MEMO_MAX }));
              }}
              multiline
              placeholder={ko.safety.memo}
              placeholderTextColor={colors.textSub}
              accessibilityLabel={ko.safety.memo}
              style={[styles.memo, { color: colors.text, borderColor: colors.deco, backgroundColor: colors.background }]}
            />
          )}
          <Button
            label={ko.safety.submit}
            icon="flag"
            variant="danger"
            disabled={!reason}
            loading={busy}
            blocked={!online}
            onBlockedPress={() => toast(ko.common.offline)}
            onPress={() => void report()}
          />
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  memo: { minHeight: MEMO_HEIGHT, borderWidth: stroke.thin, borderRadius: radius.card, padding: spacing.md, fontSize: fontSize.body, textAlignVertical: 'top' },
});
