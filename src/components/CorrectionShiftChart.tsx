import { useReducedMotion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from "recharts";
import type { PreviewRow } from "@/lib/types";
import { useT } from "@/lib/useT";

function ChartTooltip({ active, payload }: any) {
  const t = useT();
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border border-border-strong bg-panel-2 px-2.5 py-2 text-[12px] text-text shadow-float">
      <div className="font-medium text-text-strong">{d.fullName}</div>
      <div className="mt-1 tabular-nums text-muted">{t("Max shift {ms}ms", { ms: d.shiftMs })}</div>
      <div className="tabular-nums text-muted">{t("Changed {count} words · Confidence {conf}%", { count: d.changed, conf: d.confPct })}</div>
    </div>
  );
}

export function CorrectionShiftChart({ rows }: { rows: PreviewRow[] }) {
  const reduce = useReducedMotion();
  const t = useT();
  const data = rows.map((r) => ({
    name: r.kind === "repeat" ? t("#{n} repeat", { n: r.lineNo }) : `#${r.lineNo}`,
    fullName:
      r.kind === "repeat"
        ? t("Line {n} · repeat expansion", { n: r.lineNo })
        : t("Line {n}", { n: r.lineNo }),
    shiftMs: r.maxShiftMs,
    changed: r.count,
    confPct: Math.round(r.avgConf * 100),
    kind: r.kind
  }));
  const hasShiftData = data.some((d) => d.shiftMs > 0);

  return (
    <figure
      className="m-0 rounded-lg border border-border bg-bg/50 p-4"
      aria-label={t("Per-line correction shift chart")}
    >
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
        <span>{t("Max start shift per line (ms)")}</span>
        <span className="text-faint">{t("Dashed 300ms · amber marks over 300ms")}</span>
      </figcaption>
      {hasShiftData ? (
        <div className="h-[230px] w-full" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: -10, bottom: 2 }}
              accessibilityLayer={false}
            >
              <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: "var(--muted)", fontSize: 11.5 }}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                interval={0}
                angle={data.length > 10 ? -35 : 0}
                height={data.length > 10 ? 46 : 26}
                textAnchor={data.length > 10 ? "end" : "middle"}
              />
              <YAxis
                tick={{ fill: "var(--muted)", fontSize: 11.5 }}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                width={56}
                tickFormatter={(v: number) => `${v}`}
              />
              <RechartsTooltip
                cursor={{ fill: "var(--accent-soft)" }}
                content={<ChartTooltip />}
                wrapperStyle={{ outline: "none" }}
              />
              <ReferenceLine y={300} stroke="var(--amber)" strokeDasharray="4 4" ifOverflow="extendDomain" />
              <Bar dataKey="shiftMs" maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={!reduce} animationDuration={260}>
                {data.map((d, i) => (
                  <Cell
                    key={i}
                    fill={d.kind === "repeat" ? "var(--faint)" : d.shiftMs > 300 ? "var(--amber)" : "var(--accent)"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="m-0 py-8 text-center text-[13px] text-muted">{t("Only repeat expansions — no per-word shift data.")}</p>
      )}
      <ul className="sr-only">
        {data.map((d, i) => (
          <li key={i}>
            {t("{line}：max shift {ms} ms, changed {count} words, confidence {conf}%.", {
              line: d.fullName,
              ms: d.shiftMs,
              count: d.changed,
              conf: d.confPct
            })}
          </li>
        ))}
      </ul>
    </figure>
  );
}
