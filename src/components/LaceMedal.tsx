/** 레이스 메달: 물결 테두리 원(surface, outline 외곽선) 안에 그림 — A1 스플래시·빈 상태 */
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

const BUMPS = 18;
const BUMP_DEPTH = 0.06;
const STROKE_RATIO = 0.015;

function scallop(size: number, stroke: number): string {
  const c = size / 2;
  const r = c - stroke - size * BUMP_DEPTH;
  const step = (Math.PI * 2) / BUMPS;
  const bump = (r * step) / 2;
  let d = '';
  for (let i = 0; i <= BUMPS; i++) {
    const x = c + r * Math.cos(i * step);
    const y = c + r * Math.sin(i * step);
    d += i === 0 ? `M${x} ${y}` : ` A${bump} ${bump} 0 0 1 ${x} ${y}`;
  }
  return d + ' Z';
}

export function LaceMedal({ size, fill, stroke: line, children }: { size: number; fill?: string; stroke?: string; children: ReactNode }) {
  const { colors } = useTheme();
  const stroke = Math.max(2, size * STROKE_RATIO);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Path d={scallop(size, stroke)} fill={fill ?? colors.surface} stroke={line ?? colors.outline} strokeWidth={stroke} strokeLinejoin="round" />
      </Svg>
      {/* View로 감싸야 웹에서도 절대 위치 배경 위에 그려진다 */}
      <View>{children}</View>
    </View>
  );
}
