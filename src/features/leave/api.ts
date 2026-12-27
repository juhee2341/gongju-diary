/** 탈퇴·삭제 데이터 (E1 주인 맡기, E3, G4 계정 삭제) — docs/spec.md '서버 함수', '삭제 처리 순서' */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppError, invokeFunction, rpc } from '@/lib/supabase';

export type LeaveSummary = { entries: number; comments: number; photos: string[] };

export type OwnerClaimStatus = {
  can_claim: boolean;
  claim: { id: string; claimant_id: string; nickname: string; days_left: number } | null;
};

export const leaveKeys = {
  summary: (diaryId: string) => ['leave', 'summary', diaryId] as const,
  claim: (diaryId: string) => ['leave', 'claim', diaryId] as const,
};

/** [E3] 멤버에게 보여줄 사라지는 것 */
export function useLeaveSummary(diaryId: string, enabled: boolean) {
  return useQuery({
    queryKey: leaveKeys.summary(diaryId),
    enabled,
    staleTime: 0,
    queryFn: () => rpc<LeaveSummary>('leave_summary', { p_diary: diaryId }),
  });
}

/** [E1] 주인 맡기 요청 상태(함께 쓰기만) */
export function useOwnerClaim(diaryId: string, enabled: boolean) {
  return useQuery({
    queryKey: leaveKeys.claim(diaryId),
    enabled,
    queryFn: () => rpc<OwnerClaimStatus>('owner_claim_status', { p_diary: diaryId }),
  });
}

export function useInvalidateMembership() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export const requestOwnerClaim = (diaryId: string) => rpc('request_owner_claim', { p_diary: diaryId });
export const decideOwnerClaim = (claimId: string, approve: boolean) =>
  rpc('decide_owner_claim', { p_claim: claimId, p_approve: approve });

export const leaveDiary = (diaryId: string, transferTo?: string) =>
  invokeFunction('leave_diary', { p_diary: diaryId, p_transfer_to: transferTo });
export const deleteDiary = (diaryId: string) => invokeFunction('delete_diary', { p_diary: diaryId });

/** {일기장 id: 새 주인 id 또는 null(삭제)} */
export type OwnerChoices = Record<string, string | null>;
export const deleteAccount = (choices: OwnerChoices) => invokeFunction('delete_account', { p_choices: choices });

export const errorCodeOf = (e: unknown) => (e instanceof AppError ? e.code : 'network');
