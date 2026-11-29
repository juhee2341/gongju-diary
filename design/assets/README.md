# 공주일기 디자인 에셋

- logo/ : 워드마크(장식/기본/단색), 심볼. 글자를 직접 그린 패스라 폰트 없이 쓸 수 있어요.
- app-icon/ : iOS·스토어용 icon.png(1024), 안드로이드 adaptive 전경/배경, 스플래시 심볼, 알림 아이콘(흰색 단색)
- icons/emotion 10, icons/reaction 6, icons/avatar 24, icons/ui : 모두 SVG. ui는 currentColor라 색을 코드에서 지정해요.
- illust/ : 온보딩·빈 상태 그림
- theme/tokens.ts : src/theme/tokens.ts에 넣는 라이트·다크, 감정 10색, 커버 8색
- theme/avatar-map.json : DB의 avatar_emoji 값 -> 아바타 그림 파일 이름

글꼴(모두 Google Fonts, OFL): Jua(제목), Gowun Dodum(본문), Gaegu(손글씨 포인트).
SVG를 React Native에서 쓰려면 react-native-svg와 react-native-svg-transformer가 필요해요.
