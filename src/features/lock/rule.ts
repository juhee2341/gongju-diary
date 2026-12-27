/** [A2][G2] 앱 잠금 판정. 시각은 '기기 부팅 후 경과 시간(ms)' 기준이라 기기 시계를 바꿔도 대기가 줄지 않는다 */
import { LOCK_EXTERNAL_MAX, PIN_FAIL_LIMIT, PIN_LEN } from '@/constants/policy';

/** 저장되는 실패 기록. wait.from은 대기를 시작한 순간의 부팅 후 경과 시간 */
export type FailState = { fails: number; wait: { from: number; seconds: number } | null };
export const NO_FAILS: FailState = { fails: 0, wait: null };

/** 5회 틀릴 때마다 30 → 60 → 120 … 최대 600초 */
export function waitSeconds(fails: number): number {
  const { attempts, baseWaitSeconds, multiplier, maxWaitSeconds } = PIN_FAIL_LIMIT;
  if (fails === 0 || fails % attempts !== 0) return 0;
  return Math.min(baseWaitSeconds * multiplier ** (fails / attempts - 1), maxWaitSeconds);
}

export function addFail(s: FailState, uptime: number): FailState {
  const fails = s.fails + 1;
  const seconds = waitSeconds(fails);
  return { fails, wait: seconds > 0 ? { from: uptime, seconds } : null };
}

/**
 * 남은 대기(초)와 저장할 상태. 재부팅으로 경과 시간이 되돌아갔으면 대기를 처음부터 다시 적용한다
 * (재부팅 뒤 이미 from을 넘겼다면 알 수 없지만, 그때도 실제보다 짧게 세지는 않는다).
 */
export function remainingWait(s: FailState, uptime: number): { left: number; next: FailState } {
  if (!s.wait) return { left: 0, next: s };
  if (uptime < s.wait.from) return { left: s.wait.seconds, next: { ...s, wait: { ...s.wait, from: uptime } } };
  const left = Math.ceil(s.wait.seconds - (uptime - s.wait.from) / 1000);
  return left > 0 ? { left, next: s } : { left: 0, next: { ...s, wait: null } };
}

/** 이번 묶음에서 몇 번 틀렸는지: "비밀번호가 달라요 (N/5)" */
export const failCount = (fails: number) => fails % PIN_FAIL_LIMIT.attempts;

/**
 * 백그라운드에서 돌아왔을 때 잠글지. 시계를 뒤로 돌린 경우(음수)도 잠근다.
 * external: 앱 안에서 연 시스템 화면을 다녀온 경우. 열어 둔 채 자리를 비울 수 있어 LOCK_EXTERNAL_MAX까지만 봐준다
 */
export function shouldLock(leftAt: number, now: number, delaySeconds: number, external = false): boolean {
  const away = now - leftAt;
  return away < 0 || away >= Math.max(delaySeconds, external ? LOCK_EXTERNAL_MAX : 0) * 1000;
}

/** 0000처럼 같은 숫자, 1234·4321처럼 이어지는 숫자 */
export function isEasyPin(pin: string): boolean {
  if (pin.length !== PIN_LEN) return false;
  const steps = [...pin].slice(1).map((c, i) => Number(c) - Number(pin[i]));
  return [0, 1, -1].some((d) => steps.every((x) => x === d));
}
