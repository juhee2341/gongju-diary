/** [G2] 비밀번호 정하기·바꾸기·잠금 끄기. 켜져 있으면 언제나 현재 비밀번호를 먼저 확인한다 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PinPad } from '@/components/PinPad';
import { useToast } from '@/components/Toast';
import { PIN_LEN } from '@/constants/policy';
import { errorCopy, ko } from '@/copy/ko';
import { PinVerify } from '@/features/lock/PinVerify';
import { isEasyPin } from '@/features/lock/rule';
import { lockStore, useLock } from '@/features/lock/store';
import { registerDevice } from '@/features/notification/device';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type Mode = 'set' | 'change' | 'off';

export default function PinScreen() {
  const { mode } = useLocalSearchParams<{ mode: Mode }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { enabled } = useLock();
  // 저장하면 enabled가 바뀌므로 들어온 순간의 값으로 정한다
  const [verifying, setVerifying] = useState(enabled);
  const [first, setFirst] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);

  /** 푸시 미리보기 가림 여부를 서버의 기기 토큰에 맞춘다. 실패해도 다음 실행 때 다시 맞춘다 */
  const finish = (message: string) => {
    void registerDevice().catch(() => undefined);
    toast(message);
    router.back();
  };

  const verified = async () => {
    if (mode !== 'off') return setVerifying(false);
    await lockStore.clear();
    finish(ko.appLock.turnedOff);
  };

  const change = async (v: string) => {
    setValue(v);
    if (v.length < PIN_LEN) return;
    if (first === null) {
      setFirst(v);
      setMismatch(false);
      setValue('');
      return;
    }
    if (first !== v) {
      setFirst(null);
      setMismatch(true);
      setShake((n) => n + 1);
      setValue('');
      return;
    }
    setBusy(true);
    try {
      await lockStore.setPin(v);
      finish(enabled ? ko.appLock.changed : ko.appLock.turnedOn);
    } catch {
      toast(errorCopy.network);
      setFirst(null);
      setValue('');
      setBusy(false);
    }
  };

  const message = mismatch ? ko.appLock.mismatch : first === null ? ko.appLock.newPin : isEasyPin(first) ? ko.appLock.easyConfirm : ko.appLock.confirmPin;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingBottom: insets.bottom + spacing.xxl }]}>
      {verifying ? (
        <PinVerify title={ko.appLock.currentPin} onSuccess={() => void verified()} />
      ) : (
        <PinPad message={message} value={value} onChange={(v) => void change(v)} disabled={busy} shake={shake} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
