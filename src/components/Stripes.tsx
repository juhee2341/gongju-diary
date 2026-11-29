/** [A1·A2] 분홍 세로 줄무늬 배경 — docs/design.md. 24 간격으로 번갈아 칠한다 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { brand } from '@/theme/tokens';

export function Stripes() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const n = Math.ceil(size.w / (brand.stripeWidth * 2));
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: brand.stripeBase }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      pointerEvents="none"
      aria-hidden
    >
      {size.w > 0 && (
        <Svg width={size.w} height={size.h}>
          {Array.from({ length: n }, (_, i) => (
            <Rect key={i} x={i * brand.stripeWidth * 2} y={0} width={brand.stripeWidth} height={size.h} fill={brand.stripe} />
          ))}
        </Svg>
      )}
    </View>
  );
}
