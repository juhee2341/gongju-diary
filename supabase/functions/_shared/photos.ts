/** Storage 사진 삭제 — spec '삭제 처리 순서' 5번. 실패한 파일은 purge_photos가 다음 날 정리한다 */
import { createClient } from 'npm:@supabase/supabase-js@2';

/** Storage remove 한 번에 보내는 파일 수 */
const BATCH = 100;

export const adminClient = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

/** {n}.jpg → 원본과 {n}_thumb.jpg */
export const withThumbs = (paths: string[]) => paths.flatMap((p) => [p, p.replace(/\.jpg$/, '_thumb.jpg')]);

export async function removeFiles(bucket: string, paths: string[]): Promise<number> {
  const storage = adminClient().storage.from(bucket);
  let removed = 0;
  for (let i = 0; i < paths.length; i += BATCH) {
    const batch = paths.slice(i, i + BATCH);
    const { error } = await storage.remove(batch);
    if (error) console.error(`remove ${bucket} failed`, error.message);
    else removed += batch.length;
  }
  return removed;
}
