/**
 * 앱 잠금 저장소(G2, A2). PIN 해시·잠금 시점·실패 기록은 기기 secure storage에만 둔다(서버로 보내지 않음).
 * 화면은 useLock()으로 상태를 읽는다. 웹 미리보기에는 secure storage가 없어 AsyncStorage로 대신한다.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { LOCK_DELAY_DEFAULT } from '@/constants/policy';
import { addFail, NO_FAILS, remainingWait, type FailState } from './rule';

const KEYS = { pin: 'gongju.lock.pin', delay: 'gongju.lock.delay', fails: 'gongju.lock.fails' } as const;
/**
 * 잠금을 켤 때 남기고 끌 때 지우는 표시(비밀 아님, 앱과 함께 지워짐). iOS 키체인은 앱을 지워도 남아서
 * PIN은 있는데 이 표시가 없으면 재설치로 보고 잠금을 끈다. PIN을 읽지 못할 때는 이 표시로 잠금 여부를 정한다
 */
const INSTALLED = 'gongju.lock.installed';

const web = Platform.OS === 'web';
const read = (k: string) => (web ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k));
const write = (k: string, v: string) => (web ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v));
const drop = (k: string) => (web ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k));
const uptime = () => (web ? Promise.resolve(Date.now()) : Device.getUptimeAsync());

export type LockState = { ready: boolean; enabled: boolean; delay: number; locked: boolean };
let state: LockState = { ready: false, enabled: false, delay: LOCK_DELAY_DEFAULT, locked: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<LockState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

const hashOf = (salt: string, pin: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

async function readFails(): Promise<FailState> {
  const raw = await read(KEYS.fails);
  return raw ? (JSON.parse(raw) as FailState) : NO_FAILS;
}
const saveFails = (s: FailState) => write(KEYS.fails, JSON.stringify(s));

async function wipe() {
  await Promise.all(Object.values(KEYS).map((k) => drop(k).catch(() => undefined)));
}

let loading: Promise<void> | null = null;

export type VerifyResult = { ok: true } | { ok: false; fails: number; wait: number };

export const lockStore = {
  get: () => state,

  /** 앱을 켤 때 한 번. 잠금이 켜져 있으면 잠긴 상태로 시작한다 */
  load: () =>
    (loading ??= (async () => {
      const [pin, delay, installed] = await Promise.all([
        read(KEYS.pin).catch(() => 'unreadable' as const),
        read(KEYS.delay).catch(() => null),
        // 읽기 오류는 재설치로 보지 않는다(잠금이 저절로 풀리지 않게)
        AsyncStorage.getItem(INSTALLED).catch(() => 'unknown'),
      ]);
      if (pin && installed === null) {
        await wipe();
        set({ ready: true });
        return;
      }
      // 여기까지 왔는데 표시가 없으면 pin이 없다(위에서 정리). 읽기 오류면 잠긴 채로 두고, 확인할 때 다시 읽는다
      set({ ready: true, enabled: !!pin, locked: !!pin, delay: delay ? Number(delay) : LOCK_DELAY_DEFAULT });
    })()),

  lock: () => state.enabled && set({ locked: true }),
  unlock: () => set({ locked: false }),

  setPin: async (pin: string) => {
    const salt = Crypto.randomUUID();
    await AsyncStorage.setItem(INSTALLED, '1');
    await write(KEYS.pin, JSON.stringify({ salt, hash: await hashOf(salt, pin) }));
    await drop(KEYS.fails).catch(() => undefined);
    set({ enabled: true, locked: false });
  },

  setDelay: async (seconds: number) => {
    await write(KEYS.delay, String(seconds));
    set({ delay: seconds });
  },

  /** 잠금 끄기, 계정 삭제 뒤 초기화(G4) */
  clear: async () => {
    await wipe();
    await AsyncStorage.removeItem(INSTALLED).catch(() => undefined);
    set({ enabled: false, locked: false, delay: LOCK_DELAY_DEFAULT });
  },

  /** 남은 대기(초). 재부팅이 확인되면 대기를 처음부터 다시 저장한다 */
  waitLeft: async (): Promise<number> => {
    const s = await readFails();
    const r = remainingWait(s, await uptime());
    if (r.next !== s) await saveFails(r.next);
    return r.left;
  },

  /** 실패를 먼저 적고 비교한다: 결과가 나오기 전에 앱을 꺼도 횟수가 줄지 않는다 */
  verify: async (pin: string): Promise<VerifyResult> => {
    const wait = await lockStore.waitLeft();
    const before = await readFails();
    if (wait > 0) return { ok: false, fails: before.fails, wait };
    const failed = addFail(before, await uptime());
    await saveFails(failed);
    const saved = JSON.parse((await read(KEYS.pin)) ?? '{}') as { salt?: string; hash?: string };
    if (saved.salt && saved.hash === (await hashOf(saved.salt, pin))) {
      await drop(KEYS.fails);
      return { ok: true };
    }
    return { ok: false, fails: failed.fails, wait: failed.wait?.seconds ?? 0 };
  },
};

export const useLock = () => useSyncExternalStore(subscribe, lockStore.get, lockStore.get);
