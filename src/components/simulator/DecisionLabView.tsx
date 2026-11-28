"use client";

import { useState, useMemo } from "react";
import { RotateCcw, AlertTriangle, Sliders } from "lucide-react";
import type { Activity, AirQualityForecast, HouseholdProfile } from "@/schemas/domain";
import type { OptimizationResult } from "@/domain/optimization/optimizer";
import {
  calculateExposureSensitivity,
  calculateRoutineExposure,
} from "@/domain/impact/exposure";
import {
  calculateRoutineEmissions,
  detectExposureEmissionConflicts,
} from "@/domain/impact/emissions";
import { formatMinutesAsTime, validateSchedule } from "@/domain/routines/validator";

interface DecisionLabViewProps {
  profile: HouseholdProfile;
  forecast: AirQualityForecast;
  optimization: OptimizationResult;
}

export function DecisionLabView({ profile, forecast, optimization }: DecisionLabViewProps) {
  // User counterfactual overrides keyed by activityId -> { startMinute?, selectedAlternativeId? }
  const [overrides, setOverrides] = useState<
    Record<string, { startMinute?: number; selectedAlternativeId?: string }>
  >({});

  const counterfactualActivities: Activity[] = useMemo(() => {
    return optimization.optimizedActivities.map((act) => {
      const ov = overrides[act.id];
      if (!ov) return act;
      const alt = ov.selectedAlternativeId
        ? act.alternatives.find((a) => a.id === ov.selectedAlternativeId)
        : undefined;
      return {
        ...act,
        startMinute: ov.startMinute ?? act.startMinute,
        ...(alt
          ? {
              category: alt.category,
              microenvironment: alt.microenvironment,
              travelMode: alt.travelMode,
              indoorOutdoor: alt.indoorOutdoor,
              intensity: alt.intensity,
              additionalCostInr: alt.additionalCostInr,
              selectedAlternativeId: alt.id,
            }
          : {}),
      };
    });
  }, [optimization.optimizedActivities, overrides]);

  const cfValidation = useMemo(
    () => validateSchedule(counterfactualActivities, profile),
    [counterfactualActivities, profile]
  );

  const cfExposure = useMemo(
    () => calculateRoutineExposure(counterfactualActivities, forecast.hourly, profile.indoorContext),
    [counterfactualActivities, forecast.hourly, profile.indoorContext]
  );

  const cfEmissions = useMemo(
    () => calculateRoutineEmissions(counterfactualActivities),
    [counterfactualActivities]
  );

  const cfConflicts = useMemo(
    () =>
      detectExposureEmissionConflicts(
        counterfactualActivities,
        forecast.hourly,
        profile.indoorContext
      ),
    [counterfactualActivities, forecast.hourly, profile.indoorContext]
  );

  const sensitivity = useMemo(
    () =>
      calculateExposureSensitivity(
        counterfactualActivities,
        forecast.hourly,
        profile.indoorContext
      ),
    [counterfactualActivities, forecast.hourly, profile.indoorContext]
  );

  const origWeighted = optimization.originalExposure.activityWeightedProxyUgHm3;
  const cfWeighted = cfExposure.activityWeightedProxyUgHm3;
  const expDiff = origWeighted - cfWeighted;

  const origEm = optimization.originalEmissions.totalOperationalCo2eKg;
  const cfEm = cfEmissions.totalOperationalCo2eKg;
  const emDiff = origEm - cfEm;

  const disruption = counterfactualActivities.reduce((acc, act, i) => {
    const orig = optimization.originalActivities[i];
    return orig ? acc + Math.abs(act.startMinute - orig.startMinute) : acc;
  }, 0);

  return (
    <div className="space-y-6">
      <section
        aria-label="Counterfactual Decision Lab Header"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#1f2421]">
              <Sliders className="h-4 w-4 text-[#1b4332]" aria-hidden="true" />
              Counterfactual Decision Lab (Live Deterministic Recalculation)
            </h2>
            <p className="mt-0.5 text-xs text-[#4a524d]">
              Test &ldquo;what-if&rdquo; changes to timing or travel/indoor modes. Metrics
              recalculate locally in real time without calling Gemini.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOverrides({})}
            className="inline-flex items-center gap-1.5 rounded border border-[#e2dfd7] bg-[#f3f1ec] px-3 py-1.5 text-xs font-medium text-[#1f2421] hover:bg-[#e8e5dd]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Optimizer Proposal
          </button>
        </div>
      </section>

      {/* Live Before vs After Summary */}
      <section
        aria-label="Before versus Counterfactual Metrics"
        aria-live="polite"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
          <p className="text-xs font-medium text-[#4a524d]">Activity-Weighted Exposure</p>
          <p className="mt-1 text-xl font-bold text-[#1f2421]">{cfWeighted.toFixed(1)} µg·h/m³</p>
          <p className="mt-1 text-xs text-[#1b4332]">
            {expDiff >= 0
              ? `-${expDiff.toFixed(1)} vs original (${origWeighted.toFixed(1)})`
              : `+${Math.abs(expDiff).toFixed(1)} vs original (${origWeighted.toFixed(1)})`}
          </p>
        </div>

        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
          <p className="text-xs font-medium text-[#4a524d]">Operational Transport CO2e</p>
          <p className="mt-1 text-xl font-bold text-[#1f2421]">{cfEm.toFixed(2)} kg</p>
          <p className="mt-1 text-xs text-[#1b4332]">
            {emDiff >= 0
              ? `-${emDiff.toFixed(2)} kg vs original (${origEm.toFixed(2)})`
              : `+${Math.abs(emDiff).toFixed(2)} kg vs original`}
          </p>
        </div>

        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
          <p className="text-xs font-medium text-[#4a524d]">Additional Cost &amp; Disruption</p>
          <p className="mt-1 text-xl font-bold text-[#1f2421]">
            ₹{cfValidation.totalAdditionalCostInr} • {disruption} min
          </p>
          <p className="mt-1 text-xs text-[#4a524d]">
            {optimization.preservedFixedCount} fixed commitments preserved
          </p>
        </div>

        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
          <p className="text-xs font-medium text-[#4a524d]">Assumption Sensitivity Band</p>
          <p className="mt-1 text-sm font-semibold text-[#1f2421]">
            Low {sensitivity.lowWeightedUgHm3.toFixed(0)} / Central{" "}
            {sensitivity.centralWeightedUgHm3.toFixed(0)} / High{" "}
            {sensitivity.highWeightedUgHm3.toFixed(0)}
          </p>
          <p className="mt-1 text-xs text-[#4a524d]">
            Data completeness: {(cfExposure.completenessRatio * 100).toFixed(0)}%
          </p>
        </div>
      </section>

      {!cfValidation.isValid && (
        <div
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          role="alert"
        >
          <p className="font-semibold">Counterfactual Constraint Violation</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {cfValidation.errors.map((err, i) => (
              <li key={i}>{err.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Interactive Per-Activity Counterfactual Controls */}
      <section
        aria-label="Activity Counterfactual Controls"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <h3 className="mb-3 text-sm font-semibold text-[#1f2421]">
          Adjust Individual Recommendations
        </h3>
        <div className="space-y-3">
          {counterfactualActivities.map((act) => {
            const actExp = cfExposure.perActivity[act.id]?.activityWeightedProxyUgHm3;
            const actEm = cfEmissions.perActivityCo2eKg[act.id] ?? 0;

            return (
              <div
                key={act.id}
                className="flex flex-col gap-3 rounded-md border border-[#e2dfd7] bg-[#faf9f6] p-3 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-[200px]">
                  <p className="text-sm font-semibold text-[#1f2421]">{act.title}</p>
                  <p className="text-xs text-[#4a524d]">
                    {formatMinutesAsTime(act.startMinute)} ({act.durationMinutes} min) •{" "}
                    {act.isFixed ? "Fixed Commitment" : "Flexible"} • Weighted:{" "}
                    {actExp !== null && actExp !== undefined ? `${actExp.toFixed(1)} µg·h/m³` : "N/A"}{" "}
                    • {actEm.toFixed(2)} kg CO2e
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {!act.isFixed && (
                    <div>
                      <label
                        htmlFor={`cf-time-${act.id}`}
                        className="mb-1 block text-[11px] font-medium text-[#4a524d]"
                      >
                        Start Hour ({formatMinutesAsTime(act.startMinute)})
                      </label>
                      <input
                        id={`cf-time-${act.id}`}
                        type="range"
                        min={act.earliestStartMinute}
                        max={Math.max(
                          act.earliestStartMinute,
                          act.latestEndMinute - act.durationMinutes
                        )}
                        step={30}
                        value={act.startMinute}
                        onChange={(e) =>
                          setOverrides((prev) => ({
                            ...prev,
                            [act.id]: {
                              ...prev[act.id],
                              startMinute: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-36 accent-[#1b4332]"
                      />
                    </div>
                  )}

                  {act.alternatives.length > 0 && (
                    <div>
                      <label
                        htmlFor={`cf-alt-${act.id}`}
                        className="mb-1 block text-[11px] font-medium text-[#4a524d]"
                      >
                        Mode / Setting
                      </label>
                      <select
                        id={`cf-alt-${act.id}`}
                        value={act.selectedAlternativeId ?? act.alternatives[0]?.id ?? ""}
                        onChange={(e) =>
                          setOverrides((prev) => ({
                            ...prev,
                            [act.id]: {
                              ...prev[act.id],
                              selectedAlternativeId: e.target.value,
                            },
                          }))
                        }
                        className="rounded border border-[#e2dfd7] bg-white px-2.5 py-1.5 text-xs text-[#1f2421]"
                      >
                        {act.alternatives.map((alt) => (
                          <option key={alt.id} value={alt.id}>
                            {alt.label} (₹{alt.additionalCostInr})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {cfConflicts.length > 0 && (
        <section
          aria-label="Counterfactual Conflict Alerts"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4"
        >
          <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Exposure-Emission Trade-off Alerts
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs text-amber-950">
            {cfConflicts.map((c) => (
              <li key={c.id}>
                <strong>{c.title}:</strong> {c.description}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
