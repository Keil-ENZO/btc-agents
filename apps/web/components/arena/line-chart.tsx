// Dependency-free SVG line chart. Server-rendered; x is the tick seq.

export type Series = {
  name: string
  color: string
  points: { x: number; y: number }[]
  dashed?: boolean
}

const W = 800
const H = 260
const PAD = { top: 12, right: 12, bottom: 22, left: 64 }

function ticks(min: number, max: number, count: number): number[] {
  if (min === max) return [min]
  const step = (max - min) / (count - 1)
  return Array.from({ length: count }, (_, i) => min + step * i)
}

export function LineChart({
  series,
  format,
  baseline,
}: {
  series: Series[]
  format: (value: number) => string
  /** A horizontal reference line, e.g. the starting cash. */
  baseline?: number
}) {
  const all = series.flatMap((s) => s.points)
  if (all.length < 2) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
        —
      </div>
    )
  }
  const xs = all.map((p) => p.x)
  const ys = all
    .map((p) => p.y)
    .concat(baseline === undefined ? [] : [baseline])
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)]
  const margin = (y1 - y0) * 0.08 || Math.abs(y1) * 0.001 || 1
  y0 -= margin
  y1 += margin
  const sx = (x: number) =>
    PAD.left + ((x - x0) / (x1 - x0 || 1)) * (W - PAD.left - PAD.right)
  const sy = (y: number) =>
    PAD.top + (1 - (y - y0) / (y1 - y0)) * (H - PAD.top - PAD.bottom)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img">
      {ticks(y0, y1, 5).map((y) => (
        <g key={y}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={sy(y)}
            y2={sy(y)}
            className="stroke-border"
            strokeWidth={1}
          />
          <text
            x={PAD.left - 8}
            y={sy(y) + 4}
            textAnchor="end"
            className="fill-muted-foreground text-[11px]"
          >
            {format(y)}
          </text>
        </g>
      ))}
      {ticks(x0, x1, Math.min(6, x1 - x0 + 1)).map((x) => (
        <text
          key={x}
          x={sx(x)}
          y={H - 6}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          #{Math.round(x)}
        </text>
      ))}
      {baseline !== undefined && (
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={sy(baseline)}
          y2={sy(baseline)}
          className="stroke-muted-foreground"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
      )}
      {series.map((s) => (
        <polyline
          key={s.name}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeDasharray={s.dashed ? "6 4" : undefined}
          points={s.points
            .map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`)
            .join(" ")}
        />
      ))}
    </svg>
  )
}

export function Legend({
  series,
}: {
  series: Pick<Series, "name" | "color">[]
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {series.map((s) => (
        <li key={s.name} className="flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-full"
            style={{ backgroundColor: s.color }}
          />
          {s.name}
        </li>
      ))}
    </ul>
  )
}
