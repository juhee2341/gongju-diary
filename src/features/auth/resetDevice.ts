/**
 * 계정이 사라진 뒤 기기 초기화 — screens.md G4 '계정 삭제'.
 * 세션, 앱 잠금 PIN, 임시저장·온보딩·동의 기록, 화면 캐시, 앱 아이콘 배지를 지운다. 다음은 A1부터.
 */
import { lockStore } from '@/features/lock/store';
import { setAppBadge } from '@/features/notification/device';
import { deviceStore } from '@/lib/device';
import { queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

export async function resetDevice(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  await lockStore.clear();
  await deviceStore.clearAll();
  queryClient.clear();
  await setAppBadge(0);
}

/** 토큰은 남았지만 서버에 계정이 없는 상태(삭제 응답을 못 받은 경우). 연결 실패면 false */
export async function isAccountGone(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  return error?.code === 'user_not_found';
}
