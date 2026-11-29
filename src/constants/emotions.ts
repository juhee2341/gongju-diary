/** 감정 10종 — docs/spec.md '감정 10종'. 라벨은 copy/ko.ts, 색은 theme/tokens.ts, 그림은 assets/icons/emotion/{키}.svg */
export const EMOTIONS = [
  'happy',
  'excited',
  'proud',
  'love',
  'calm',
  'soso',
  'tired',
  'sad',
  'angry',
  'worried',
] as const;
export type Emotion = (typeof EMOTIONS)[number];

