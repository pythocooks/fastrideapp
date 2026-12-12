import React from 'react';
import Svg, { Rect, Path } from 'react-native-svg';

/** Top-down black SUV used for vehicles on the map. Points "up" (north) at rotation 0. */
export function CarGlyph({ size = 34 }: { size?: number }) {
  return (
    <Svg width={size * 0.55} height={size} viewBox="0 0 22 40">
      <Rect x={1} y={1} width={20} height={38} rx={5} fill="#1B191A" stroke="#FFFFFF" strokeWidth={1.5} />
      <Path d="M4 10 Q11 6 18 10 L17 15 Q11 13 5 15 Z" fill="#6E6A6C" />
      <Path d="M5 30 Q11 32 17 30 L18 34 Q11 36 4 34 Z" fill="#6E6A6C" />
      <Rect x={5} y={16} width={12} height={13} rx={2} fill="#2E2B2D" />
    </Svg>
  );
}
