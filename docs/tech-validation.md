# 착수 첫 주 기술 검증 결과

기준: [spec.md '착수 첫 주 기술 검증'](spec.md#착수-첫-주-기술-검증) · 작성일 2026-11-25

Supabase dev 프로젝트(`gongju-diary-dev`, 서울)는 만들었고, 실기기·Docker·Android SDK·Xcode가 없는 환경에서 확인할 수 있는 것과 없는 것을 나눠 적었다. "대기" 항목은 아래 '확인 방법'대로 실기기와 Supabase dev 프로젝트에서 확인한 뒤 이 표와 spec.md를 고친다.

| # | 항목 | 상태 | 지금까지 확인한 것 | 남은 확인 방법 |
| --- | --- | --- | --- | --- |
| 1 | 익명 → 구글 linkIdentity, 다른 기기에서 같은 사용자 | 대기 | dev 프로젝트에 익명 로그인·수동 연결 켬(`supabase config push`), 실서버에서 익명 가입 → complete_profile 흐름 확인 | dev 프로젝트에 구글 OAuth 등록 → 기기 A에서 익명 가입 후 `linkIdentity({ provider: 'google' })` → 기기 B에서 구글 로그인 → `auth.uid()`가 같은지 |
| 2 | iOS 애플 로그인으로 익명 계정 연결 | 대기 | 애플 개발자 계정 필요 | `expo-apple-authentication`으로 ID 토큰 받기 → `linkIdentity`가 네이티브 ID 토큰을 받는지 확인. 안 되면 `signInWithIdToken` 후 데이터 이전 방식으로 기획 수정 |
| 3 | Storage 읽기 정책에서 경로의 entry_id로 can_view_entry 호출 | **완료** | 2026-11-25 dev 프로젝트에서 확인. `entry_photo_readable(name)`이 `split_part(name, '/', 2)::uuid`로 entry_id를 꺼내 `can_view_entry`를 호출. 친구 일기 사진의 서명 URL은 내가 그날 쓰기 전에는 거부, 쓰고 나면 발급(`supabase/tests/live` 6단계) | 없음 — spec 변경 불필요 |
| 4 | 재인코딩한 JPEG에 위치 정보가 남지 않는지 | 대기 | `src/lib/image`가 `expo-image-manipulator`로 JPEG 재인코딩하고, picker에 `exif: false` | 위치 정보가 있는 사진을 실기기에서 골라 처리 → 결과 파일을 PC로 옮겨 `exiftool`로 GPS 태그 확인(iOS·안드로이드 각각) |
| 5 | Hermes에서 Intl.Segmenter | 대기(대비 완료) | `src/lib/text`가 `Intl.Segmenter`가 있으면 쓰고, 없으면 자체 분리기로 대체. 대체 분리기는 ZWJ 이모지·피부색·국기·키캡·결합 문자 테스트 통과 | 개발 빌드에서 `hasIntlSegmenter` 값을 출력. false면 대체 분리기를 유지하고, 한계(드문 결합 문자)는 서버 상한으로 방어 |
| 6 | pg_cron 30분 → Edge Function → Expo Push | 대기(구현 완료) | 마이그레이션 `20261227000000_notifications.sql`과 `supabase/functions/send_push` 작성. 알림 생성·발송 대상 판단·리마인드 30분 창은 PGlite 테스트 통과. dev 프로젝트가 일시정지 상태라 실서버에는 아직 적용하지 못함 | 아래 '푸시 켜기' 순서대로 배포 → 실기기 푸시 수신 |
| 7 | GitHub Actions 핑으로 일시정지 방지 | **실패** | 3일마다 REST 핑이 11-28, 12-01, 12-04에 성공했는데도 12-04~12-07 사이에 프로젝트가 일시정지됨(12-07부터 핑이 `Could not resolve host`로 실패, 12-27 상태 INACTIVE) | 3일 간격 핑만으로는 부족. 프로젝트를 복구한 뒤 핑 간격을 줄여(예: 매일) 다시 확인하고, 결과에 따라 spec의 KEEPALIVE를 수정 |

## 푸시 켜기 (6번, 프로젝트마다 한 번)

1. 프로젝트가 일시정지 상태면 Supabase 대시보드에서 Restore
2. `pnpm exec supabase db push --remote`
3. 임의의 긴 문자열로 시크릿을 만들어 두 곳에 같은 값으로 등록한다(저장소에 커밋하지 않는다)
   - Edge Function: `pnpm exec supabase secrets set PUSH_SECRET=<값>`
   - SQL Editor: `select vault.create_secret('<값>', 'push_secret');`
4. SQL Editor: `select vault.create_secret('https://<ref>.supabase.co/functions/v1/send_push', 'push_function_url');`
5. `pnpm exec supabase functions deploy --use-api` (모든 함수. JWT 확인 설정은 `supabase/config.jsonc`의 functions에 있다). 9단계부터 내보내기·나가기·삭제는 이 배포가 되어 있어야 동작한다
6. `pnpm test:live`
7. 앱: `eas init`으로 app.json `extra.eas.projectId`를 채우고, iOS는 APNs 키·안드로이드는 FCM 키를 EAS에 등록한 뒤 실기기에서 수신 확인

시크릿을 등록하기 전에는 알림 목록만 쌓이고 푸시는 건너뛴다.

## 기획 반영이 필요할 수 있는 점

- 1·2번 결과에 따라 A3 "이전 계정 불러오기"와 G1 계정 연결 방식이 바뀔 수 있다. 지금은 해당 버튼이 "계정 연결은 준비 중이에요" 토스트만 띄운다.
- 문의 이메일, 약관·개인정보처리방침 주소, 스토어 주소가 정해지지 않아 `src/constants/app.ts`에 빈 값으로 두었다. A1의 "문의하기"·"업데이트하기", A3의 약관 "보기"가 이 값을 쓴다(약관 주소가 비어 있으면 시트 안에 안내 문구 표시).
