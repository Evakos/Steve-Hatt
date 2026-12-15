"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface MonthlyPoint {
  /** YYYY-MM, used for the tooltip heading */
  month: string;
  /** Short month label, e.g. "Jan" */
  label: string;
  revenue: number;
  orders: number;
  year: number;
}

function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

/** Recharts replacement for the hand-drawn SVG. Monthly revenue across all years, with real gridlines, axis labels and a tooltip. */
export default function RevenueChart({ monthly }: { monthly: MonthlyPoint[] }) {
  if (monthly.length < 2) {
    return <p className="mt-4 text-sm text-text-light">Not enough history to chart yet.</p>;
  }
  const data = monthly.map((m) => ({ ...m, monthLabel: formatMonth(m.month) }));

  return (
    <div className="mt-4 h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#42c4a8" stopOpacity={0.55} />
              <stop offset="95%" stopColor="#42c4a8" stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e7e5e0" strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10, fill: "#6b7280" }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fontSize: 10, fill: "#6b7280" }}
            tickFormatter={(v: number) => `£${Math.round(v / 1000)}k`}
          />
          <Tooltip
            cursor={{ stroke: "#242e67", strokeDasharray: "4 4" }}
            contentStyle={{ borderRadius: 10, border: "1px solid #e7e5e0", background: "#fff", fontSize: 12 }}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.monthLabel ?? ""}
            formatter={(value, _name, item) => [
              `£${Number(value).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · ${item?.payload?.orders ?? 0} orders`,
              "Revenue",
            ]}
          />
          <Area type="monotone" dataKey="revenue" stroke="#2a9d8f" strokeWidth={2} fill="url(#revenueFill)" dot={false} activeDot={{ r: 4, strokeWidth: 0, fill: "#242e67" }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
