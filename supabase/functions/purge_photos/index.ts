/**
 * 고아 사진 정리 — pg_cron(run_purge_photos)이 매일 부른다. ORPHAN_CLEANUP 24시간.
 * 인증: x-push-secret 헤더 = PUSH_SECRET(send_push와 같은 값)
 */
import { adminClient, removeFiles } from '../_shared/photos.ts';

type Orphan = { bucket: string; path: string };

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) return new Response('forbidden', { status: 403 });

  const { data, error } = await adminClient().rpc('orphan_photos');
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const byBucket = new Map<string, string[]>();
  for (const o of data as Orphan[]) byBucket.set(o.bucket, [...(byBucket.get(o.bucket) ?? []), o.path]);
  let removed = 0;
  for (const [bucket, paths] of byBucket) removed += await removeFiles(bucket, paths);
  return Response.json({ removed });
});
