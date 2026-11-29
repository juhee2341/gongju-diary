/** 리액션 6종 — docs/spec.md '리액션 6종'. 라벨은 copy/ko.ts, 그림은 assets/icons/reaction/{키}.svg */
export const REACTIONS = ['heart', 'crown', 'laugh', 'hug', 'wow', 'sparkle'] as const;
export type Reaction = (typeof REACTIONS)[number];

