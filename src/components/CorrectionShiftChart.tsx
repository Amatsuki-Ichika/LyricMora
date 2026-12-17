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

function ChartTooltip({ active, payload }: any) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border border-border-strong bg-panel-2 px-2.5 py-2 text-[12px] text-text shadow-float">
      <div className="font-medium text-text-strong">{d.fullName}</div>
      <div className="mt-0.5 text-muted">最大位移 {d.shiftMs}ms</div>
      <div className="text-muted">改动 {d.changed} 字 · 置信度 {d.confPct}%</div>
    </div>
  );
}

export function CorrectionShiftChart({ rows }: { rows: PreviewRow[] }) {
  const reduce = useReducedMotion();
  const data = rows.map((r) => ({
    name: r.kind === "repeat" ? `#${r.lineNo} 重复` : `#${r.lineNo}`,
    fullName:
      "第 " + r.lineNo + " 行" + (r.kind === "repeat" ? " · 重复展开" : ""),
    shiftMs: r.maxShiftMs,
    changed: r.count,
    confPct: Math.round(r.avgConf * 100),
    kind: r.kind
  }));
  const hasShiftData = data.some((d) => d.shiftMs > 0);

  return (
    <figure
      className="m-0 rounded-md border border-border bg-bg/50 p-3"
      aria-label="逐行修正位移图表"
    >
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
        <span>各行最大起点位移（毫秒）</span>
        <span className="text-faint">虚线 300ms · 琥珀色表示超过 300ms</span>
      </figcaption>
      {hasShiftData ? (
        <div className="h-[230px] w-full" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: -10, bottom: 2 }}
              accessibilityLayer={false}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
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
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
                content={<ChartTooltip />}
                wrapperStyle={{ outline: "none" }}
              />
              <ReferenceLine y={300} stroke="var(--amber)" strokeDasharray="4 4" ifOverflow="extendDomain" />
              <Bar dataKey="shiftMs" radius={[3, 3, 0, 0]} isAnimationActive={!reduce} animationDuration={260}>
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
        <p className="m-0 py-8 text-center text-[13px] text-muted">仅有重复句展开，没有逐字位移数据。</p>
      )}
      <ul className="sr-only">
        {data.map((d, i) => (
          <li key={i}>
            {d.fullName}：最大位移 {d.shiftMs} 毫秒，改动 {d.changed} 字，置信度 {d.confPct}%。
          </li>
        ))}
      </ul>
    </figure>
  );
}
