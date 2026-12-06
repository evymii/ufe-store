"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { formatMoney, ORDER_STATUS_LABELS, REPORT_PERIODS, type SalesReportDto } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { adminApi } from "@/lib/api/endpoints";
import { ErrorState, LoadingState, PageHeader, Panel } from "./common";
import { download } from "./print-files";

const PERIOD_LABEL: Record<number, string> = {
  7: "7 days",
  30: "30 days",
  90: "90 days",
  0: "All time",
};

/** Sales report: what sells (product, size, colour), who buys (departments), and when. */
export function ReportsPage() {
  const [days, setDays] = useState<number>(30);
  const [exporting, setExporting] = useState(false);
  const q = useQuery({
    queryKey: ["admin", "reports", days],
    queryFn: () => adminApi.salesReport(days),
    placeholderData: (prev) => prev,
  });

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await adminApi.ordersCsv(days);
      download({ blob, fileName });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Booked sales exclude cancelled and refunded orders. Days are Ulaanbaatar calendar days."
        actions={
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />} Export CSV
          </Button>
        }
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Period">
        {REPORT_PERIODS.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={days === p ? "default" : "outline"}
            aria-pressed={days === p}
            onClick={() => setDays(p)}
          >
            {PERIOD_LABEL[p]}
          </Button>
        ))}
      </div>
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {!q.data && !q.isError && <LoadingState />}
      {q.data && <Report r={q.data} />}
    </div>
  );
}

function Report({ r }: { r: SalesReportDto }) {
  const m = (v: number) => formatMoney(v, r.currency);
  const k = r.kpis;
  const tiles: [string, string, string?][] = [
    ["Booked sales", m(k.booked)],
    ["Paid", m(k.paid)],
    ["Orders", String(k.orders)],
    ["Average order", m(k.averageOrder)],
    ["Pieces", String(k.pieces), `${k.customizedPieces} customised`],
    ["Customers", String(k.customers)],
    ["Cancelled / refunded", String(k.cancelled)],
  ];
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-4">
            <dt className="type-body-s text-fg-secondary">{label}</dt>
            <dd className="type-heading-m mt-1 tabular-nums">{value}</dd>
            {note && <dd className="type-body-s text-fg-tertiary">{note}</dd>}
          </div>
        ))}
      </dl>

      <Panel title="Booked sales per day">
        <DailyChart days={r.byDay} format={m} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="By product">
          <BarList
            rows={r.byProduct.map((p) => ({
              label: p.name,
              value: p.booked,
              note: `${p.pieces} pcs`,
            }))}
            format={m}
          />
        </Panel>
        <Panel title="By size (pieces)">
          <BarList
            rows={r.bySize.map((s) => ({ label: s.size, value: s.pieces }))}
            format={String}
          />
        </Panel>
        <Panel title="By garment colour (pieces)">
          <BarList
            rows={r.byColor.map((c) => ({ label: c.name, value: c.pieces, swatch: c.hex }))}
            format={String}
          />
        </Panel>
        <Panel title="By department / club">
          <BarList
            rows={r.byDepartment.map((d) => ({
              label: d.department,
              value: d.booked,
              note: `${d.orders} orders`,
            }))}
            format={m}
          />
        </Panel>
        <Panel title="Orders by status">
          <BarList
            rows={r.byStatus.map((s) => ({
              label: ORDER_STATUS_LABELS[s.status],
              value: s.orders,
            }))}
            format={String}
          />
        </Panel>
      </div>
    </div>
  );
}

