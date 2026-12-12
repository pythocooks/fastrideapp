import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { VehicleId } from '../lib/pricing';

const INK = '#1B191A';
const GLASS = '#8E989F';

/** Side-profile illustration of a black Fast-Ride SUV. */
export function VehicleArt({ id, width = 84, light }: { id: VehicleId; width?: number; light?: boolean }) {
  const h = width * 0.5;
  return (
    <Svg width={width} height={h} viewBox="0 0 120 60">
      <G fill={light ? '#F4F3F2' : INK}><SUV lux={id === 'escalade'} /></G>
    </Svg>
  );
}

const Wheel = ({ x }: { x: number }) => (
  <G>
    <Circle cx={x} cy={46} r={8.5} fill={INK} />
    <Circle cx={x} cy={46} r={4} fill="#B8B3AE" />
  </G>
);

function SUV({ lux }: { lux: boolean }) {
  return (
    <G>
      <Path d="M8 44 L8 32 Q9 28 14 27 L30 25 L40 15 Q42 13 46 13 L92 13 Q97 13 99 17 L106 27 Q112 28 113 33 L113 44 Z" />
      <Path d="M43 17 L58 17 L58 26 L34 26 Z" fill={GLASS} />
      <Path d="M61 17 L77 17 L77 26 L61 26 Z" fill={GLASS} />
      <Path d="M80 17 L93 17 Q96 17 97 20 L101 26 L80 26 Z" fill={GLASS} />
      {lux && <Rect x={9} y={31} width={6} height={6} rx={1} fill="#D9D4CE" />}
      <Rect x={104} y={30} width={7} height={3} rx={1} fill="#C62828" opacity={0.8} />
      <Wheel x={30} /><Wheel x={92} />
    </G>
  );
}
