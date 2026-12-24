"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/format";
import { HOUR_MS, type CategorySlice, type TrendPoint } from "./metrics";

const chartColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export function FocusTrendChart({
  data,
  view,
  title = "Focus trend",
  description,
  height = 260,
}: {
  data: readonly TrendPoint[];
  view: "daily" | "weekly" | "monthly";
  title?: string;
  description?: string;
  height?: number;
}) {
  const hasData = data.some((point) => point.focusMs > 0);
  const gradientId = `focus-area-${view}`;
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </CardHeader>
      <CardContent>
        {hasData ? (
          <div
            className="w-full"
            style={{ height }}
            role="img"
            aria-label={`${view} focus-time chart`}
          >
            <ResponsiveContainer width="100%" height="100%">
              {view === "daily" ? (
                <AreaChart
                  data={data}
                  margin={{ top: 8, right: 4, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.015} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    interval="preserveStartEnd"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickFormatter={(hours: number) => formatDuration(hours * HOUR_MS)}
                  />
                  <ChartTooltip
                    cursor={{ stroke: "var(--chart-1)", strokeDasharray: "3 3" }}
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius)",
                      color: "var(--popover-foreground)",
                    }}
                    formatter={(value) => [
                      formatDuration(Number(value) * HOUR_MS),
                      "Focus",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="focusHours"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill={`url(#${gradientId})`}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                  />
                </AreaChart>
              ) : (
                <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    interval="preserveStartEnd"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickFormatter={(hours: number) => formatDuration(hours * HOUR_MS)}
                  />
                  <ChartTooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.35 }}
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius)",
                      color: "var(--popover-foreground)",
                    }}
                    formatter={(value) => [
                      formatDuration(Number(value) * HOUR_MS),
                      "Focus",
                    ]}
                  />
                  <Bar
                    dataKey="focusHours"
                    fill="var(--chart-1)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={34}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        ) : (
          <div
            className="flex items-center justify-center rounded-lg border border-dashed border-border/70 bg-muted/20 px-4 text-center text-sm text-muted-foreground"
            style={{ minHeight: height }}
            role="status"
          >
            Your focus trend will appear here after you complete a session.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CategoryDonutChart({
  data,
  subcategoryData,
  title = "Time by subject",
  description,
}: {
  data: readonly CategorySlice[];
  subcategoryData?: readonly CategorySlice[];
  title?: string;
  description?: string;
}) {
  const [mode, setMode] = useState<"category" | "subcategory">("category");

  return (
    <Card className="min-w-0">
      <Tabs
        value={mode}
        onValueChange={(value) => {
          if (value === "category" || value === "subcategory") setMode(value);
        }}
        className="gap-0"
      >
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <CardTitle>{title}</CardTitle>
            {description && (
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            )}
          </div>
          {subcategoryData && (
            <TabsList aria-label="Subject breakdown" className="shrink-0">
              <TabsTrigger value="category">Categories</TabsTrigger>
              <TabsTrigger value="subcategory">Subcategories</TabsTrigger>
            </TabsList>
          )}
        </CardHeader>
        <CardContent>
          <TabsContent value="category" className="mt-0">
            <DonutContents
              data={data}
              emptyMessage="Choose a subject for a session to see where your focus time goes."
              label="Focus time by category"
            />
          </TabsContent>
          {subcategoryData && (
            <TabsContent value="subcategory" className="mt-0">
              <DonutContents
                data={subcategoryData}
                emptyMessage="Nested subjects will appear here after you record focus time in one."
                label="Focus time by subcategory"
              />
            </TabsContent>
          )}
        </CardContent>
      </Tabs>
    </Card>
  );
}

function DonutContents({
  data,
  emptyMessage,
  label,
}: {
  data: readonly CategorySlice[];
  emptyMessage: string;
  label: string;
}) {
  const totalMs = data.reduce((total, slice) => total + slice.focusMs, 0);
  return data.length ? (
    <div className="grid min-w-0 items-center gap-2 sm:grid-cols-[minmax(150px,0.9fr)_minmax(0,1.1fr)]">
      <div className="h-[200px] min-w-0" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <ChartTooltip
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                color: "var(--popover-foreground)",
              }}
              formatter={(value) => [formatDuration(Number(value) * HOUR_MS), "Focus"]}
            />
            <Pie
              data={data}
              dataKey="focusHours"
              nameKey="label"
              innerRadius={55}
              outerRadius={78}
              paddingAngle={3}
              stroke="var(--card)"
              strokeWidth={3}
            >
              {data.map((slice, index) => (
                <Cell key={slice.id} fill={chartColors[index % chartColors.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="min-w-0 space-y-3">
        <div>
          <p className="text-xs text-muted-foreground">Total focused</p>
          <p className="text-xl font-semibold tabular-nums">{formatDuration(totalMs)}</p>
        </div>
        <ul className="space-y-2">
          {data.map((slice, index) => (
            <li
              key={slice.id}
              className="flex min-w-0 items-center justify-between gap-3 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: chartColors[index % chartColors.length] }}
                />
                <span className="truncate text-muted-foreground">{slice.label}</span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {formatDuration(slice.focusMs)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  ) : (
    <div
      className="flex min-h-[200px] items-center justify-center rounded-lg border border-dashed border-border/70 bg-muted/20 px-4 text-center text-sm text-muted-foreground"
      role="status"
    >
      {emptyMessage}
    </div>
  );
}
