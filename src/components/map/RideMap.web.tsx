import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../../lib/theme';
import { DEFAULT_PICKUP, LatLng } from '../../lib/places';
import { RideMapProps, ambientCarPositions, bearing, routePoints } from './shared';

// Web/preview renderer: a drawn map of Dallas–Fort Worth. iOS uses Apple Maps (RideMap.tsx).
type Line = { name?: string; pts: [number, number][]; w: number };
const HIGHWAYS: Line[] = [
  { name: 'I-35E', w: 7, pts: [[32.6, -96.82], [32.74, -96.81], [32.78, -96.81], [32.82, -96.85], [32.86, -96.9], [32.95, -96.92], [33.1, -96.98]] },
  { name: 'US-75', w: 7, pts: [[32.78, -96.795], [32.82, -96.79], [32.87, -96.77], [32.93, -96.75], [33.0, -96.71], [33.2, -96.65]] },
  { name: 'I-30', w: 7, pts: [[32.75, -97.4], [32.75, -97.1], [32.765, -96.9], [32.775, -96.8], [32.79, -96.6]] },
  { name: 'I-635', w: 7, pts: [[32.9, -97.03], [32.91, -96.97], [32.925, -96.9], [32.92, -96.77], [32.89, -96.68], [32.8, -96.64], [32.7, -96.64]] },
  { name: 'Dallas N Tollway', w: 6, pts: [[32.79, -96.808], [32.83, -96.815], [32.9, -96.825], [32.97, -96.83], [33.08, -96.83], [33.2, -96.83]] },
  { name: 'SH-114', w: 6, pts: [[32.82, -96.85], [32.85, -96.9], [32.88, -96.97], [32.92, -97.03], [32.96, -97.1]] },
  { name: 'SH-183', w: 6, pts: [[32.79, -96.84], [32.82, -96.93], [32.83, -97.03], [32.82, -97.2]] },
  { name: 'I-20', w: 7, pts: [[32.68, -97.45], [32.67, -97.1], [32.68, -96.9], [32.68, -96.6]] },
  { name: 'I-35W', w: 7, pts: [[32.6, -97.32], [32.75, -97.32], [32.85, -97.31], [32.98, -97.3]] },
  { name: 'SH-121', w: 6, pts: [[32.93, -97.05], [32.99, -96.98], [33.07, -96.88], [33.12, -96.8], [33.2, -96.7]] },
  { w: 5, pts: [[32.787, -96.81], [32.79, -96.8], [32.787, -96.79]] },
];
const RIVER: [number, number][] = [[32.76, -97.38], [32.79, -97.25], [32.8, -97.1], [32.81, -96.98], [32.8, -96.9], [32.78, -96.84], [32.75, -96.8], [32.7, -96.75], [32.62, -96.7]];

