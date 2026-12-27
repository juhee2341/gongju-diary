/**
 * 알림 문구에 쓰는 정책 상수 — 앱과 Edge Function(send_push, Deno)이 함께 가져다 쓴다.
 * 그래서 이 파일은 다른 모듈을 import하지 않는다. 앱 코드는 policy.ts를 통해 가져온다.
 */

/** [F1] 댓글 알림에 보여주는 댓글 앞부분 글자 수(grapheme) — spec '알림 종류' */
export const NOTI_EXCERPT_CHARS = 20;
