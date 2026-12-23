import { useId } from 'react';
import type { NetWorthPoint } from '../../lib/finance';
import type { DisplayRate, FxState } from '../../lib/types';
import { fromUsd, compactNumber } from '../../lib/money';

/** Curva de patrimonio con área degradada (SVG puro, responsive). */
export function NetWorthArea({
  points,
  display,
  fx,
  height = 132,
}: {
  points: NetWorthPoint[];
  display: DisplayRate;
  fx: FxState;
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const W = 340;
  const H = height;
  const pad = { top: 14, right: 8, bottom: 24, left: 8 };
  const values = points.map((p) => fromUsd(p.valueUsd, display, fx));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, Math.max(Math.abs(max), 1) * 0.08);
  const x = (i: number) => pad.left + (i * (W - pad.left - pad.right)) / Math.max(points.length - 1, 1);
  const y = (v: number) => pad.top + (1 - (v - (min - span * 0.18)) / (span * 1.36)) * (H - pad.top - pad.bottom);

  const pathFrom = (coords: [number, number][]) => {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0][0]} ${coords[0][1]}`;
    let d = `M ${coords[0][0].toFixed(2)} ${coords[0][1].toFixed(2)}`;
    for (let i = 0; i < coords.length - 1; i += 1) {
      const [x0, y0] = coords[i];
      const [x1, y1] = coords[i + 1];
      const mx = (x0 + x1) / 2;
      d += ` C ${mx.toFixed(2)} ${y0.toFixed(2)}, ${mx.toFixed(2)} ${y1.toFixed(2)}, ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    }
    return d;
  };

  if (points.length < 2) {
    return (
      <div className="chart-empty" style={{ height }}>
        Aún no hay suficiente historial para la curva de patrimonio.
      </div>
    );
  }

  const coords: [number, number][] = values.map((v, i) => [x(i), y(v)]);
  const line = pathFrom(coords);
  const area = `${line} L ${x(points.length - 1).toFixed(2)} ${H - pad.bottom} L ${pad.left} ${H - pad.bottom} Z`;
  const last = coords[coords.length - 1];

  return (
    <div className="networth-chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="networth-chart__svg" role="img" aria-label="Evolución del patrimonio">
        <defs>
          <linearGradient id={`nw-line-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop stopColor="#B47E24" />
            <stop offset="0.55" stopColor="#E2B75B" />
            <stop offset="1" stopColor="#F6D78A" />
          </linearGradient>
          <linearGradient id={`nw-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#E2B75B" stopOpacity="0.32" />
            <stop offset="1" stopColor="#E2B75B" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.55, 0.85].map((t) => (
          <line
            key={t}
            x1={pad.left}
            x2={W - pad.right}
            y1={(H - pad.bottom) * t + pad.top * (1 - t)}
            y2={(H - pad.bottom) * t + pad.top * (1 - t)}
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeDasharray="2 5"
          />
        ))}
        <path d={area} fill={`url(#nw-fill-${uid})`} />
        <path d={line} fill="none" stroke={`url(#nw-line-${uid})`} strokeWidth="2.6" strokeLinecap="round" />
        {coords.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={i === coords.length - 1 ? 4.2 : 2.4} fill={i === coords.length - 1 ? '#F6D78A' : '#C08A2E'} stroke={i === coords.length - 1 ? '#1A1F1B' : 'none'} strokeWidth="2" />
        ))}
        <circle cx={last[0]} cy={last[1]} r="9" fill="#F6D78A" opacity="0.18" />
        {points.map((p, i) => (
          <text
            key={p.key}
            x={x(i)}
            y={H - 6}
            textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
            className="networth-chart__label"
          >
            {p.label}
          </text>
        ))}
      </svg>
      <div className="networth-chart__range">
        <span>mín {compactNumber(Math.min(...values))}</span>
        <span>máx {compactNumber(Math.max(...values))}</span>
      </div>
    </div>
  );
}

/** Mini sparkline para la tarjeta de patrimonio. */
export function Sparkline({
  points,
  display,
  fx,
}: {
  points: NetWorthPoint[];
  display: DisplayRate;
  fx: FxState;
}) {
  const values = points.map((p) => fromUsd(p.valueUsd, display, fx));
  if (values.length < 2) return null;
  const W = 96;
  const H = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const pts = values.map((v, i) => [4 + (i * (W - 8)) / (values.length - 1), H - 5 - ((v - min) / span) * (H - 12)]);
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sparkline" aria-hidden="true">
      <path d={d} fill="none" stroke="#F6D78A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill="#F6D78A" />
    </svg>
  );
}
