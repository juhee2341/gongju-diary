/**
 * [공통] 알림 권한 요청 시점 — screens.md '알림 권한 요청'
 * 처음 함께 쓰기를 시작할 때 한 번, "나중에"면 NOTI_PERMISSION_RETRY_DAYS 뒤 같은 조건에서 한 번 더. 그 뒤로는 G3에서만.
 */
import { NOTI_PERMISSION_RETRY_DAYS } from '@/constants/policy';
import { daysSince } from '@/lib/date';
import type { NotiAskRecord } from '@/lib/device';

/** 앱 바텀시트를 띄울 최대 횟수(첫 요청 + 재요청 1회) */
const MAX_ASKS = 2;

export function shouldAskPermission(record: NotiAskRecord | null, now: Date = new Date()): boolean {
  if (!record) return true;
  if (record.answer === 'yes' || record.count >= MAX_ASKS) return false;
  return daysSince(record.lastAskedAt, now) >= NOTI_PERMISSION_RETRY_DAYS;
}
