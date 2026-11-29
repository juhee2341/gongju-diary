/**
 * 글꼴을 입힌 Text·TextInput — docs/design.md '글꼴'.
 * 기본은 본문 글꼴(Gowun Dodum). 굵게(fontWeight 600 이상)를 준 글자는 제목 글꼴(Jua)로 바꾸고
 * fontWeight는 지운다(두 글꼴 모두 굵기가 하나). fontFamily를 직접 주면 그대로 둔다.
 */
import type { ComponentProps } from 'react';
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextStyle,
  type StyleProp,
} from 'react-native';
import { fonts } from '@/theme/tokens';

const BOLD = new Set(['600', '700', '800', '900', 'bold']);

export function withFont(style: StyleProp<TextStyle>): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return flat;
  const { fontWeight, ...rest } = flat;
  const bold = fontWeight !== undefined && BOLD.has(String(fontWeight));
  return { ...rest, fontFamily: bold ? fonts.title : fonts.body };
}

/** ref는 React 19 방식(일반 prop)으로 그대로 넘긴다 */
export function Text({ style, ...props }: ComponentProps<typeof RNText>) {
  return <RNText {...props} style={withFont(style)} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={withFont(style)} />;
}
