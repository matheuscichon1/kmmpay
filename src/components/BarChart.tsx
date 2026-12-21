import React, { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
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
  /** Desenha a linha de resultado (receita − despesa) */
  showResult?: boolean;
}

/** Gráfico de barras agrupadas (receita x despesa). Toque numa coluna para selecioná-la. */
export default function BarChart({ data, selected, onSelect, height = 200, showResult }: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const results = data.map((d) => d.receita - d.despesa);
  const max = Math.max(1, ...data.flatMap((d) => [d.receita, d.despesa]), ...(showResult ? results : []));
  const min = showResult ? Math.min(0, ...results) : 0;
  const span = max - min;
  const left = 36;
  const bottom = 22;
  const top = 8;
  const plotH = height - bottom - top;
  const groupW = width > left ? (width - left) / data.length : 0;
  const barW = Math.max(3, Math.min(14, groupW * 0.32));
  const yOf = (v: number) => top + plotH * (1 - (v - min) / span);
  const zeroY = yOf(0);
  const ticks = min < 0 ? [min, 0, max] : [0, max / 2, max];

  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {ticks.map((t) => {
            const y = yOf(t);
            return (
              <G key={t}>
                <Line x1={left} x2={width} y1={y} y2={y} stroke={t === 0 ? colors.muted : colors.border} strokeWidth={1} />
                <SvgText x={left - 4} y={y + 3} fontSize={9} fill={colors.muted} textAnchor="end">
                  {brlShort(t)}
                </SvgText>
              </G>
            );
          })}
          {data.map((d, i) => {
            const x0 = left + i * groupW;
            const cx = x0 + groupW / 2;
            const hR = zeroY - yOf(d.receita);
            const hD = zeroY - yOf(d.despesa);
            const isSel = selected === i;
            return (
              <G key={i} onPress={() => onSelect?.(i)}>
                <Rect
                  x={x0 + 1}
                  y={top}
                  width={groupW - 2}
                  height={plotH + bottom}
                  fill={isSel ? colors.primaryTint : 'transparent'}
                  rx={6}
                />
                <Rect x={cx - barW - 1} y={zeroY - hR} width={barW} height={hR} fill={colors.receita} rx={2} />
                <Rect x={cx + 1} y={zeroY - hD} width={barW} height={hD} fill={colors.despesa} rx={2} />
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
          {showResult && (
            <G pointerEvents="none">
              <Polyline
                points={results.map((r, i) => `${left + i * groupW + groupW / 2},${yOf(r)}`).join(' ')}
                fill="none"
                stroke={colors.navy}
                strokeWidth={2}
              />
              {results.map((r, i) => (
                <Circle key={i} cx={left + i * groupW + groupW / 2} cy={yOf(r)} r={selected === i ? 4.5 : 3} fill={r >= 0 ? colors.navy : colors.despesa} />
              ))}
            </G>
          )}
        </Svg>
      )}
    </View>
  );
}
