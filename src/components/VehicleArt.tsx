import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { VehicleId } from '../lib/pricing';

const INK = '#1B191A';
const GLASS = '#8E989F';

/** Side-profile illustrations of the Fast-Ride fleet. */
export function VehicleArt({ id, width = 84, light }: { id: VehicleId; width?: number; light?: boolean }) {
  const h = width * 0.5;
  return (
    <Svg width={width} height={h} viewBox="0 0 120 60">
      <G fill={light ? '#F4F3F2' : INK}>{id === 'suburban' || id === 'escalade' ? <SUV lux={id === 'escalade'} /> : id === 'sprinter' ? <Van /> : <Bus long={id === 'coach'} party={id !== 'coach'} />}</G>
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

function Van() {
  return (
    <G>
      <Path d="M6 44 L6 30 Q7 24 14 22 L24 12 Q26 8 32 8 L110 8 Q114 8 114 12 L114 44 Z" />
      <Path d="M27 13 L40 13 L40 23 L18 23 Z" fill={GLASS} />
      {[44, 62, 80, 98].map((x) => <Rect key={x} x={x} y={13} width={14} height={10} rx={1.5} fill={GLASS} />)}
      <Wheel x={26} /><Wheel x={96} />
    </G>
  );
}

function Bus({ long, party }: { long: boolean; party: boolean }) {
  const n = long ? 6 : 5;
  return (
    <G>
      <Path d="M4 46 L4 12 Q4 6 10 6 L112 6 Q116 6 116 10 L116 46 Z" />
      <Rect x={8} y={11} width={10} height={20} rx={1.5} fill={GLASS} />
      {Array.from({ length: n }).map((_, i) => <Rect key={i} x={22 + i * (90 / n)} y={11} width={90 / n - 4} height={13} rx={1.5} fill={party ? '#7A6F8C' : GLASS} />)}
      {party && <Rect x={22} y={27} width={90} height={2} fill="#C8C3BD" />}
      <Wheel x={24} /><Wheel x={96} />{long && <Wheel x={80} />}
    </G>
  );
}
