import { describe, expect, it } from 'vitest';
import { addFail, failCount, isEasyPin, NO_FAILS, remainingWait, shouldLock, waitSeconds, type FailState } from './rule';

const failTimes = (n: number, uptime = 0) => {
  let s: FailState = NO_FAILS;
  for (let i = 0; i < n; i++) s = addFail(s, uptime);
  return s;
};

describe('[A2] PIN 실패 대기 — T21', () => {
  it('5회마다 30 → 60 → 120초, 최대 10분', () => {
    expect([1, 4, 5, 6, 10, 15, 20, 25, 30, 100].map(waitSeconds)).toEqual([0, 0, 30, 0, 60, 120, 240, 480, 600, 600]);
    expect([1, 4, 5, 6].map(failCount)).toEqual([1, 4, 0, 1]);
  });

  it('앱을 껐다 켜도 저장된 상태로 남은 시간을 이어서 센다', () => {
    const saved = JSON.parse(JSON.stringify(failTimes(5, 100_000))) as FailState;
    expect(remainingWait(saved, 100_000).left).toBe(30);
    expect(remainingWait(saved, 110_500).left).toBe(20);
    expect(remainingWait(saved, 130_000)).toEqual({ left: 0, next: { fails: 5, wait: null } });
  });

  it('재부팅하면 대기를 처음부터 다시 적용한다', () => {
    const r = remainingWait(failTimes(5, 100_000), 4_000);
    expect(r.left).toBe(30);
    expect(remainingWait(r.next, 14_000).left).toBe(20);
  });

  it('대기가 끝나도 실패 횟수는 남아 다음 대기가 길어진다', () => {
    let s = remainingWait(failTimes(5, 0), 31_000).next;
    for (let i = 0; i < 5; i++) s = addFail(s, 40_000);
    expect(remainingWait(s, 40_000).left).toBe(60);
  });
});

describe('[G2] 잠금 시점·쉬운 비밀번호', () => {
  it('사진 선택 같은 시스템 화면은 잠깐 다녀오면 안 잠그지만, 5분이 넘으면 잠근다', () => {
    expect(shouldLock(0, 60_000, 0, true)).toBe(false);
    expect(shouldLock(0, 299_999, 60, true)).toBe(false);
    expect(shouldLock(0, 300_000, 0, true)).toBe(true);
    expect(shouldLock(1000, 0, 0, true)).toBe(true);
  });

  it('즉시는 바로, 1분 후는 1분이 지나야 잠근다. 시계를 뒤로 돌려도 잠근다', () => {
    expect(shouldLock(1000, 1000, 0)).toBe(true);
    expect(shouldLock(0, 59_999, 60)).toBe(false);
    expect(shouldLock(0, 60_000, 60)).toBe(true);
    expect(shouldLock(10_000, 0, 300)).toBe(true);
  });
  it('같은 숫자, 이어지는 숫자', () => {
    expect(['0000', '1234', '9876'].every(isEasyPin)).toBe(true);
    expect(['1235', '2580', '1212'].some(isEasyPin)).toBe(false);
  });
});
