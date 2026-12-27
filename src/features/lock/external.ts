/**
 * [G2] 앱 안에서 연 시스템 화면(사진 선택, 카메라, 공유 시트, 권한 팝업)을 다녀올 때는 잠그지 않는다.
 * 안드로이드는 이런 화면이 뜨면 앱이 백그라운드가 되고, 공유 시트는 뜨자마자 끝난 것으로 알려 주어 조금 더 기다린다.
 */
const SETTLE_MS = 1000;
let open = 0;

export const isExternalOpen = () => open > 0;

export async function withoutLock<T>(run: () => Promise<T>): Promise<T> {
  open += 1;
  try {
    return await run();
  } finally {
    setTimeout(() => (open -= 1), SETTLE_MS);
  }
}
