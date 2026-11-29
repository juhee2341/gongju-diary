/**
 * [B1] 오늘 카드·지난 오늘 카드 데이터: 내 일기만(어느 일기장이든). DB 변경 없음 — entries RLS가 내 일기를 허용한다
 */
import { useQuery } from '@tanstack/react-query';
import type { Entry } from '@/features/entry/api';
import { addDays, type LocalDate } from '@/lib/date';
import { memoryCandidates, pickMemory } from './memory';
import { AppError, supabase, toErrorCode } from '@/lib/supabase';

export type MyEntryLite = Pick<Entry, 'id' | 'diary_id' | 'entry_date' | 'emotion' | 'updated_at'>;

export const homeKeys = {
  week: (from: string) => ['archive', 'home-week', from] as const,
  memory: (today: string) => ['archive', 'home-memory', today] as const,
};

/** 이번 주 7일(weekStart부터) 내 일기 */
export function useMyWeekEntries(userId: string | null, weekStart: LocalDate) {
  return useQuery({
    queryKey: homeKeys.week(weekStart),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('entries')
        .select('id, diary_id, entry_date, emotion, updated_at')
        .eq('author_id', userId!)
        .gte('entry_date', weekStart)
        .lte('entry_date', addDays(weekStart, 6));
      if (error) throw new AppError(toErrorCode(error));
      return (data ?? []) as MyEntryLite[];
    },
  });
}

export function useMemory(userId: string | null, today: LocalDate) {
  return useQuery({
    queryKey: homeKeys.memory(today),
    enabled: !!userId,
    queryFn: async () => {
      const dates = memoryCandidates(today).map((c) => c.date);
      if (!dates.length) return null;
      const { data, error } = await supabase.from('entries').select('*').eq('author_id', userId!).in('entry_date', dates);
      if (error) throw new AppError(toErrorCode(error));
      return pickMemory(today, (data ?? []) as Entry[]);
    },
  });
}

