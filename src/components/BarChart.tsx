import React, { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';
import { brlShort } from '../utils';

export interface BarGroup {
  label: string;
  receita: number;
  despesa: number;
}

interface Props {
  data: BarGroup[];
  selected?: number;
  onSelect?: (index: number) => void;
  height?: number;
}

/** Gráfico de barras agrupadas (receita x despesa). Toque numa coluna para selecioná-la. */
export default function BarChart({ data, selected, onSelect, height = 200 }: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const max = Math.max(1, ...data.flatMap((d) => [d.receita, d.despesa]));
  const left = 36;
  const bottom = 22;
  const top = 8;
  const plotH = height - bottom - top;
  const groupW = width > left ? (width - left) / data.length : 0;
  const barW = Math.max(3, Math.min(14, groupW * 0.32));
  const ticks = [0, 0.5, 1];

  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {ticks.map((t) => {
            const y = top + plotH * (1 - t);
            return (
              <G key={t}>
                <Line x1={left} x2={width} y1={y} y2={y} stroke={colors.border} strokeWidth={1} />
                <SvgText x={left - 4} y={y + 3} fontSize={9} fill={colors.muted} textAnchor="end">
                  {brlShort(max * t)}
                </SvgText>
              </G>
            );
          })}
          {data.map((d, i) => {
            const x0 = left + i * groupW;
            const cx = x0 + groupW / 2;
            const hR = (d.receita / max) * plotH;
            const hD = (d.despesa / max) * plotH;
            const isSel = selected === i;
            return (
              <G key={i} onPress={() => onSelect?.(i)}>
                <Rect
                  x={x0 + 1}
                  y={top}
                  width={groupW - 2}
                  height={plotH + bottom}
                  fill={isSel ? '#E8EEFF' : 'transparent'}
                  rx={6}
                />
                <Rect x={cx - barW - 1} y={top + plotH - hR} width={barW} height={hR} fill={colors.receita} rx={2} />
                <Rect x={cx + 1} y={top + plotH - hD} width={barW} height={hD} fill={colors.despesa} rx={2} />
                <SvgText
                  x={cx}
                  y={height - 6}
                  fontSize={10}
                  fontWeight={isSel ? 'bold' : 'normal'}
                  fill={isSel ? colors.primary : colors.muted}
                  textAnchor="middle"
                >
                  {d.label}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}
