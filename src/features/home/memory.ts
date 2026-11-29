/** [B1] 이번 주 점·지난 오늘 계산(순수 함수) — screens.md B1 '오늘 카드', '지난 오늘 카드' */
import { MEMORY_OFFSETS, type MemoryOffset } from '@/constants/policy';
import type { Entry } from '@/features/entry/api';
import { sameDateAgo, type LocalDate } from '@/lib/date';

/** 같은 날 여러 일기장에 썼으면 마지막에 저장한 것 */
export function latestByDate<T extends { entry_date: string; updated_at: string }>(rows: T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const r of rows) {
    const cur = m.get(r.entry_date);
    if (!cur || r.updated_at > cur.updated_at) m.set(r.entry_date, r);
  }
  return m;
}

export type Memory = { offset: MemoryOffset; entry: Entry };

/** 지난 오늘 후보 날짜(달력에 없는 날짜는 빠진다) */
export function memoryCandidates(today: LocalDate): Array<{ offset: MemoryOffset; date: LocalDate }> {
  return MEMORY_OFFSETS.flatMap((offset) => {
    const date = sameDateAgo(today, offset.unit, offset.n);
    return date ? [{ offset, date }] : [];
  });
}

/** MEMORY_OFFSETS 순서대로 첫 후보 날짜에 있는 내 일기 중 마지막에 저장한 1편. 없으면 null */
export function pickMemory(today: LocalDate, rows: Entry[]): Memory | null {
  for (const c of memoryCandidates(today)) {
    const hit = latestByDate(rows.filter((r) => r.entry_date === c.date)).get(c.date);
    if (hit) return { offset: c.offset, entry: hit };
  }
  return null;
}

