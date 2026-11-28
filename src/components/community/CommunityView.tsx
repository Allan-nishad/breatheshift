"use client";

import { useState, useMemo } from "react";
import { Users, Printer, Copy, Check } from "lucide-react";
import type { AirQualityForecast, HouseholdProfile, TravelMode } from "@/schemas/domain";
import type { OptimizationResult } from "@/domain/optimization/optimizer";
import {
  calculateCommunityImpact,
  COMMUNITY_ACTION_LABELS,
  type CommunityActionType,
  type CommunityType,
} from "@/domain/community/calculator";
import { generateIndoorRecommendations } from "@/domain/indoor/engine";
import { formatMinutesAsTime } from "@/domain/routines/validator";

interface CommunityViewProps {
  profile: HouseholdProfile;
  forecast: AirQualityForecast;
  optimization: OptimizationResult;
}

export function CommunityView({ profile, forecast, optimization }: CommunityViewProps) {
  const [communityType, setCommunityType] = useState<CommunityType>("apartment_community");
  const [actionType, setActionType] = useState<CommunityActionType>("carpooling");
  const [totalHouseholds, setTotalHouseholds] = useState(120);
  const [adoptionPercent, setAdoptionPercent] = useState(25);
  const [avoidedTrips, setAvoidedTrips] = useState(3);
  const [avgDistanceKm, setAvgDistanceKm] = useState(6);
  const [replacedMode, setReplacedMode] = useState<TravelMode>("car_petrol");
  const [copied, setCopied] = useState(false);

  const impact = useMemo(
    () =>
      calculateCommunityImpact({
        communityType,
        actionType,
        totalHouseholds,
        adoptionPercent,
        avoidedTripsPerWeekPerHousehold: avoidedTrips,
        avgTripDistanceKm: avgDistanceKm,
        replacedTravelMode: replacedMode,
      }),
    [
      communityType,
      actionType,
      totalHouseholds,
      adoptionPercent,
      avoidedTrips,
      avgDistanceKm,
      replacedMode,
    ]
  );

  const indoor = useMemo(
    () => generateIndoorRecommendations(profile.indoorContext, forecast),
    [profile.indoorContext, forecast]
  );

  const origExp = optimization.originalExposure.activityWeightedProxyUgHm3;
  const optExp = optimization.optimizedExposure.activityWeightedProxyUgHm3;
  const expDelta = origExp - optExp;

  const origEm = optimization.originalEmissions.totalOperationalCo2eKg;
  const optEm = optimization.optimizedEmissions.totalOperationalCo2eKg;
  const emDelta = origEm - optEm;

  const handleCopyCard = async () => {
    const lines = [
      `BreatheShift Smog Day Card — ${forecast.location.name}`,
      `Data: ${forecast.provenance.replace("_", " ")} | Current PM2.5: ${forecast.current.pm25 ?? "N/A"} µg/m³ | US AQI: ${forecast.current.usAqi ?? "N/A"}`,
      `Modeled Exposure Change: ${expDelta >= 0 ? `-${expDelta.toFixed(1)}` : `+${Math.abs(expDelta).toFixed(1)}`} µg·h/m³ | Operational CO2e Change: ${emDelta >= 0 ? `-${emDelta.toFixed(2)}` : `+${Math.abs(emDelta).toFixed(2)}`} kg`,
      `Preserved Mandatory Commitments: ${optimization.preservedFixedCount}`,
      "",
      "Revised Routine:",
      ...optimization.optimizedActivities.map(
        (a) =>
          `- ${formatMinutesAsTime(a.startMinute)} (${a.durationMinutes}m): ${a.title} [${a.indoorOutdoor}]`
      ),
      "",
      `Ventilation Window: ${indoor.ventilation.guidance}`,
      `Community Pledge: ${COMMUNITY_ACTION_LABELS[actionType]} (${impact.participatingHouseholds} households, est. ${impact.weeklyAvoidedCo2eKg.toFixed(1)} kg CO2e/week avoided)`,
      "",
      "Note: Scenario model estimates only; does not constitute medical advice.",
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Community Impact Multiplier */}
      <section
        aria-label="Community Impact Multiplier"
        className="no-print rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#1f2421]">
          <Users className="h-4 w-4 text-[#1b4332]" aria-hidden="true" />
          Community Impact Multiplier
        </h2>
        <p className="mt-0.5 text-xs text-[#4a524d]">
          Model hypothetical collective impact for apartment associations, schools, and
          neighborhoods.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="comm-type" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Community Group
            </label>
            <select
              id="comm-type"
              value={communityType}
              onChange={(e) => setCommunityType(e.target.value as CommunityType)}
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            >
              <option value="apartment_community">Apartment Association / RWA</option>
              <option value="school_community">School Community</option>
              <option value="residential_association">Residential Society</option>
              <option value="neighborhood_group">Neighborhood Group</option>
            </select>
          </div>

          <div>
            <label htmlFor="comm-action" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Collective Action
            </label>
            <select
              id="comm-action"
              value={actionType}
              onChange={(e) => setActionType(e.target.value as CommunityActionType)}
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            >
              {Object.entries(COMMUNITY_ACTION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="comm-mode" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Replaced Vehicle Mode
            </label>
            <select
              id="comm-mode"
              value={replacedMode}
              onChange={(e) => setReplacedMode(e.target.value as TravelMode)}
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            >
              <option value="car_petrol">Petrol Car (0.171 kg/km)</option>
              <option value="two_wheeler">Two-Wheeler (0.062 kg/km)</option>
              <option value="car_ev">Electric Car (0.095 kg/km)</option>
            </select>
          </div>

          <div>
            <label htmlFor="comm-hh" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Total Households
            </label>
            <input
              id="comm-hh"
              type="number"
              min={1}
              max={10000}
              value={totalHouseholds}
              onChange={(e) => setTotalHouseholds(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="comm-adopt" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Hypothetical Adoption ({adoptionPercent}%)
            </label>
            <input
              id="comm-adopt"
              type="range"
              min={5}
              max={100}
              step={5}
              value={adoptionPercent}
              onChange={(e) => setAdoptionPercent(Number(e.target.value))}
              className="mt-2 w-full accent-[#1b4332]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="comm-trips" className="mb-1 block text-xs font-medium text-[#4a524d]">
                Trips/wk/hh
              </label>
              <input
                id="comm-trips"
                type="number"
                min={0}
                max={30}
                value={avoidedTrips}
                onChange={(e) => setAvoidedTrips(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="comm-dist" className="mb-1 block text-xs font-medium text-[#4a524d]">
                Avg km/trip
              </label>
              <input
                id="comm-dist"
                type="number"
                min={0}
                max={100}
                value={avgDistanceKm}
                onChange={(e) => setAvgDistanceKm(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-2.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4" aria-live="polite">
          <div className="rounded border border-[#e2dfd7] bg-[#faf9f6] p-3">
            <p className="text-[11px] text-[#4a524d]">Participating Households</p>
            <p className="text-lg font-bold text-[#1f2421]">{impact.participatingHouseholds}</p>
          </div>
          <div className="rounded border border-[#e2dfd7] bg-[#faf9f6] p-3">
            <p className="text-[11px] text-[#4a524d]">Weekly Avoided Trips</p>
            <p className="text-lg font-bold text-[#1f2421]">{impact.weeklyAvoidedTrips}</p>
          </div>
          <div className="rounded border border-[#e2dfd7] bg-[#faf9f6] p-3">
            <p className="text-[11px] text-[#4a524d]">Weekly Avoided CO2e</p>
            <p className="text-lg font-bold text-[#1b4332]">
              {impact.weeklyAvoidedCo2eKg.toFixed(1)} kg
            </p>
          </div>
          <div className="rounded border border-[#e2dfd7] bg-[#faf9f6] p-3">
            <p className="text-[11px] text-[#4a524d]">4-Week Projection</p>
            <p className="text-lg font-bold text-[#1b4332]">
              {impact.fourWeekAvoidedCo2eKg.toFixed(1)} kg CO2e
            </p>
          </div>
        </div>

        <div className="mt-3 text-xs text-[#4a524d]">
          <p className="font-medium text-[#1f2421]">Assumptions &amp; Limitations:</p>
          <ul className="mt-1 list-disc pl-5">
            {impact.assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
            {impact.limitations.map((l, i) => (
              <li key={`lim-${i}`}>{l}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Printable Smog Day Card */}
      <section
        aria-label="Printable Smog Day Card"
        className="print-only-card rounded-lg border-2 border-[#1b4332] bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2dfd7] pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1b4332]">
              BreatheShift — Smog Day Card
            </p>
            <h3 className="text-lg font-bold text-[#1f2421]">{forecast.location.name}</h3>
            <p className="text-xs text-[#4a524d]">
              Timestamp: {new Date(forecast.fetchedAt).toLocaleString()} • Source:{" "}
              {forecast.provenance.replace("_", " ")} • PM2.5:{" "}
              {forecast.current.pm25 !== null ? `${Math.round(forecast.current.pm25)} µg/m³` : "N/A"}{" "}
              • US AQI: {forecast.current.usAqi !== null ? Math.round(forecast.current.usAqi) : "N/A"}
            </p>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyCard}
              className="inline-flex items-center gap-1.5 rounded border border-[#e2dfd7] bg-[#f3f1ec] px-3 py-1.5 text-xs font-medium text-[#1f2421] hover:bg-[#e8e5dd]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#1b4332]" aria-hidden="true" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy Summary
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded bg-[#1b4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143326]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" /> Print Smog Day Card
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
              Revised Household Schedule ({optimization.preservedFixedCount} Fixed Preserved)
            </h4>
            <ul className="mt-2 space-y-1.5 text-xs">
              {optimization.optimizedActivities.map((act) => (
                <li
                  key={act.id}
                  className="flex items-center justify-between rounded bg-[#faf9f6] px-2.5 py-1.5"
                >
                  <span className="font-medium text-[#1f2421]">
                    {formatMinutesAsTime(act.startMinute)} — {act.title}
                  </span>
                  <span className="text-[#4a524d]">
                    {act.indoorOutdoor} {act.isFixed ? "(Fixed)" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded bg-[#faf9f6] p-3">
              <p className="font-semibold text-[#1f2421]">Modeled Daily Impact</p>
              <p className="mt-1 text-[#4a524d]">
                Activity-Weighted Exposure:{" "}
                <strong>
                  {origExp.toFixed(1)} → {optExp.toFixed(1)} µg·h/m³
                </strong>
              </p>
              <p className="text-[#4a524d]">
                Operational Transport CO2e:{" "}
                <strong>
                  {origEm.toFixed(2)} → {optEm.toFixed(2)} kg
                </strong>
              </p>
            </div>

            <div className="rounded bg-[#faf9f6] p-3">
              <p className="font-semibold text-[#1f2421]">Indoor &amp; Ventilation Guidance</p>
              <p className="mt-1 text-[#4a524d]">{indoor.ventilation.guidance}</p>
              <ul className="mt-1 list-disc pl-4 text-[#4a524d]">
                {indoor.recommendations.slice(0, 3).map((r) => (
                  <li key={r.id}>{r.action}</li>
                ))}
              </ul>
            </div>

            <div className="rounded bg-[#faf9f6] p-3">
              <p className="font-semibold text-[#1f2421]">Community Action Pledge</p>
              <p className="mt-1 text-[#4a524d]">
                {COMMUNITY_ACTION_LABELS[actionType]} ({impact.participatingHouseholds} participating
                households; hypothetical {impact.weeklyAvoidedCo2eKg.toFixed(1)} kg CO2e/week).
              </p>
            </div>
          </div>
        </div>

        <p className="mt-4 border-t border-[#e2dfd7] pt-2 text-[11px] text-[#4a524d]">
          Assumptions &amp; Limitations: Exposure proxies use configurable microenvironment and
          exertion assumptions (WHO_AQG_2021, EPA_INDOOR_AIR, DEFRA_GHG_FACTORS). No personal
          medical information is included. Seek medical care for severe breathing symptoms.
        </p>
      </section>
    </div>
  );
}
