/** 현재 비밀번호 확인(A2 잠금 해제, G2 끄기·바꾸기). 실패 횟수와 대기는 세 곳이 함께 쓴다 */
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { PinPad } from '@/components/PinPad';
import { PIN_FAIL_LIMIT, PIN_LEN } from '@/constants/policy';
import { fill, ko } from '@/copy/ko';
import { failCount } from './rule';
import { lockStore } from './store';

const TICK_MS = 1000;

type Props = { title: string; onSuccess: () => void; top?: ReactNode };

export function PinVerify({ title, onSuccess, top }: Props) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(true);
  const [wait, setWait] = useState(0);
  const [fails, setFails] = useState(0);
  const [shake, setShake] = useState(0);

  const refresh = useCallback(() => lockStore.waitLeft().then(setWait), []);
  useEffect(() => {
    void refresh().finally(() => setBusy(false));
  }, [refresh]);

  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void refresh(), TICK_MS);
    return () => clearInterval(t);
  }, [waiting, refresh]);

  const change = async (v: string) => {
    setValue(v);
    if (v.length < PIN_LEN) return;
    setBusy(true);
    try {
      const r = await lockStore.verify(v);
      if (r.ok) return onSuccess();
      setFails(failCount(r.fails));
      setWait(r.wait);
      setShake((n) => n + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    } catch {
      setShake((n) => n + 1);
    } finally {
      setValue('');
      setBusy(false);
    }
  };

  const message = waiting
    ? fill(ko.lock.waiting, { N: wait })
    : fails > 0
      ? fill(ko.lock.wrong, { N: fails, MAX: PIN_FAIL_LIMIT.attempts })
      : title;

  return <PinPad message={message} value={value} onChange={(v) => void change(v)} disabled={busy || waiting} shake={shake} top={top} />;
}
