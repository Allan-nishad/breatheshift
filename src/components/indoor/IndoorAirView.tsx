"use client";

import { useMemo } from "react";
import { Wind, ShieldCheck } from "lucide-react";
import type { AirQualityForecast, HouseholdProfile, IndoorContext } from "@/schemas/domain";
import { generateIndoorRecommendations } from "@/domain/indoor/engine";
import { EVIDENCE_REGISTRY } from "@/domain/evidence/registry";

interface IndoorAirViewProps {
  profile: HouseholdProfile;
  forecast: AirQualityForecast;
  onUpdateProfile: (profile: HouseholdProfile) => void;
}

export function IndoorAirView({ profile, forecast, onUpdateProfile }: IndoorAirViewProps) {
  const { recommendations, ventilation } = useMemo(
    () => generateIndoorRecommendations(profile.indoorContext, forecast),
    [profile.indoorContext, forecast]
  );

  const updateIndoor = (patch: Partial<IndoorContext>) => {
    onUpdateProfile({
      ...profile,
      indoorContext: { ...profile.indoorContext, ...patch },
    });
  };

  return (
    <div className="space-y-6">
      {/* Indoor Context Form */}
      <section
        aria-label="Household Indoor Environment Profile"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <h2 className="text-base font-semibold text-[#1f2421]">
          Contextual Indoor Air Engine
        </h2>
        <p className="mt-0.5 text-xs text-[#4a524d]">
          Configure your home environment to prioritize zero-cost and low-cost indoor air actions.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="cooking-method" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Primary Cooking Method
            </label>
            <select
              id="cooking-method"
              value={profile.indoorContext.cookingMethod}
              onChange={(e) =>
                updateIndoor({
                  cookingMethod: e.target.value as IndoorContext["cookingMethod"],
                })
              }
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            >
              <option value="lpg_induction">LPG / Induction</option>
              <option value="mixed">Mixed (LPG + Biomass/Solid)</option>
              <option value="solid_fuel">Solid Fuel</option>
            </select>
          </div>

          <div>
            <label htmlFor="cleaning-practice" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Floor Cleaning Practice
            </label>
            <select
              id="cleaning-practice"
              value={profile.indoorContext.cleaningPractice}
              onChange={(e) =>
                updateIndoor({
                  cleaningPractice: e.target.value as IndoorContext["cleaningPractice"],
                })
              }
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            >
              <option value="damp_mop">Damp Mopping / Wet Cloth</option>
              <option value="dry_sweep">Dry Sweeping / Dusting</option>
            </select>
          </div>

          <div>
            <label htmlFor="measured-indoor" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Optional Measured Indoor PM2.5 (µg/m³)
            </label>
            <input
              id="measured-indoor"
              type="number"
              min={0}
              max={2000}
              placeholder="Leave blank if unknown"
              value={profile.indoorContext.measuredIndoorPm25 ?? ""}
              onChange={(e) => {
                const raw = e.target.value.trim();
                updateIndoor({
                  measuredIndoorPm25: raw === "" ? null : Math.max(0, Number(raw) || 0),
                });
              }}
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={profile.indoorContext.hasKitchenExhaust}
              onChange={(e) => updateIndoor({ hasKitchenExhaust: e.target.checked })}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Kitchen Exhaust Fan Available
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={profile.indoorContext.hasAirPurifier}
              onChange={(e) => updateIndoor({ hasAirPurifier: e.target.checked })}
              className="h-4 w-4 accent-[#1b4332]"
            />
            HEPA Air Purifier Available
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={profile.indoorContext.incenseOrCoil}
              onChange={(e) => updateIndoor({ incenseOrCoil: e.target.checked })}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Uses Incense / Mosquito Coils
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={profile.indoorContext.indoorSmoking}
              onChange={(e) => updateIndoor({ indoorSmoking: e.target.checked })}
              className="h-4 w-4 accent-[#1b4332]"
            />
            Indoor Smoking Occurs
          </label>
        </div>
      </section>

      {/* Conditional Ventilation Intelligence */}
      <section
        aria-label="Conditional Ventilation Guidance"
        className={`rounded-lg border p-4 ${
          ventilation.isSevereAllDay
            ? "border-red-300 bg-red-50 text-red-950"
            : "border-[#e2dfd7] bg-white text-[#1f2421]"
        }`}
      >
        <div className="flex items-start gap-2.5">
          <Wind className="mt-0.5 h-5 w-5 shrink-0 text-[#1b4332]" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold">
              Conditional Ventilation Window: {ventilation.bestWindowLabel}
              {ventilation.bestWindowPm25 !== null ? ` (~${ventilation.bestWindowPm25} µg/m³)` : ""}
            </h3>
            <p className="mt-1 text-sm">{ventilation.guidance}</p>
            <p className="mt-1 text-xs opacity-85">Limitation: {ventilation.caveat}</p>
          </div>
        </div>
      </section>

      {/* Tailored Indoor Recommendations */}
      <section aria-label="Indoor Air Recommendations" className="grid gap-4 md:grid-cols-2">
        {recommendations.map((rec) => {
          const evidence = EVIDENCE_REGISTRY[rec.evidenceId];
          return (
            <article
              key={rec.id}
              className="rounded-lg border border-[#e2dfd7] bg-white p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#1f2421]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#1b4332]" aria-hidden="true" />
                  {rec.action}
                </h3>
                <span className="shrink-0 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900">
                  {rec.costCategory === "zero_cost"
                    ? "Zero Cost (₹0)"
                    : rec.costCategory === "low_cost"
                      ? "Low Cost"
                      : "Moderate Cost"}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#1f2421]">{rec.reason}</p>
              <p className="mt-2 text-[11px] text-[#4a524d]">
                <strong>Context:</strong> {rec.householdContext} • <strong>Conditions:</strong>{" "}
                {rec.applicableConditions}
              </p>
              <p className="mt-1 text-[11px] text-[#4a524d]">
                <strong>Limitation:</strong> {rec.limitation}
              </p>
              {evidence && (
                <p className="mt-2 text-[11px] text-[#1b4332]">
                  Source:{" "}
                  <a
                    href={evidence.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    {evidence.organization} — {evidence.id}
                  </a>
                </p>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
