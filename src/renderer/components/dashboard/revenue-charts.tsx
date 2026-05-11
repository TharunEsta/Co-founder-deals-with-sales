import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RealtimeMetrics } from "../../../shared/models";
import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

const funnelColors = ["#38bdf8", "#22c55e", "#f59e0b", "#fb7185", "#f97316", "#a78bfa", "#14b8a6"];

export function RevenueCharts({ metrics }: { metrics: RealtimeMetrics }) {
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Card className="p-6">
        <SectionHeading
          eyebrow="Pipeline Funnel"
          title="Stage pressure in motion"
          description="Live stage counts update as leads move through the revenue engine."
        />
        <div className="mt-6 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <FunnelChart>
              <Tooltip
                contentStyle={{
                  borderRadius: 18,
                  border: "1px solid rgba(148,163,184,0.15)",
                  background: "#08101d",
                  color: "#fff",
                }}
              />
              <Funnel dataKey="count" data={metrics.pipeline} isAnimationActive>
                <LabelList position="right" fill="#e2e8f0" stroke="none" dataKey="stage" />
                {metrics.pipeline.map((entry, index) => (
                  <Cell key={entry.stage} fill={funnelColors[index % funnelColors.length]} />
                ))}
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-6">
        <SectionHeading
          eyebrow="Daily Activity"
          title="Execution rhythm"
          description="New leads, outreach sends, and meeting momentum in one live activity line."
        />
        <div className="mt-6 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={metrics.timeline}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis dataKey="date" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: 18,
                  border: "1px solid rgba(148,163,184,0.15)",
                  background: "#08101d",
                  color: "#fff",
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#38bdf8"
                strokeWidth={3}
                dot={{ r: 4, fill: "#22c55e" }}
                activeDot={{ r: 6, fill: "#f59e0b" }}
                isAnimationActive
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-6">
        <SectionHeading
          eyebrow="Conversion"
          title="Where the pipeline converts"
          description="Real-time stage conversion rates pulled from the live metrics engine."
        />
        <div className="mt-6 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={metrics.conversions}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis dataKey="label" stroke="#94a3b8" tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} allowDecimals={false} domain={[0, 100]} />
              <Tooltip
                formatter={(value: number) => [`${value}%`, "Conversion"]}
                contentStyle={{
                  borderRadius: 18,
                  border: "1px solid rgba(148,163,184,0.15)",
                  background: "#08101d",
                  color: "#fff",
                }}
              />
              <Bar dataKey="value" radius={[12, 12, 0, 0]} isAnimationActive>
                {metrics.conversions.map((entry, index) => (
                  <Cell key={entry.label} fill={funnelColors[index % funnelColors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
