# 디자인 규격

모양의 기준 문서. 동작·문구는 screens.md가 기준이다. 시안과 문서가 어긋나 보이면 추측하지 말고 질문한다.

- 시안: `design/screens/{이름}.png` (390×844 기준)
- 마크업: `design/html/{이름}.dc.html`. 인라인 스타일의 px를 RN의 dp로 읽는다. 구조를 그대로 베끼지 말고 치수·색 확인용으로만 쓴다
- 에셋: `design/assets/`

## 콘셉트

공주 화장대: 분홍, 리본, 레이스, 자두색(#4A2233) 외곽선. 그림은 직접 만든 SVG 세트이며 시스템 이모지·아이콘 라이브러리·그라데이션 장식을 섞지 않는다.

## 색

`design/assets/theme/tokens.ts`를 `src/theme/tokens.ts`로 옮긴다. 역할 설명은 spec.md '디자인 방향'. 본문·보조·버튼 글자 조합은 라이트·다크 모두 대비 4.5:1 이상으로 계산해 확인했다.

- primarySoft 위 분홍 글자는 `primary`가 아니라 `primaryText`
- 감정 색(emotionColors)은 점·막대에만 쓰고 글자색으로 쓰지 않는다
- DB의 `avatar_emoji` 값은 그대로 두고 `avatar-map.json`으로 그림을 고른다. 배경색은 avatarBackgrounds

## 글꼴

| 용도 | 글꼴 | 크기 |
| --- | --- | --- |
| 화면 제목·카드 제목·버튼·탭 | Jua | 15~24 |
| 본문·입력 | Gowun Dodum | 14~16, line-height 약 1.45 |
| 보조 문구·칩 | Gowun Dodum | 12~13 |
| 손글씨 포인트(드물게) | Gaegu 700 | 시안에 쓰인 곳만 |

Jua·Gowun Dodum은 굵기가 하나라 fontWeight를 주지 않는다.

## 모양

| 항목 | 값 |
| --- | --- |
| 모서리 | 카드 16, 버튼 24~26, 시트 28, 입력 16 |
| 간격 | 4 / 8 / 12 / 16 / 24 / 32 |
| 카드 | surface, 1.5 line 테두리, 아래로 3 딱딱한 그림자(line, blur 0) |
| primary 버튼 | 높이 52, primary, 2 outline 테두리, 아래 4 그림자(deco), 안쪽 6에 1.5 점선(onPrimary) |
| line 버튼 | surface, 2 text 테두리, 아래 4 그림자(line) |
| soft 버튼 | primarySoft, 1.5 deco 테두리, primaryText |
| 비활성 버튼 | locked, 2 line 테두리, textSub |
| danger 버튼 | danger, 2 outline 테두리 |
| 작은 버튼 | 높이 44, 글자 15 |
| 터치 영역 | 최소 44×44 |

## 부품

`design/screens/Components.png`, `Icons.png`, `Main.png`(브랜드)를 함께 본다. `src/components/`에 먼저 만들고 화면에서 재사용한다.

- **레이스**: 상단 바 아래·하단 탭 위·바텀시트 위의 물결 가장자리. 한 칸 폭 약 22, 높이 11(시트 13), 칸마다 deco 점(r 1.8)
- **상단 바**: surface + 레이스, 좌우 44 아이콘 버튼, 가운데 Jua 19
- **하단 탭**: 홈·알림·설정. 선택 탭은 56×30 primarySoft 알약 + primaryText. 알림 배지 18
- **아바타**: 원형, 1.5 outline. 탈퇴·미작성은 흐림 + 흑백
- **칩**: 높이 약 22, 12px. soft / accent / line / primary / locked
- **스위치**: 52×30, 손잡이 안 하트
- **세그먼트**: surface 알약 안 3칸, 선택 칸 primary
- **다이얼로그**: 위에 리본이 걸친 카드, 2 outline, 모서리 24, 버튼 2개
- **토스트**: #4A2233 배경, 흰 글자, 1.5 분홍 테두리, 하트
- **사진 자리**: 시안의 줄무늬 사진은 예시. 실제로는 썸네일

## 아이콘·로고·앱 아이콘

- `icons/emotion/{감정 키}.svg`, `icons/reaction/{리액션 키}.svg`: spec.md 키와 파일 이름이 같다
- `icons/ui/*.svg`: currentColor. 컴포넌트에서 color로 지정
- `logo/`: 워드마크와 심볼은 패스라 글꼴이 필요 없다. 심볼은 하트 자물쇠 일기장 + 오른쪽 위 왕관. 48dp 이하로 쓸 때는 `symbol-small.svg`
- `illust/`: 온보딩·빈 상태·코드 참여 그림
- `app-icon/`: app.json의 icon, android.adaptiveIcon(foregroundImage, backgroundImage), 스플래시(splash-symbol, 배경 #F58FB0), 알림 아이콘(notification.png, 흰색 단색)

## React Native 구현 주의

- SVG는 react-native-svg + react-native-svg-transformer(metro 설정 필요)
- 안쪽 점선(stitch): CSS outline-offset이 없으므로 버튼 안에 절대 위치의 점선 View를 겹친다
- 딱딱한 그림자: boxShadow를 지원하는 SDK면 사용하고, 아니면 뒤에 같은 모양 View를 겹친다. Android elevation으로 대신하지 않는다
- 한 변만 점선(구분선)은 플랫폼마다 안 그려질 수 있어 SVG Line으로 그린다
- 줄무늬 배경·편지지 줄·레이스는 react-native-svg. 편지지 줄 간격 32 = 본문 lineHeight 32 (글꼴 확대 시 함께 키운다)
- 잠긴 카드의 흐린 줄은 blur 라이브러리 없이 반투명 deco 막대로 그린다. 실제 본문을 가려서 만들지 않는다(서버가 주지 않음)
- 시트·다이얼로그 뒤 어둡게: rgba(53,20,36,0.5)
- 시스템 글꼴 확대를 고려해 고정 높이 대신 최소 높이. 감정 5열·6열 줄은 라벨이 잘리지 않는지 확인

## 화면별 시안

| 화면 | 시안 |
| --- | --- |
| A1 | A1-Splash |
| A2 | A2-Lock |
| A3 | A3-Onboarding, A3-Terms |
| A4 | A4-Profile |
| B1 | B1-Home(첫 화면), B1-Scroll(전체 순서), B1-Pick(어디에 쓸까요), B1-Empty |
| B2 | B2-Create |
| B3 | B3-Join |
| B4 | B4-Waiting |
| C1 | C1-Week |
| C2 | C2-Month |
| C3 | C3-Year |
| C4 | C4-Locked, C4-Open(반응 선택줄 열린 상태) |
| D1 | D1-Write, D1-Empty |
| D2 | D2-Detail |
| E1 | E1-Settings |
| E2 | E2-Members |
| E3 | E3-Leave |
| F1 | F1-Notifications |
| G1 | G1-Settings |
| G2 | G2-AppLock |
| G3 | G3-NotiSettings |
| G4 | G4-Blocked, G4-Delete |
| 다크 모드 | Dark-B1, Dark-C4, Dark-D2 |

시안이 없는 상태(로딩 스켈레톤, 오프라인, 오류, 일부 바텀시트, B1 오늘 카드 완료 상태)는 screens.md 설명과 위 부품 규격으로 만든다.

## 코드 반영 (2026-11-29)

design.md 규격이 코드 어디에 있는지. 화면 작업 때 여기 있는 부품을 먼저 쓴다.

| 규격 | 코드 |
| --- | --- |
| 색·감정·커버·아바타 배경·모서리·간격·글꼴·테두리·그림자 | `src/theme/tokens.ts` (`palettes`, `avatarBackgrounds`, `radius`, `spacing`, `fontSize`, `fonts`, `stroke`, `shadowOffset`, `brand`) |
| 아바타 이모지 → 그림 | `src/theme/avatar-map.json`, `src/theme/avatars.ts`(`avatarArtOf`) |
| 글꼴 적용 | `src/components/Text.tsx` — 기본 Gowun Dodum, fontWeight 600 이상은 Jua로 바꾸고 fontWeight 제거. 글꼴 로딩은 `app/_layout.tsx` |
| SVG | `assets/icons·illust·logo`(design/assets 복사본), `src/components/art/registry.ts`(목록), `src/components/art/index.tsx`(`Icon`, `EmotionIcon`, `ReactionIcon`, `Symbol`, `Wordmark`, `Illust`, `Heart`). metro: `metro.config.js` |
| 버튼(primary·line·soft·danger·비활성·작은) | `src/components/Button.tsx` |
| 카드·딱딱한 그림자 | `src/components/Card.tsx` (`Card`, `hardShadow`) |
| 칩 | `src/components/Chip.tsx` |
| 레이스 | `src/components/Lace.tsx` |
| 상단 바·스택 헤더 | `src/components/TopBar.tsx` (`TopBar`, `IconButton`, `StackHeader`) |
| 하단 탭·표시 규칙·알림 배지 | `src/components/TabBar.tsx` (`isTabBarVisible`) |
| 스위치(52×30, 손잡이 하트) | `src/components/Switch.tsx` |
| 라디오·세그먼트·처리 중 덮개 | `Radio.tsx`, `Segment.tsx`, `BusyOverlay.tsx` |
| PIN 입력(하트 4칸 + 키패드 72 원) | `src/components/PinPad.tsx` |
| 바텀시트·토스트·오프라인 배너 | `BottomSheet.tsx`, `Toast.tsx`, `OfflineBanner.tsx` |
| 아바타 | `src/components/AvatarView.tsx` |
| 줄무늬 배경·레이스 메달 | `Stripes.tsx`, `LaceMedal.tsx` |
| 앱 아이콘·스플래시 | `app.json` (`assets/app-icon/*`, expo-splash-screen 배경 #F58FB0) |
| [B1] 오늘 카드·어디에 쓸까요·지난 오늘 | `src/features/home/` (`TodayCard`, `PickDiarySheet`, `MemoryCard`, 계산은 `memory.ts`) |
| [C1] 오늘 현황 카드 | `src/features/archive/TodayStatusCard.tsx` (판단은 `todayStatus.ts`) |
| [C4] 카드에서 바로 반응 | `src/features/entry/CardReactions.tsx` (규칙은 `reactionRule.ts`) |
| [D1] 감정 5×2·사진 칸 88 | `EmotionPicker.tsx`, `PhotoSlots.tsx` |

### 아직 시안대로 맞추지 않은 것

공통 부품·토큰·글꼴·아이콘은 모든 화면에 적용됐지만, 아래는 화면별로 시안과 비교하며 맞춰야 한다. 작업할 때 이 목록에서 지운다.

- 부품: E1·B2 늦게 쓰기 기간을 `Segment`로 바꾸기, 리본 다이얼로그(지금은 시스템 Alert), 스켈레톤, 빈 상태 메달 그림
- 화면 배치: 각 화면의 카드·버튼 배치를 시안 PNG와 비교해 조정(B1 카드 커버 그림, C4 잠긴 카드 흐린 줄, D1 편지지 줄 등)
- D1 편지지 줄(줄 간격 32 = 본문 lineHeight), 시안의 "다른 질문" 위치
