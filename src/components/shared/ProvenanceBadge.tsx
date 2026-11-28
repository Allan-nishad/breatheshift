"use client";

import type { DataProvenance, ReliabilityLevel } from "@/schemas/domain";

const PROVENANCE_LABELS: Record<DataProvenance, { label: string; style: string }> = {
  live_modeled: {
    label: "Live Modeled Forecast",
    style: "bg-emerald-50 text-emerald-900 border-emerald-300",
  },
  cached: {
    label: "Cached Forecast",
    style: "bg-sky-50 text-sky-900 border-sky-300",
  },
  stale: {
    label: "Stale Cached Data",
    style: "bg-amber-50 text-amber-900 border-amber-300",
  },
  synthetic_demo: {
    label: "Synthetic Demo Fixture",
    style: "bg-purple-50 text-purple-900 border-purple-300",
  },
  user_provided: {
    label: "User-Provided",
    style: "bg-stone-100 text-stone-800 border-stone-300",
  },
  documented_guidance: {
    label: "Documented Guidance",
    style: "bg-stone-100 text-stone-800 border-stone-300",
  },
  scenario_assumption: {
    label: "Scenario Assumption",
    style: "bg-amber-50 text-amber-900 border-amber-300",
  },
  unavailable: {
    label: "Unavailable",
    style: "bg-red-50 text-red-900 border-red-300",
  },
};

const RELIABILITY_LABELS: Record<ReliabilityLevel, string> = {
  supported: "Supported by forecast & constraints",
  assumption_dependent: "Assumption-dependent",
  limited_data: "Limited data",
  demonstration: "Demonstration scenario",
};

export function ProvenanceBadge({
  provenance,
  reliability,
}: {
  provenance: DataProvenance;
  reliability?: ReliabilityLevel;
}) {
  const info = PROVENANCE_LABELS[provenance];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
      <span className={`rounded border px-2 py-0.5 font-medium ${info.style}`}>{info.label}</span>
      {reliability && (
        <span className="rounded border border-[#e2dfd7] bg-[#f3f1ec] px-2 py-0.5 text-[#4a524d]">
          {RELIABILITY_LABELS[reliability]}
        </span>
      )}
    </span>
  );
}
