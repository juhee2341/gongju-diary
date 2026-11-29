/** 그림 부품: UI 아이콘·감정·리액션·로고·일러스트 — docs/design.md '아이콘·로고·앱 아이콘' */
import SvgRoot, { Path } from 'react-native-svg';
import type { Emotion } from '@/constants/emotions';
import type { Reaction } from '@/constants/reactions';
import { useTheme } from '@/theme/ThemeProvider';
import { emotionArt, illustArt, logoArt, reactionArt, uiIcons } from './registry';

export type IconName = keyof typeof uiIcons;
export type IllustName = keyof typeof illustArt;

/** 로고 심볼을 작게 쓸 때(이 크기 이하) symbol-small을 쓴다 */
const SMALL_SYMBOL_MAX = 48;
const ICON_DEFAULT = 24;
const ART_DEFAULT = 40;

type A11y = { label?: string };

/** role·aria-* 속성은 네이티브와 웹(react-native-svg → DOM) 모두에서 통한다 */
function a11y(label?: string) {
  return label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };
}

/** UI 아이콘(currentColor). color를 안 주면 text 색 */
export function Icon({ name, size = ICON_DEFAULT, color, label }: { name: IconName; size?: number; color?: string } & A11y) {
  const { colors } = useTheme();
  const Svg = uiIcons[name];
  return <Svg width={size} height={size} color={color ?? colors.text} {...a11y(label)} />;
}

export function EmotionIcon({ emotion, size = ART_DEFAULT, label }: { emotion: Emotion; size?: number } & A11y) {
  const Svg = emotionArt[emotion];
  return <Svg width={size} height={size} {...a11y(label)} />;
}

export function ReactionIcon({ reaction, size = ART_DEFAULT, label }: { reaction: Reaction; size?: number } & A11y) {
  const Svg = reactionArt[reaction];
  return <Svg width={size} height={size} {...a11y(label)} />;
}

/** 일기장 심볼(하트 자물쇠 일기장 + 왕관) */
export function Symbol({ size, label }: { size: number } & A11y) {
  const Svg = size <= SMALL_SYMBOL_MAX ? logoArt['symbol-small'] : logoArt.symbol;
  return <Svg width={size} height={size} {...a11y(label)} />;
}

/** 워드마크 "공주일기"(패스라 글꼴 불필요). 가로:세로 비율은 SVG viewBox를 따른다 */
export function Wordmark({ width, height, variant = 'wordmark', label }: { width: number; height: number; variant?: 'wordmark' | 'wordmark-plain' | 'wordmark-mono' } & A11y) {
  const Svg = logoArt[variant];
  return <Svg width={width} height={height} {...a11y(label)} />;
}

export function Illust({ name, size, label }: { name: IllustName; size: number } & A11y) {
  const Svg = illustArt[name];
  return <Svg width={size} height={size} {...a11y(label)} />;
}

/** 하트(icons/ui/home.svg 안의 하트 패스): 로딩 점·토스트·스위치 손잡이 */
const HEART_PATH =
  'M12 17.32 C10.56 16.36 8.8 14.98 8.8 13.64 C8.8 12.42 9.7 11.78 10.56 11.78 C11.23 11.78 11.74 12.23 12 12.94 C12.26 12.23 12.77 11.78 13.44 11.78 C14.3 11.78 15.2 12.42 15.2 13.64 C15.2 14.98 13.44 16.36 12 17.32 Z';

export function Heart({ size, color, stroke }: { size: number; color: string; stroke?: string }) {
  return (
    <SvgRoot width={size} height={size} viewBox="8.2 11.2 7.6 6.8" aria-hidden>
      <Path d={HEART_PATH} fill={color} stroke={stroke ?? color} strokeWidth={0.8} strokeLinejoin="round" />
    </SvgRoot>
  );
}