export default function RideMap({ pickup, dropoff, driver, ambientCars, bottomInset = 0, topInset = 0, center, routeProgress = 0, route: routeProp, cars: extraCars = [] }: RideMapProps) {
  const [size, setSize] = useState({ w: 390, h: 800 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const focus = center ?? pickup ?? DEFAULT_PICKUP.coord;

  const proj = useMemo(() => {
    const pts = [pickup, dropoff, driver, ...extraCars].filter(Boolean) as LatLng[];
    const usableH = Math.max(120, size.h - bottomInset - topInset);
    let minLat: number, maxLat: number, minLon: number, maxLon: number;
    if (pts.length > 1) {
      minLat = Math.min(...pts.map((p) => p.latitude));
      maxLat = Math.max(...pts.map((p) => p.latitude));
      minLon = Math.min(...pts.map((p) => p.longitude));
      maxLon = Math.max(...pts.map((p) => p.longitude));
    } else {
      minLat = focus.latitude - 0.012; maxLat = focus.latitude + 0.012;
      minLon = focus.longitude - 0.012; maxLon = focus.longitude + 0.012;
    }
    const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const spanX = Math.max((maxLon - minLon) * k, 0.004);
    const spanY = Math.max(maxLat - minLat, 0.004);
    const pad = Math.min(56, Math.max(24, usableH * 0.14));
    const scale = Math.max(1, Math.min((size.w - pad * 2) / spanX, (usableH - pad * 2) / spanY));
    const cx = (minLon + maxLon) / 2;
    const cy = (minLat + maxLat) / 2;
    const ox = size.w / 2;
    const oy = topInset + usableH / 2;
    const f = (p: { latitude: number; longitude: number }) => ({ x: ox + (p.longitude - cx) * k * scale, y: oy - (p.latitude - cy) * scale });
    const inv = (x: number, y: number) => ({ latitude: cy - (y - oy) / scale, longitude: cx + (x - ox) / (k * scale) });
    return { f, inv, scale };
  }, [pickup, dropoff, driver, extraCars.length, size, bottomInset, topInset, focus.latitude, focus.longitude]);

  const P = (lat: number, lon: number) => proj.f({ latitude: lat, longitude: lon });
  const toPath = (pts: [number, number][]) => pts.map(([a, b], i) => { const p = P(a, b); return `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ');

  // Local street grid, slightly irregular, densest where zoomed in.
  const streets = useMemo(() => {
    const tl = proj.inv(0, 0);
    const br = proj.inv(size.w, size.h);
    const spacing = proj.scale > 20000 ? 0.0028 : proj.scale > 6000 ? 0.008 : 0.025;
    const out: string[] = [];
    const lat0 = Math.floor(br.latitude / spacing) * spacing;
    for (let lat = lat0; lat < tl.latitude + spacing; lat += spacing) {
      const a = proj.f({ latitude: lat, longitude: tl.longitude - 0.1 });
      const b = proj.f({ latitude: lat + spacing * 0.15, longitude: br.longitude + 0.1 });
      out.push(`M${a.x},${a.y} L${b.x},${b.y}`);
    }
    const lon0 = Math.floor(tl.longitude / spacing) * spacing;
    for (let lon = lon0; lon < br.longitude + spacing; lon += spacing) {
      const a = proj.f({ latitude: tl.latitude + 0.1, longitude: lon });
      const b = proj.f({ latitude: br.latitude - 0.1, longitude: lon - spacing * 0.12 });
      out.push(`M${a.x},${a.y} L${b.x},${b.y}`);
    }
    return { d: out.join(' '), spacing };
  }, [proj, size]);

  const route = pickup && dropoff ? (routeProp?.length ? routeProp : routePoints(pickup, dropoff)).map(proj.f) : [];
  const cut = Math.round(route.length * routeProgress);
  const driven = route.slice(0, cut + 1);
  const remaining = route.slice(cut);
  const cars = ambientCars ? ambientCarPositions(focus) : [];
  const pts = (arr: { x: number; y: number }[]) => arr.map((p) => `${p.x},${p.y}`).join(' ');
  const showLabels = proj.scale < 20000;
  const lake = P(32.828, -96.72);
  const park = P(32.775, -96.835);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mapLand }]} onLayout={onLayout}>
      <Svg width={size.w} height={size.h}>
        <Rect x={0} y={0} width={size.w} height={size.h} fill={colors.mapLand} />
        <Ellipse cx={park.x} cy={park.y} rx={proj.scale * 0.012} ry={proj.scale * 0.03} fill={colors.mapPark} />
        <Ellipse cx={lake.x} cy={lake.y} rx={proj.scale * 0.009} ry={proj.scale * 0.016} fill={colors.mapWater} />
        <Path d={streets.d} stroke={colors.mapRoad} strokeWidth={streets.spacing < 0.005 ? 3 : 1.5} fill="none" />
        <Path d={toPath(RIVER)} stroke={colors.mapWater} strokeWidth={Math.max(4, proj.scale * 0.0009)} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {HIGHWAYS.map((h) => (
          <G key={h.name}>
            <Path d={toPath(h.pts)} stroke="#CFC9C2" strokeWidth={h.w + 2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={toPath(h.pts)} stroke="#FFFFFF" strokeWidth={h.w - 1} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </G>
        ))}
        {showLabels && HIGHWAYS.filter((h) => h.name).map((h) => {
          const mid = h.pts[Math.floor(h.pts.length / 2)];
          const p = P(mid[0], mid[1]);
          if (p.x < 30 || p.x > size.w - 30 || p.y < topInset + 10 || p.y > size.h - 10) return null;
          if ([pickup, dropoff, driver].some((m) => m && Math.hypot(proj.f(m).x - p.x, proj.f(m).y - p.y) < 50)) return null;
          return (
            <G key={'l' + h.name}>
              <Rect x={p.x - h.name!.length * 3.4 - 5} y={p.y - 9} width={h.name!.length * 6.8 + 10} height={18} rx={4} fill="#FFFFFF" stroke="#CFC9C2" />
              <SvgText x={p.x} y={p.y + 4} fontSize={11} fontWeight="600" fill="#6B6668" textAnchor="middle">{h.name}</SvgText>
            </G>
          );
        })}
        {remaining.length > 1 && <Polyline points={pts(remaining)} stroke={colors.ink} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {driven.length > 1 && <Polyline points={pts(driven)} stroke="#A9A4A6" strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {cars.map((c, i) => <Car key={i} at={proj.f(c)} heading={c.heading} />)}
        {extraCars.map((c) => <Car key={c.id} at={proj.f(c)} heading={c.heading ?? 0} />)}
        {pickup && (() => { const p = proj.f(pickup); return (
          <G>
            {!dropoff && <Circle cx={p.x} cy={p.y} r={28} fill={colors.ink} opacity={0.08} />}
            <Circle cx={p.x} cy={p.y} r={11} fill={colors.ink} />
            <Circle cx={p.x} cy={p.y} r={4} fill="#FFFFFF" />
          </G>
        ); })()}
        {dropoff && (() => { const p = proj.f(dropoff); return (
          <G>
            <Rect x={p.x - 11} y={p.y - 11} width={22} height={22} fill={colors.ink} />
            <Rect x={p.x - 4} y={p.y - 4} width={8} height={8} fill="#FFFFFF" />
          </G>
        ); })()}
        {driver && <Car at={proj.f(driver)} heading={bearing(driver, dropoff && driver !== pickup ? dropoff : pickup ?? dropoff ?? driver)} big />}
      </Svg>
    </View>
  );
}

function Car({ at, heading, big }: { at: { x: number; y: number }; heading: number; big?: boolean }) {
  const s = big ? 1.15 : 0.9;
  return (
    <G transform={`translate(${at.x},${at.y}) rotate(${heading}) scale(${s}) translate(-11,-20)`}>
      <Rect x={1} y={1} width={20} height={38} rx={5} fill="#1B191A" stroke="#FFFFFF" strokeWidth={1.5} />
      <Path d="M4 10 Q11 6 18 10 L17 15 Q11 13 5 15 Z" fill="#6E6A6C" />
      <Path d="M5 30 Q11 32 17 30 L18 34 Q11 36 4 34 Z" fill="#6E6A6C" />
      <Rect x={5} y={16} width={12} height={13} rx={2} fill="#2E2B2D" />
    </G>
  );
}
