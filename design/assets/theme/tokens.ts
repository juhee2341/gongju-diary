// 공주일기 디자인 토큰. 화면에서는 역할 이름으로만 사용한다.
export const colors = {
  light: {
    background: '#FFF3F6',
    surface: '#FFFFFF',
    primary: '#C93668',
    onPrimary: '#FFFFFF',
    primarySoft: '#FFDCE6',
    text: '#4A2233',
    textSub: '#865064',
    accent: '#F9D56E',
    onAccent: '#4A2233',
    locked: '#F1E3E8',
    danger: '#A8173A',
    line: '#F2B8CA',
    deco: '#F58FB0',
    primaryText: '#A82357',
    outline: '#4A2233',
  },
  dark: {
    background: '#271420',
    surface: '#391D2C',
    primary: '#FF93B6',
    onPrimary: '#3A0F22',
    primarySoft: '#5B2941',
    text: '#FFEAF0',
    textSub: '#DCAEBE',
    accent: '#E9C66B',
    onAccent: '#3A1F10',
    locked: '#4A323C',
    danger: '#FF97A6',
    line: '#6E3A52',
    deco: '#C4658A',
    primaryText: '#FF93B6',
    outline: '#4A2233',
  },
} as const;

export const emotionColors = {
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
} as const;

export const coverColors = {
  cover_1: '#F7A8BF',
  cover_2: '#C93668',
  cover_3: '#FFC2A6',
  cover_4: '#FBE3A1',
  cover_5: '#BFE3D0',
  cover_6: '#BFD8F2',
  cover_7: '#D5C2EE',
  cover_8: '#A9737A',
} as const;

export const avatarBackgrounds = {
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
} as const;

export const radius = { card: 16, button: 24, sheet: 28, input: 16 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const fonts = { title: 'Jua_400Regular', body: 'GowunDodum_400Regular', hand: 'Gaegu_700Bold' } as const;
