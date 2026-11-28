"use client";

import { useState } from "react";
import type { HourlyPollutantPoint } from "@/schemas/domain";

function getSeverityInfo(pm25: number | null): { label: string; color: string } {
  if (pm25 === null) return { label: "Missing", color: "#9ca3af" };
  if (pm25 <= 15) return { label: "Low (≤15)", color: "#15803d" };
  if (pm25 <= 35) return { label: "Moderate", color: "#65a30d" };
  if (pm25 <= 55) return { label: "Unhealthy (Sens.)", color: "#d97706" };
  if (pm25 <= 150) return { label: "Unhealthy", color: "#ea580c" };
  if (pm25 <= 250) return { label: "Very Unhealthy", color: "#dc2626" };
  return { label: "Severe / Hazardous", color: "#7f1d1d" };
}

export function HourlyPm25Chart({ hourly }: { hourly: HourlyPollutantPoint[] }) {
  const [showTable, setShowTable] = useState(false);
  const dayHours = hourly.slice(0, 24);
  const validValues = dayHours
    .map((h) => h.pm25)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const maxVal = Math.max(50, ...validValues);
  const minVal = validValues.length > 0 ? Math.min(...validValues) : null;
  const maxObs = validValues.length > 0 ? Math.max(...validValues) : null;

  const chartWidth = 680;
  const chartHeight = 180;
  const barWidth = 22;
  const gap = 6;

  return (
    <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#1f2421]">
            24-Hour Ambient PM2.5 Forecast (µg/m³)
          </h3>
          <p className="text-xs text-[#4a524d]">
            {validValues.length > 0
              ? `Range: ${Math.round(minVal!)}–${Math.round(maxObs!)} µg/m³ (${validValues.length}/24 hours available)`
              : "No valid hourly PM2.5 data available"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          className="rounded border border-[#e2dfd7] bg-[#f3f1ec] px-2.5 py-1 text-xs font-medium text-[#1f2421] hover:bg-[#e8e5dd]"
        >
          {showTable ? "Hide Data Table" : "View Accessible Data Table"}
        </button>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight + 28}`}
          className="h-48 w-full min-w-[520px]"
          role="img"
          aria-label={`24-hour PM2.5 forecast chart. ${
            validValues.length > 0
              ? `Minimum ${Math.round(minVal!)} and maximum ${Math.round(maxObs!)} micrograms per cubic meter.`
              : "Data unavailable."
          }`}
        >
          {dayHours.map((point, idx) => {
            const x = 10 + idx * (barWidth + gap);
            const val = point.pm25;
            const height = val !== null ? Math.max(4, (val / maxVal) * chartHeight) : 4;
            const y = chartHeight - height;
            const sev = getSeverityInfo(val);
            const hourLabel = String(point.hourIndex % 24).padStart(2, "0");

            return (
              <g key={point.time || idx}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={height}
                  rx={2}
                  fill={sev.color}
                  opacity={val === null ? 0.4 : 0.9}
                >
                  <title>{`${hourLabel}:00 — ${val !== null ? `${val.toFixed(1)} µg/m³ (${sev.label})` : "Missing"}`}</title>
                </rect>
                {idx % 3 === 0 && (
                  <text
                    x={x + barWidth / 2}
                    y={chartHeight + 18}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#4a524d"
                  >
                    {hourLabel}:00
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#4a524d]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#15803d]" /> Low (≤15)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#d97706]" /> Sensitive (36–55)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#ea580c]" /> Unhealthy (56–150)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" /> Very Unhealthy (151–250)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#7f1d1d]" /> Severe (&gt;250)
        </span>
      </div>

      {showTable && (
        <div className="mt-4 max-h-60 overflow-y-auto rounded border border-[#e2dfd7]">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Hourly PM2.5, PM10, and US AQI values</caption>
            <thead className="sticky top-0 bg-[#f3f1ec] text-[#1f2421]">
              <tr>
                <th className="px-3 py-2 font-semibold">Hour</th>
                <th className="px-3 py-2 font-semibold">PM2.5 (µg/m³)</th>
                <th className="px-3 py-2 font-semibold">PM10 (µg/m³)</th>
                <th className="px-3 py-2 font-semibold">US AQI</th>
                <th className="px-3 py-2 font-semibold">Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2dfd7]">
              {dayHours.map((pt, idx) => {
                const sev = getSeverityInfo(pt.pm25);
                return (
                  <tr key={pt.time || idx}>
                    <td className="px-3 py-1.5 font-medium">
                      {String(pt.hourIndex % 24).padStart(2, "0")}:00
                    </td>
                    <td className="px-3 py-1.5">{pt.pm25 !== null ? pt.pm25.toFixed(1) : "—"}</td>
                    <td className="px-3 py-1.5">{pt.pm10 !== null ? pt.pm10.toFixed(1) : "—"}</td>
                    <td className="px-3 py-1.5">{pt.usAqi !== null ? Math.round(pt.usAqi) : "—"}</td>
                    <td className="px-3 py-1.5">{sev.label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
