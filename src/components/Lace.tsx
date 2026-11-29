/**
 * 레이스: 상단 바 아래·하단 탭 위·바텀시트 위의 물결 가장자리 — docs/design.md '부품'.
 * 한 칸 폭 약 22, 높이 11(시트 13), 칸마다 deco 점(r 1.8). fill은 붙어 있는 면의 색.
 */
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

const CELL = 22;
const DOT_R = 1.8;
const DOT_Y = 0.45;

type Props = {
  /** down: 면 아래로 늘어진 물결(상단 바 아래) / up: 면 위로 솟은 물결(하단 탭·시트 위) */
  direction?: 'down' | 'up';
  height?: number;
  fill?: string;
};

export function Lace({ direction = 'down', height = 11, fill }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const n = Math.max(1, Math.round(width / CELL));
  const w = width / n;
  let d = `M0 0 H${width}`;
  for (let i = n - 1; i >= 0; i--) d += ` A${w / 2} ${height} 0 0 1 ${i * w} 0`;
  d += ' Z';
  return (
    <View
      onLayout={onLayout}
      pointerEvents="none"
      aria-hidden
      style={{ height, transform: direction === 'up' ? [{ scaleY: -1 }] : undefined }}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          <Path d={d} fill={fill ?? colors.surface} />
          {Array.from({ length: n }, (_, i) => (
            <Circle key={i} cx={i * w + w / 2} cy={height * DOT_Y} r={DOT_R} fill={colors.deco} />
          ))}
        </Svg>
      )}
    </View>
  );
}
