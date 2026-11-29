import { describe, expect, it } from 'vitest';
import type { Entry } from '@/features/entry/api';
import { latestByDate, memoryCandidates, pickMemory } from './memory';

const e = (entry_date: string, updated_at: string, id = `${entry_date}-${updated_at}`): Entry => ({
  id,
  diary_id: 'd',
  author_id: 'me',
  entry_date,
  emotion: 'happy',
  content: '',
  photo_paths: [],
  is_late: false,
  edited: false,
  created_at: updated_at,
  updated_at,
});

describe('[B1] 지난 오늘 — T29', () => {
  it('1년 전이 있으면 1년 전 우선', () => {
    const m = pickMemory('2026-11-29', [e('2026-10-29', 't1'), e('2025-11-29', 't1')]);
    expect(m?.offset.unit).toBe('year');
    expect(m?.entry.entry_date).toBe('2025-11-29');
  });
  it('1년 전이 없으면 1개월 전, 둘 다 없으면 null', () => {
    expect(pickMemory('2026-11-29', [e('2026-10-29', 't1')])?.offset.unit).toBe('month');
    expect(pickMemory('2026-11-29', [])).toBeNull();
  });
  it('3월 31일: 2월 31일은 건너뛰고 1년 전만 후보', () => {
    expect(memoryCandidates('2026-03-31').map((c) => c.date)).toEqual(['2025-03-31']);
    expect(pickMemory('2026-03-31', [e('2026-02-28', 't1')])).toBeNull();
  });
  it('여러 일기장에 있으면 마지막에 저장한 1편', () => {
    const m = pickMemory('2026-11-29', [e('2025-11-29', '2025-11-29T10:00:00Z', 'a'), e('2025-11-29', '2025-11-29T21:00:00Z', 'b')]);
    expect(m?.entry.id).toBe('b');
  });
});

describe('[B1] 이번 주 점', () => {
  it('같은 날은 마지막에 저장한 일기', () => {
    const map = latestByDate([e('2026-11-24', '1', 'x'), e('2026-11-24', '3', 'y'), e('2026-11-25', '2', 'z')]);
    expect(map.get('2026-11-24')?.id).toBe('y');
    expect(map.size).toBe(2);
  });
});
