import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'painel' | 'lancamentos' | 'contas' | 'ajustes' | 'apagar' | 'digital' | 'rosto' | 'cadeado';

export function Icon({ name, size = 24, color = '#16202D' }: { name: IconName; size?: number; color?: string }) {
  const p = { stroke: color, strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const body = {
    painel: <>
      <Rect x={3} y={3} width={7} height={9} rx={2} {...p} /><Rect x={14} y={3} width={7} height={5} rx={2} {...p} />
      <Rect x={14} y={12} width={7} height={9} rx={2} {...p} /><Rect x={3} y={16} width={7} height={5} rx={2} {...p} />
    </>,
    lancamentos: <>
      <Path d="M8 6h13M8 12h13M8 18h13" {...p} />
      <Circle cx={4} cy={6} r={1} {...p} /><Circle cx={4} cy={12} r={1} {...p} /><Circle cx={4} cy={18} r={1} {...p} />
    </>,
    contas: <><Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" {...p} /><Path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" {...p} /></>,
    ajustes: <>
      <Path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" {...p} />
      <Circle cx={16} cy={6} r={2} {...p} /><Circle cx={10} cy={12} r={2} {...p} /><Circle cx={18} cy={18} r={2} {...p} />
    </>,
    apagar: <><Path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1Z" {...p} /><Path d="m18 9-6 6M12 9l6 6" {...p} /></>,
    digital: <>
      <Path d="M12 11v3a8 8 0 0 1-1.5 5" {...p} /><Path d="M8.5 21a12 12 0 0 0 .5-7v-2a3 3 0 0 1 6 0v1" {...p} />
      <Path d="M5 18a14 14 0 0 0 1-5v-1a6 6 0 0 1 11-3.3" {...p} /><Path d="M18.9 11.5a18 18 0 0 1-.6 6" {...p} />
    </>,
    rosto: <>
      <Path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" {...p} />
      <Path d="M9 9v1M15 9v1M12 9v4h-1M9 16c1.8 1 4.2 1 6 0" {...p} />
    </>,
    cadeado: <><Rect x={4} y={11} width={16} height={10} rx={2} {...p} /><Path d="M8 11V7a4 4 0 0 1 8 0v4" {...p} /></>,
  }[name];
  return <Svg width={size} height={size} viewBox="0 0 24 24">{body}</Svg>;
}
