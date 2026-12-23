import type { ReactNode } from 'react';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

/** Dónea SVG con segmentos redondeados y centro personalizable. */
export function Donut({
  slices,
  size = 148,
  thickness = 15,
  centerTop,
  centerBottom,
  children,
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  centerTop?: ReactNode;
  centerBottom?: ReactNode;
  children?: ReactNode;
}) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = (size - thickness) / 2;
  const C = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2.2 : 0;
  let offset = 0;

  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Gastos por categoría">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth={thickness} />
        {total > 0 &&
          slices.map((s) => {
            const frac = Math.max(0, s.value) / total;
            const len = Math.max(frac * C - gap, frac > 0 ? 0.8 : 0);
            const dash = `${len} ${C - len}`;
            const dashOffset = -offset * C;
            offset += frac;
            return (
              <circle
                key={s.id}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeDasharray={dash}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
          })}
      </svg>
      <div className="donut__center">
        {centerTop && <span className="donut__top">{centerTop}</span>}
        {centerBottom && <span className="donut__bottom">{centerBottom}</span>}
        {children}
      </div>
    </div>
  );
}
