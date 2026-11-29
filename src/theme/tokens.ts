/**
 * 디자인 토큰 — 값은 design/assets/theme/tokens.ts(2026-11-29 확정)를 그대로 옮긴다.
 * 역할 설명은 docs/spec.md '디자인 방향', 규격은 docs/design.md. 화면은 역할 이름만 쓴다.
 * 명도 대비: 본문·보조·버튼 글자 조합은 라이트·다크 모두 4.5:1 이상.
 */
import type { CoverColorKey } from '@/constants/policy';
import type { Emotion } from '@/constants/emotions';
import type { AvatarArt } from '@/theme/avatars';

export type ColorRole =
  | 'background'
  | 'surface'
  | 'primary'
  | 'onPrimary'
  | 'primarySoft'
  /** primarySoft·surface 위의 분홍 글자와 아이콘 */
  | 'primaryText'
  | 'text'
  | 'textSub'
  | 'accent'
  | 'onAccent'
  | 'locked'
  | 'danger'
  /** 카드 테두리·딱딱한 그림자 */
  | 'line'
  /** 점선·레이스·버튼 그림자 */
  | 'deco'
  /** 아이콘·버튼의 자두색 외곽선(라이트·다크 같음) */
  | 'outline'
  /** outline 배경(토스트) 위 글자 */
  | 'onOutline'
  /** 시트·다이얼로그 뒤 어둡게 */
  | 'scrim';

export type Palette = Record<ColorRole, string> & {
  cover: Record<CoverColorKey, string>;
  emotion: Record<Emotion, string>;
};

/** 감정 색: 점·막대에만 쓰고 글자색으로 쓰지 않는다 */
const emotionColors: Record<Emotion, string> = {
  happy: '#F6C445',
  excited: '#F0568A',
  proud: '#B87FD6',
  love: '#FF9DBB',
  calm: '#7FC4AA',
  soso: '#BFB5C3',
  tired: '#8C86CC',
  sad: '#5E9FD8',
  angry: '#C8323F',
  worried: '#A67C5B',
};

const coverColors: Record<CoverColorKey, string> = {
  cover_1: '#F7A8BF',
  cover_2: '#C93668',
  cover_3: '#FFC2A6',
  cover_4: '#FBE3A1',
  cover_5: '#BFE3D0',
  cover_6: '#BFD8F2',
  cover_7: '#D5C2EE',
  cover_8: '#A9737A',
};

const SCRIM = 'rgba(53,20,36,0.5)';

const light: Palette = {
  background: '#FFF3F6',
  surface: '#FFFFFF',
  primary: '#C93668',
  onPrimary: '#FFFFFF',
  primarySoft: '#FFDCE6',
  primaryText: '#A82357',
  text: '#4A2233',
  textSub: '#865064',
  accent: '#F9D56E',
  onAccent: '#4A2233',
  locked: '#F1E3E8',
  danger: '#A8173A',
  line: '#F2B8CA',
  deco: '#F58FB0',
  outline: '#4A2233',
  onOutline: '#FFFFFF',
  scrim: SCRIM,
  cover: coverColors,
  emotion: emotionColors,
};

const dark: Palette = {
  background: '#271420',
  surface: '#391D2C',
  primary: '#FF93B6',
  onPrimary: '#3A0F22',
  primarySoft: '#5B2941',
  primaryText: '#FF93B6',
  text: '#FFEAF0',
  textSub: '#DCAEBE',
  accent: '#E9C66B',
  onAccent: '#3A1F10',
  locked: '#4A323C',
  danger: '#FF97A6',
  line: '#6E3A52',
  deco: '#C4658A',
  outline: '#4A2233',
  onOutline: '#FFFFFF',
  scrim: SCRIM,
  cover: coverColors,
  emotion: emotionColors,
};

export const palettes = { light, dark } as const;
export type Scheme = keyof typeof palettes;

/** 아바타 그림 배경(라이트·다크 같음) */
export const avatarBackgrounds: Record<AvatarArt, string> = {
  crown: '#FFDCE6',
  princess: '#FFF0C9',
  unicorn: '#E9DDF8',
  blossom: '#E3F3EC',
  ribbon: '#FFDCE6',
  heart: '#E9DDF8',
  strawberry: '#FFE9D9',
  cupcake: '#E1EEFA',
  moon: '#DCD6F3',
  star: '#E1EEFA',
  rainbow: '#FFF0C9',
  butterfly: '#E3F3EC',
  bunny: '#FFDCE6',
  cat: '#E9DDF8',
  bear: '#FFF0C9',
  peach: '#E3F3EC',
  tulip: '#FFE9D9',
  bubble: '#FFDCE6',
  gem: '#E9DDF8',
  wand: '#DCD6F3',
  castle: '#E1EEFA',
  cake: '#E3F3EC',
  ballet: '#FFF0C9',
  chick: '#E1EEFA',
};

/** 모서리: 카드 16, 버튼 24, 시트 28, 입력 16 */
export const radius = { card: 16, button: 24, sheet: 28, input: 16, chip: 12, full: 999 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** 글자 크기: 보조·칩 12~13, 본문 15, 작은 버튼 15, 버튼 18, 상단 바 19, 제목 20~24 */
export const fontSize = { caption: 12, sub: 13, body: 15, button: 18, bar: 19, title: 20, heading: 24, display: 32 } as const;

/** 본문 줄 간격 비율(약 1.45). 편지지 줄 간격은 policy의 값 */
export const lineHeightRatio = 1.45;

/**
 * 글꼴(@expo-google-fonts, 모두 OFL). Jua·Gowun Dodum은 굵기가 하나라 fontWeight를 주지 않는다.
 * title: 화면 제목·카드 제목·버튼·탭 / body: 본문·입력·보조 / hand: 손글씨 포인트(시안에 쓰인 곳만)
 */
export const fonts = { title: 'Jua_400Regular', body: 'GowunDodum_400Regular', hand: 'Gaegu_700Bold' } as const;

/** 테두리 두께: 카드 1.5, 버튼 2 */
export const stroke = { thin: 1.5, bold: 2 } as const;

/** 딱딱한 그림자(blur 0) 아래로 내리는 거리: 카드 3, 버튼 4 */
export const shadowOffset = { card: 3, button: 4 } as const;

/** 브랜드 화면(A1 스플래시, A2 잠금): 줄무늬 배경. 네이티브 스플래시 배경(app.json)과 같은 값. 라이트·다크 같음 */
export const brand = { stripeBase: '#F58FB0', stripe: '#F79DBA', stripeWidth: 24 } as const;
