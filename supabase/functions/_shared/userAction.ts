/**
 * 탈퇴·삭제 Edge Function 공통 — 사용자 토큰으로 같은 이름의 SQL 함수를 부르고(DB 삭제는 한 트랜잭션),
 * 커밋된 뒤 돌려받은 사진을 서비스 권한으로 지운다. 사진 삭제는 응답을 보낸 뒤 이어서 한다.
 * 인증: Authorization 토큰을 PostgREST가 검증하고 SQL 함수가 auth.uid()로 권한을 확인한다.
 * 실패 응답: { code } — SQL 함수가 raise한 오류 코드
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { removeFiles, withThumbs } from './photos.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Extra = (userId: string) => Promise<unknown>;

/** 토큰의 sub. 서명은 SQL 함수를 부를 때 이미 검증됐다 */
function subOf(auth: string): string {
  const payload = auth.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(atob(payload)).sub;
}

export function serveUserAction(rpc: string, params: readonly string[], extra?: Extra) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    const auth = req.headers.get('Authorization');
    if (!auth) return Response.json({ code: 'not_member' }, { status: 401, headers: CORS });

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const args = Object.fromEntries(params.filter((p) => body[p] !== undefined).map((p) => [p, body[p]]));
    const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false },
    });
    const { data, error } = await user.rpc(rpc, args);
    if (error) return Response.json({ code: error.message }, { status: 400, headers: CORS });

    const cleanup = Promise.all([removeFiles('entry-photos', withThumbs((data as string[]) ?? [])), extra?.(subOf(auth))]).catch(
      (e) => console.error('cleanup failed', e),
    );
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(cleanup);
    else await cleanup;
    return Response.json({ ok: true }, { headers: CORS });
  });
}
