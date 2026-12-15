import React from 'react';

/**
 * Small single-series charts in plain HTML/CSS (server-rendered, no chart library).
 * One hue (primary) carries the data; text stays in text colours. Each bar has a hover
 * tooltip and each chart has a table view for screen readers and exact numbers.
 */

export interface ColumnDatum {
  key: string;
  label: string;
  /** Shown under the bar; empty string hides it (to avoid crowding). */
  tick: string;
  value: number;
  tooltip: string;
}

export function ColumnChart({
  data,
  height = 180,
  caption,
  valueLabel,
  format = (n: number) => n.toLocaleString('en-IN'),
  barClassName = 'bg-primary',
}: {
  data: ColumnDatum[];
  height?: number;
  caption: string;
  valueLabel: string;
  format?: (n: number) => string;
  /** Bar fill, e.g. 'bg-chart-3'. */
  barClassName?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure>
      <div className="relative" style={{ height }} role="img" aria-label={caption}>
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border">
          <span className="absolute -top-2.5 right-0 bg-card pl-1 text-[11px] text-muted-foreground">
            {format(max)}
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 border-t border-border" />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d) => (
            <div key={d.key} className="group relative flex h-full flex-1 items-end justify-center">
              <div
                className={`w-full max-w-[44px] rounded-t-[6px] transition-opacity group-hover:opacity-80 ${barClassName}`}
                style={{ height: d.value > 0 ? Math.max(3, (d.value / max) * (height - 4)) : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background shadow-lg group-hover:block">
                {d.tooltip}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex gap-[2px]" aria-hidden="true">
        {data.map((d) => (
          <span
            key={d.key}
            className="flex-1 overflow-visible whitespace-nowrap text-center text-[11px] text-muted-foreground"
          >
            {d.tick}
          </span>
        ))}
      </div>
      <TableView
        caption={caption}
        head={['', valueLabel]}
        rows={data.map((d) => [d.label, format(d.value)])}
      />
    </figure>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  display: string;
  sub?: string;
}

/** Ranked horizontal bars: label left, value right, bar underneath. */
export function BarList({ data, caption }: { data: BarDatum[]; caption: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure>
      <ul className="space-y-3" aria-label={caption}>
        {data.map((d) => (
          <li
            key={d.label}
            className="group"
            title={`${d.label}: ${d.display}${d.sub ? ` · ${d.sub}` : ''}`}
          >
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-semibold text-foreground">{d.label}</span>
              <span className="flex-shrink-0 tabular-nums text-foreground">
                {d.display}
                {d.sub && <span className="ml-2 text-xs text-muted-foreground">{d.sub}</span>}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-muted">
              <div
                className="h-2 rounded-full bg-primary transition-opacity group-hover:opacity-80"
                style={{ width: `${Math.max(2, (d.value / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export interface DonutDatum {
  label: string;
  value: number;
  display: string;
}

const DONUT_COLOURS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

/** Share of a whole (e.g. payment modes). Centre shows the total; legend carries the numbers. */
export function DonutChart({
  data,
  caption,
  centerLabel,
  centerValue,
}: {
  data: DonutDatum[];
  caption: string;
  centerLabel: string;
  centerValue: string;
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <figure className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative h-44 w-44 flex-shrink-0" role="img" aria-label={caption}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--muted)" strokeWidth="12" />
          {total > 0 &&
            data.map((d, i) => {
              const len = (d.value / total) * c;
              const seg = (
                <circle
                  key={d.label}
                  cx="50"
                  cy="50"
                  r={r}
                  fill="none"
                  stroke={DONUT_COLOURS[i % DONUT_COLOURS.length]}
                  strokeWidth="12"
                  strokeDasharray={`${Math.max(0, len - (data.length > 1 ? 0.8 : 0))} ${c}`}
                  strokeDashoffset={-offset}
                >
                  <title>{`${d.label}: ${d.display}`}</title>
                </circle>
              );
              offset += len;
              return seg;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-xl font-semibold tabular-nums text-foreground">
            {centerValue}
          </span>
          <span className="text-xs text-muted-foreground">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full space-y-2.5">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-3 text-sm">
            <span
              className="h-3 w-3 flex-shrink-0 rounded-full"
              style={{ background: DONUT_COLOURS[i % DONUT_COLOURS.length] }}
            />
            <span className="flex-1 font-semibold text-foreground">{d.label}</span>
            <span className="tabular-nums text-foreground">{d.display}</span>
            <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
              {total ? Math.round((d.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground">
        Show as table
      </summary>
      <table className="mt-2 w-full">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th key={i} className={i ? 'text-right font-semibold' : 'font-semibold'}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={j ? 'py-1 text-right tabular-nums' : 'py-1'}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
