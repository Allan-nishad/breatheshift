"use client";

import { useState, useEffect, useRef } from "react";
import {
  Search,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  ArrowRight,
  Lock,
} from "lucide-react";
import type { AirQualityForecast, HouseholdProfile, LocationInfo } from "@/schemas/domain";
import type { TabId } from "@/components/BreatheShiftApp";
import type { OptimizationResult } from "@/domain/optimization/optimizer";
import { formatMinutesAsTime } from "@/domain/routines/validator";
import { ProvenanceBadge } from "@/components/shared/ProvenanceBadge";
import { HourlyPm25Chart } from "@/components/shared/HourlyPm25Chart";

interface TodayViewProps {
  forecast: AirQualityForecast;
  isLoadingForecast: boolean;
  forecastError: string | null;
  mode: "live" | "demo";
  onModeChange: (mode: "live" | "demo") => void;
  onSelectLocation: (loc: LocationInfo) => void;
  onLoadDelhiPreset: () => void;
  profile: HouseholdProfile;
  optimization: OptimizationResult;
  onNavigate: (tab: TabId) => void;
}

const QUICK_CITIES: readonly LocationInfo[] = [
  { name: "New Delhi", country: "India", latitude: 28.6139, longitude: 77.209, timezone: "Asia/Kolkata" },
  { name: "Mumbai", country: "India", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
  { name: "Bengaluru", country: "India", latitude: 12.9716, longitude: 77.5946, timezone: "Asia/Kolkata" },
];

function getAirQualitySummary(pm25: number | null): { label: string; color: string } {
  if (pm25 === null) return { label: "Unavailable", color: "text-[#4a524d]" };
  if (pm25 <= 15) return { label: "Good (≤15 µg/m³)", color: "text-emerald-800" };
  if (pm25 <= 35) return { label: "Moderate", color: "text-lime-800" };
  if (pm25 <= 55) return { label: "Unhealthy for Sensitive Groups", color: "text-amber-800" };
  if (pm25 <= 150) return { label: "Unhealthy", color: "text-orange-800" };
  if (pm25 <= 250) return { label: "Very Unhealthy", color: "text-red-800" };
  return { label: "Severe Winter Smog", color: "text-red-900" };
}

export function TodayView({
  forecast,
  isLoadingForecast,
  forecastError,
  mode,
  onModeChange,
  onSelectLocation,
  onLoadDelhiPreset,
  profile,
  optimization,
  onNavigate,
}: TodayViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<LocationInfo[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const timer = setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSearching(true);
      setSearchError(null);

      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { results?: LocationInfo[]; error?: string };
        if (!res.ok) throw new Error(data.error || "Location search failed");
        setSearchResults(data.results ?? []);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setSearchError(err instanceof Error ? err.message : "Search failed");
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const origWeighted = optimization.originalExposure.activityWeightedProxyUgHm3;
  const optWeighted = optimization.optimizedExposure.activityWeightedProxyUgHm3;
  const expDelta = origWeighted - optWeighted;
  const expPct = origWeighted > 0 ? (expDelta / origWeighted) * 100 : 0;

  const origEm = optimization.originalEmissions.totalOperationalCo2eKg;
  const optEm = optimization.optimizedEmissions.totalOperationalCo2eKg;
  const emDelta = origEm - optEm;

  const airSummary = getAirQualitySummary(forecast.current.pm25);

  return (
    <div className="space-y-6">
      {/* Simple Top Bar: Demo + City Search */}
      <section
        aria-label="Scenario and Location Controls"
        className="rounded-xl border border-[#e2dfd7] bg-white p-5"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#1f2421]">
              Your Cleanest Feasible Day
            </h2>
            <p className="text-sm text-[#4a524d]">
              Active household: <strong>{profile.name}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadDelhiPreset}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1b4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Load Delhi Winter Smog Family Scenario
            </button>
            <div
              role="group"
              aria-label="Environmental data mode"
              className="inline-flex rounded-lg border border-[#e2dfd7] bg-[#f3f1ec] p-0.5"
            >
              <button
                type="button"
                onClick={() => onModeChange("demo")}
                aria-pressed={mode === "demo"}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  mode === "demo"
                    ? "bg-white text-[#1f2421] shadow-xs"
                    : "text-[#4a524d] hover:text-[#1f2421]"
                }`}
              >
                Smog Demo
              </button>
              <button
                type="button"
                onClick={() => onModeChange("live")}
                aria-pressed={mode === "live"}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  mode === "live"
                    ? "bg-white text-[#1f2421] shadow-xs"
                    : "text-[#4a524d] hover:text-[#1f2421]"
                }`}
              >
                Live Air Quality
              </button>
            </div>
          </div>
        </div>

        {/* City Search */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[#e2dfd7] pt-4 sm:flex-row sm:items-end">
          <div className="relative flex-1">
            <label
              htmlFor="location-search-input"
              className="mb-1 block text-xs font-medium text-[#4a524d]"
            >
              Check live air quality for any city
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#4a524d]"
                aria-hidden="true"
              />
              <input
                id="location-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim().length < 2) {
                    setSearchResults([]);
                    setSearchError(null);
                  }
                }}
                placeholder="Search city (e.g., Delhi, Mumbai, Bengaluru, London)..."
                className="w-full rounded-lg border border-[#e2dfd7] bg-[#faf9f6] py-2 pl-9 pr-3 text-sm text-[#1f2421]"
              />
            </div>
            {isSearching && (
              <p className="mt-1 text-xs text-[#4a524d]" role="status">
                Searching...
              </p>
            )}
            {searchError && (
              <p className="mt-1 text-xs text-red-700" role="alert">
                {searchError}
              </p>
            )}
            {searchResults.length > 0 && (
              <ul
                aria-label="Matching locations"
                className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-[#e2dfd7] bg-white shadow-sm"
              >
                {searchResults.map((loc) => (
                  <li key={loc.id ?? `${loc.latitude}-${loc.longitude}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLocation(loc);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-[#f3f1ec]"
                    >
                      <span className="font-medium text-[#1f2421]">
                        {loc.name}
                        {loc.admin1 ? `, ${loc.admin1}` : ""} — {loc.country}
                      </span>
                      <span className="text-xs text-[#4a524d]">{loc.timezone}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CITIES.map((quick) => (
              <button
                key={quick.name}
                type="button"
                onClick={() => onSelectLocation(quick)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e2dfd7] bg-[#f3f1ec] px-2.5 py-2 text-xs font-medium text-[#1f2421] hover:bg-[#e8e5dd]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#1b4332]" aria-hidden="true" />
                {quick.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 3 Simple Key Numbers */}
      <section aria-label="Today's Air and Impact Summary" className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
              Air Outside Right Now
            </p>
            {isLoadingForecast && (
              <RefreshCw className="h-4 w-4 animate-spin text-[#1b4332]" aria-label="Loading forecast" />
            )}
          </div>
          <p className={`mt-1 text-xl font-bold ${airSummary.color}`}>{airSummary.label}</p>
          <p className="mt-1 text-sm text-[#1f2421]">
            <strong>{forecast.current.pm25 !== null ? Math.round(forecast.current.pm25) : "—"}</strong>{" "}
            µg/m³ PM2.5 •{" "}
            <strong>{forecast.current.usAqi !== null ? Math.round(forecast.current.usAqi) : "—"}</strong>{" "}
            US AQI
          </p>
          <div className="mt-3">
            <ProvenanceBadge provenance={forecast.provenance} reliability={forecast.reliability} />
          </div>
          <p className="mt-1.5 text-[11px] text-[#4a524d]">{forecast.location.name}</p>
          {forecastError && (
            <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-800" role="alert">
              {forecastError}
            </p>
          )}
        </div>

        <div className="rounded-xl border-2 border-[#1b4332] bg-emerald-50/40 p-5" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#1b4332]">
            Pollution Breathed Reduction
          </p>
          <p className="mt-1 text-3xl font-bold text-[#1b4332]">
            {expDelta > 0 ? `${expPct.toFixed(0)}% less` : "0% change"}
          </p>
          <p className="mt-1 text-xs text-[#4a524d]">
            Activity-weighted proxy: {origWeighted.toFixed(0)} → {optWeighted.toFixed(0)} µg·h/m³
          </p>
          <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#1f2421]">
            <Lock className="h-3.5 w-3.5 text-[#1b4332]" aria-hidden="true" />
            {optimization.preservedFixedCount} fixed commitments preserved
          </p>
        </div>

        <div className="rounded-xl border border-[#e2dfd7] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
            Emissions &amp; Cost Impact
          </p>
          <p className="mt-1 text-2xl font-bold text-[#1f2421]">
            {emDelta >= 0 ? `${emDelta.toFixed(2)} kg CO₂ saved` : `+${Math.abs(emDelta).toFixed(2)} kg CO₂`}
          </p>
          <p className="mt-1 text-sm text-[#4a524d]">
            Extra daily spending: <strong>₹{optimization.optimizedCostInr}</strong>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate("plan")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4332] underline"
            >
              Adjust routine <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("ai")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4332] underline"
            >
              Ask Gemini AI <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* What to Change Today */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-label="Recommended Routine Changes"
          className="rounded-xl border border-[#e2dfd7] bg-white p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#1f2421]">
              What to Change Today ({optimization.changes.length} steps)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("plan")}
              className="text-xs font-semibold text-[#1b4332] underline"
            >
              Edit / What-If →
            </button>
          </div>

          {!optimization.isValid ? (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900" role="alert">
              <p className="font-semibold">Schedule conflict detected:</p>
              <ul className="mt-1 list-disc pl-4">
                {optimization.validationErrors.map((e, i) => (
                  <li key={i}>{e.message}</li>
                ))}
              </ul>
            </div>
          ) : optimization.changes.length === 0 ? (
            <p className="text-sm text-[#4a524d]">
              {optimization.noImprovementReason ??
                "Your current routine is already optimal for your constraints."}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {optimization.changes.map((ch) => (
                <li
                  key={ch.activityId}
                  className="rounded-lg border border-[#e2dfd7] bg-[#faf9f6] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-[#1f2421]">
                      {ch.activityTitle} — {ch.memberName}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1b4332]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatMinutesAsTime(ch.originalStartMinute)} →{" "}
                      {formatMinutesAsTime(ch.optimizedStartMinute)}
                    </span>
                  </div>
                  <p className="mt-1 text-[#4a524d]">{ch.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Trade-off Alerts"
          className="rounded-xl border border-[#e2dfd7] bg-white p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#1f2421]">
              Watch Out For ({optimization.conflicts.length} trade-offs)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("home")}
              className="text-xs font-semibold text-[#1b4332] underline"
            >
              Indoor Tips &amp; Card →
            </button>
          </div>
          {optimization.conflicts.length === 0 ? (
            <p className="text-sm text-[#4a524d]">
              No exposure vs. emissions trade-offs detected in your current options.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {optimization.conflicts.map((conf) => (
                <li
                  key={conf.id}
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">{conf.title}</p>
                      <p className="mt-0.5">{conf.description}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Hourly Chart */}
      <HourlyPm25Chart hourly={forecast.hourly} />
    </div>
  );
}
