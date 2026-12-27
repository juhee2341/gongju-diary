/** [E3] 내 일기 사진 원본을 기기 앨범 "공주일기"에 저장 */
import { File, Paths } from 'expo-file-system';
import { Album, Asset, requestPermissionsAsync } from 'expo-media-library';
import { ko } from '@/copy/ko';
import { photoUrls } from '@/features/entry/api';
import { withoutLock } from '@/features/lock/external';

export type SaveResult = { status: 'denied' } | { status: 'done'; saved: number; failed: number };

export async function savePhotosToAlbum(paths: string[], onProgress: (done: number) => void): Promise<SaveResult> {
  const perm = await withoutLock(() => requestPermissionsAsync(false, ['photo']));
  if (!perm.granted) return { status: 'denied' };

  const urls = await photoUrls(paths);
  let album = await Album.get(ko.appName);
  let saved = 0;
  for (const [i, url] of urls.entries()) {
    const file = new File(Paths.cache, `gongju-save-${i}.jpg`);
    try {
      if (!url) throw new Error('no url');
      await File.downloadFileAsync(url, file, { idempotent: true });
      if (album) await Asset.create(file.uri, album);
      else album = await Album.create(ko.appName, [file.uri]);
      saved += 1;
    } catch {
      // 한 장이 실패해도 나머지는 계속 저장하고 실패한 수를 알린다
    } finally {
      if (file.exists) file.delete();
    }
    onProgress(i + 1);
  }
  return { status: 'done', saved, failed: paths.length - saved };
}
