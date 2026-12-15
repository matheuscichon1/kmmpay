import React, { useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { colors } from '../theme';

const SIZE = 270;
const CELL = SIZE / 3;
const HIT = 34;
const center = (i: number) => ({ x: (i % 3) * CELL + CELL / 2, y: Math.floor(i / 3) * CELL + CELL / 2 });

/** Grade 3x3 para desenhar o padrão de desbloqueio. */
export default function PatternPad({ onComplete, error }: { onComplete: (p: number[]) => void; error?: boolean }) {
  const [path, setPath] = useState<number[]>([]);
  const [finger, setFinger] = useState<{ x: number; y: number } | null>(null);
  const pathRef = useRef<number[]>([]);
  const cb = useRef(onComplete);
  cb.current = onComplete;

  const hit = (x: number, y: number) => {
    for (let i = 0; i < 9; i++) {
      const c = center(i);
      if (Math.hypot(c.x - x, c.y - y) < HIT && !pathRef.current.includes(i)) {
        const last = pathRef.current[pathRef.current.length - 1];
        // inclui ponto intermediário pulado (ex.: 0 -> 2 passa pelo 1), como no Android
        if (last !== undefined) {
          const mid = (last + i) / 2;
          const a = center(last);
          if (Number.isInteger(mid) && Math.abs(center(mid).x - (a.x + c.x) / 2) < 1 && Math.abs(center(mid).y - (a.y + c.y) / 2) < 1 && !pathRef.current.includes(mid))
            pathRef.current = [...pathRef.current, mid];
        }
        pathRef.current = [...pathRef.current, i];
        setPath(pathRef.current);
      }
    }
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        pathRef.current = [];
        const { locationX: x, locationY: y } = e.nativeEvent;
        hit(x, y);
        setFinger({ x, y });
      },
      onPanResponderMove: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        hit(x, y);
        setFinger({ x, y });
      },
      onPanResponderRelease: () => {
        const p = pathRef.current;
        setFinger(null);
        setTimeout(() => { pathRef.current = []; setPath([]); }, 250);
        if (p.length) cb.current(p);
      },
    }),
  ).current;

  const color = error ? colors.despesa : colors.primary;
  const last = path.length ? center(path[path.length - 1]) : null;

  return (
    <View style={{ width: SIZE, height: SIZE }} {...pan.panHandlers} accessibilityLabel="Área para desenhar o padrão">
      <Svg width={SIZE} height={SIZE} pointerEvents="none">
        {path.slice(1).map((p, i) => {
          const a = center(path[i]);
          const b = center(p);
          return <Line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={6} strokeLinecap="round" opacity={0.6} />;
        })}
        {last && finger && <Line x1={last.x} y1={last.y} x2={finger.x} y2={finger.y} stroke={color} strokeWidth={6} strokeLinecap="round" opacity={0.3} />}
        {Array.from({ length: 9 }).map((_, i) => {
          const c = center(i);
          const on = path.includes(i);
          return (
            <React.Fragment key={i}>
              {on && <Circle cx={c.x} cy={c.y} r={22} fill={color} opacity={0.15} />}
              <Circle cx={c.x} cy={c.y} r={on ? 10 : 7} fill={on ? color : colors.muted} />
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