/** Labelled horizontal bars: the label and value are text, so this is also the table view. */
function BarList({
  rows,
  format,
}: {
  rows: { label: string; value: number; note?: string; swatch?: string | null }[];
  format: (v: number) => string;
}) {
  if (!rows.length)
    return <p className="type-body-s text-fg-secondary">No data for this period.</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3">
          <span className="type-body-s flex min-w-0 items-center gap-2" title={r.label}>
            {r.swatch !== undefined && (
              <span
                aria-hidden
                className="size-3 shrink-0 rounded-full ring-1 ring-fg/15"
                style={{ backgroundColor: r.swatch ?? "transparent" }}
              />
            )}
            <span className="truncate">{r.label}</span>
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-canvas">
            <span
              className="block h-full rounded-full bg-brand"
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </span>
          <span className="type-body-s text-right tabular-nums">
            {format(r.value)}
            {r.note && <span className="ml-2 text-fg-tertiary">{r.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const W = 760;
const H = 220;
const PAD = { left: 64, right: 8, top: 10, bottom: 26 };

/** One-series column chart with a recessive grid and a per-day hover tooltip. */
function DailyChart({
  days,
  format,
}: {
  days: SalesReportDto["byDay"];
  format: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.booked), 0);
  // A round axis: top = 1, 2 or 5 × 10^n, split into steps that are round too.
  const { top, ticks } = (() => {
    if (max <= 0) return { top: 1, ticks: [0, 1] };
    const p = 10 ** Math.floor(Math.log10(max));
    const f = [1, 2, 5, 10].find((x) => x * p >= max) ?? 10;
    const n = f === 2 ? 4 : 5;
    return { top: f * p, ticks: Array.from({ length: n + 1 }, (_, i) => i / n) };
  })();
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const step = plotW / days.length;
  const barW = Math.max(2, step - 2); // 2px surface gap between bars
  const every = Math.ceil(days.length / 10);
  /** Axis labels in tögrög: 1.5M, 250k, 900. */
  const short = (minor: number) => {
    const v = minor / 100;
    if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `${+(v / 1_000).toFixed(1)}k`;
    return String(Math.round(v));
  };
  const h = hover !== null ? days[hover] : null;
  if (max === 0)
    return <p className="type-body-s text-fg-secondary">No booked sales in this period.</p>;
  const tipLeft = hover !== null ? (PAD.left + (hover + 0.5) * step) / W : 0;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Booked sales per day"
      >
        {ticks.map((t) => {
          const y = PAD.top + plotH * (1 - t);
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="stroke-line" />
              <text
                x={PAD.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-fg-tertiary text-[11px]"
              >
                {short(top * t)}
              </text>
            </g>
          );
        })}
        {days.map((d, i) => {
          const bh = (d.booked / top) * plotH;
          const x = PAD.left + i * step + 1;
          const y = PAD.top + plotH - bh;
          return (
            <g key={d.date}>
              {bh > 0 && (
                <path
                  // Rounded data end (4px), square at the baseline.
                  d={`M${x},${PAD.top + plotH} V${y + Math.min(4, bh)} Q${x},${y} ${x + Math.min(4, barW / 2)},${y} H${x + barW - Math.min(4, barW / 2)} Q${x + barW},${y} ${x + barW},${y + Math.min(4, bh)} V${PAD.top + plotH} Z`}
                  className={cn("fill-brand", hover !== null && hover !== i && "opacity-50")}
                />
              )}
              {(i % every === 0 || i === days.length - 1) && (
                <text
                  x={x + barW / 2}
                  y={H - 8}
                  textAnchor="middle"
                  className="fill-fg-tertiary text-[11px]"
                >
                  {d.date.slice(5).replace("-", "/")}
                </text>
              )}
              {/* Hit target: the full column, larger than the bar. */}
              <rect
                x={PAD.left + i * step}
                y={PAD.top}
                width={step}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <div
          className={cn(
            "type-body-s pointer-events-none absolute top-2 rounded-lg border border-line bg-surface px-3 py-2 whitespace-nowrap shadow-md",
            // Keep the tooltip inside the chart near either edge.
            tipLeft > 0.8 ? "-translate-x-full" : tipLeft < 0.2 ? "" : "-translate-x-1/2",
          )}
          style={{ left: `${tipLeft * 100}%` }}
          role="status"
        >
          <p className="font-medium">{h.date}</p>
          <p className="tabular-nums">{format(h.booked)}</p>
          <p className="text-fg-secondary">{h.orders} orders</p>
        </div>
      )}
    </div>
  );
}
