import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ secure: new Map<string, string>(), local: new Map<string, string>(), broken: false }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('react', () => ({ useSyncExternalStore: () => undefined }));
vi.mock('expo-device', () => ({ getUptimeAsync: async () => 1000 }));
vi.mock('expo-crypto', () => ({
  randomUUID: () => 'salt',
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_a: string, s: string) => `hash(${s})`,
}));
vi.mock('expo-secure-store', () => {
  const guard = () => {
    if (h.broken) throw new Error('keychain unavailable');
  };
  return {
    getItemAsync: async (k: string) => (guard(), h.secure.get(k) ?? null),
    setItemAsync: async (k: string, v: string) => (guard(), void h.secure.set(k, v)),
    deleteItemAsync: async (k: string) => (guard(), void h.secure.delete(k)),
  };
});
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.local.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.local.set(k, v),
    removeItem: async (k: string) => void h.local.delete(k),
  },
}));

/** 앱을 새로 켠 것처럼 저장소 모듈을 다시 읽는다 */
const launch = async () => {
  vi.resetModules();
  const { lockStore } = await import('./store');
  await lockStore.load();
  return lockStore;
};

describe('[A2][G2] 앱 잠금 저장소', () => {
  beforeEach(() => {
    h.secure.clear();
    h.local.clear();
    h.broken = false;
  });

  it('켜 두면 다시 실행할 때 잠긴 상태로 시작하고, 맞는 비밀번호만 통과한다', async () => {
    await (await launch()).setPin('2580');
    const s = await launch();
    expect(s.get()).toMatchObject({ ready: true, enabled: true, locked: true });
    expect(await s.verify('1111')).toMatchObject({ ok: false, fails: 1 });
    expect(await s.verify('2580')).toEqual({ ok: true });
  });

  it('보안 저장소를 읽지 못해도 잠금이 풀린 채로 열리지 않고, 복구되면 비밀번호로 풀린다', async () => {
    await (await launch()).setPin('2580');
    h.broken = true;
    const s = await launch();
    expect(s.get()).toMatchObject({ ready: true, enabled: true, locked: true });
    await expect(s.verify('2580')).rejects.toThrow();
    h.broken = false;
    expect(await s.verify('2580')).toEqual({ ok: true });
  });

  it('잠금을 켠 적이 없거나 껐으면, 보안 저장소 오류가 나도 막지 않는다', async () => {
    h.broken = true;
    expect((await launch()).get()).toMatchObject({ ready: true, enabled: false, locked: false });
    h.broken = false;
    const s = await launch();
    await s.setPin('2580');
    await s.clear();
    h.broken = true;
    expect((await launch()).get()).toMatchObject({ ready: true, enabled: false, locked: false });
  });

  it('앱을 지웠다 다시 깔면(키체인만 남음) 꺼진 상태로 시작한다', async () => {
    await (await launch()).setPin('2580');
    h.local.clear();
    expect((await launch()).get()).toMatchObject({ enabled: false, locked: false });
    expect(h.secure.size).toBe(0);
  });
});
