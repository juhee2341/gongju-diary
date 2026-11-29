# 공주일기

React Native(Expo) 교환일기 앱. 하루 한 편 짧은 일기를 쓰고, 그날 내 일기를 써야 같은 날 다른 멤버의 일기가 열린다.

## 기준 문서

- `docs/spec.md`: 요구사항, 용어, 정책 상수, 열람 규칙, 데이터 구조(RLS·오류 코드·푸시), 기술 스택, 개발 로드맵, 검수 시나리오, 운영 정책
- `docs/screens.md`: 22개 화면(A1~G4)의 진입·배치·상태·동작·엣지 케이스·데이터, 공통 규칙
- `docs/design.md`: 색·글꼴·모서리·부품 규격, 아이콘 사용법, React Native 구현 주의점, 화면별 시안 파일, **코드에서 쓰는 부품 목록**
- `design/screens/*.png`: 화면 시안(390×844). `design/html/`: 같은 시안의 마크업(치수·색 확인용). `design/assets/`: 로고·앱 아이콘·SVG·토큰 원본
- `docs/ux-research.md`, `docs/CHANGES.md`: 참고용 배경 자료(구현 기준 아님)

동작·문구·데이터는 spec.md와 screens.md를, 모양은 design.md와 시안을 따른다. 시안 속 이름·일기 내용은 예시이므로 코드에 넣지 않는다.

작업 전에 관련 섹션을 먼저 읽는다. 문서와 코드가 다르면 문서를 따르고, 문서가 모호하거나 서로 충돌하면 추측하지 말고 질문한다.

## 작업 순서

`docs/spec.md`의 '개발 로드맵' 1~11단계 순서대로 진행한다. 첫 작업은 '착수 첫 주 기술 검증' 7개 항목이며, 결과는 문서에 반영할 수 있도록 보고한다. 각 단계가 끝나면 해당하는 '검수 시나리오'(T1~T31)로 확인한다.

## 규칙

- 숫자와 문구를 코드에 직접 쓰지 않는다. 정책 상수는 `src/constants/policy.ts`, 문구와 오류 코드 문구는 `src/copy/ko.ts`에서만 가져온다
- 색은 역할 이름(primary, danger 등)으로만 쓰고 실제 값은 `src/theme/tokens.ts`에 둔다. 값은 `design/assets/theme/tokens.ts`(확정본)와 같아야 한다
- 날짜 계산은 `src/lib/date`에서만 한다. "오늘"은 사용자 현지 날짜이고 서버는 user_settings.timezone으로 계산한다
- 글자 수는 grapheme 단위로 센다
- 열람 규칙은 반드시 서버(RLS, can_view_entry)에서 강제한다. 앱 쪽 숨김만으로 처리하지 않는다
- DB 변경은 `supabase/migrations`의 마이그레이션 파일로만 한다
- 이슈·커밋·주석에 화면 ID를 붙인다(예: `[C4] 잠긴 카드`)
- 모든 도구와 서비스는 무료 범위 안에서 쓴다(`docs/spec.md` '무료 운영')

## 디자인 규칙 (화면을 만들거나 고칠 때마다)

- 화면 작업 전에 `docs/design.md`의 해당 시안(`design/screens/{화면}.png`)을 열어 보고, 치수·색은 `design/html/{화면}.dc.html`에서 확인한다(px = dp)
- 새로 그리지 말고 `src/components/`의 공통 부품을 먼저 쓴다: `Button`(primary·line·soft·danger·text, small), `Card`, `Chip`, `Lace`, `TopBar`/`IconButton`, `TabBar`, `BottomSheet`, `Toast`, `AvatarView`, `LaceMedal`, `Stripes`, 그림은 `components/art`(`Icon`, `EmotionIcon`, `ReactionIcon`, `Symbol`, `Wordmark`, `Illust`, `Heart`). 부품이 없으면 design.md '부품' 규격대로 `src/components/`에 먼저 만든다
- 아이콘·그림은 `assets/`(= `design/assets/`에서 가져온 SVG)만 쓴다. 시스템 이모지·아이콘 라이브러리·그라데이션 장식으로 대신하지 않는다. DB의 `avatar_emoji`는 값만 저장하고 그림은 `src/theme/avatar-map.json`으로 고른다
- 글자는 `react-native`가 아니라 `@/components/Text`의 `Text`·`TextInput`을 쓴다(본문 Gowun Dodum, 굵게 지정 시 Jua). 글꼴 이름은 `fonts` 토큰으로만 쓴다
- 모서리·간격·테두리·그림자는 `radius`·`spacing`·`stroke`·`shadowOffset` 토큰으로 쓴다. 그림자는 blur 0 딱딱한 그림자(`hardShadow`), Android elevation 금지
- 라이트·다크 둘 다 확인한다(다크 시안: Dark-B1, Dark-C4, Dark-D2). primarySoft 위 분홍 글자는 `primaryText`, 감정 색은 점·막대에만
- 하단 탭은 B1, C1~C4, F1, G1에서만 보인다(`TabBar`의 `isTabBarVisible`). 새 하위 화면을 추가하면 이 규칙을 확인한다
- 화면을 만든 뒤 해당 시안 PNG와 나란히 비교하고, 다른 점을 PR '기획과 다르게 한 것'에 적는다
- 시안·에셋이 새로 오면(handoff) `design/`을 교체하고, 바뀐 SVG는 `assets/`에 복사한 뒤 `src/components/art/registry.ts`의 목록을 맞춘다. 토큰이 바뀌면 `src/theme/tokens.ts`를 갱신한다

## 협업 방식 (혼자라도 팀처럼)

- 로드맵 단계·버그는 GitHub 이슈로 관리한다(라벨: roadmap, server, app, chore, verification, bug, web-only)
- 이슈마다 브랜치를 만든다: `feat/step-3-entries`, `fix/terms-precheck`, `chore/...`
- 커밋 메시지·PR은 한국어, 화면 ID를 붙인다. PR 본문에 `Closes #이슈`
- 머지 전 확인: CI(타입 체크·테스트·번들) 통과, 새 마이그레이션은 dev에 적용 후 `pnpm test:live` 통과
- 단계가 끝나면 README '진행 상황'과 docs/tech-validation.md를 갱신한다
