/** 신고·차단 데이터 (D2, E2, G4) */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppError, rpc, supabase, toErrorCode } from '@/lib/supabase';

export type ReportReason = 'abuse' | 'photo' | 'spam' | 'etc';
export type BlockedUser = {
  user_id: string;
  nickname: string;
  avatar_type: 'emoji' | 'photo';
  avatar_emoji: string;
  avatar_path: string | null;
};

export const reportTarget = (type: 'entry' | 'comment', id: string, reason: ReportReason, memo: string) =>
  rpc('report_target', { p_type: type, p_target: id, p_reason: reason, p_memo: memo });

export const blockUser = (userId: string) => rpc('block_user', { p_user: userId });

export async function unblockUser(userId: string): Promise<void> {
  try {
    const { error } = await supabase.from('blocks').delete().eq('blocked_id', userId);
    if (error) throw new AppError(toErrorCode(error));
  } catch (e) {
    throw e instanceof AppError ? e : new AppError(toErrorCode(e));
  }
}

/** [G4] 내가 차단한 사람 */
export function useMyBlocks() {
  return useQuery({ queryKey: ['blocks'], queryFn: () => rpc<BlockedUser[]>('my_blocks') });
}

/** 신고·차단은 모든 목록과 숫자를 바꾼다 */
export function useInvalidateSafety() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}
