"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Sparkles, RefreshCw, AlertTriangle, CheckCircle2, MapPin } from "lucide-react";
import type { AirQualityForecast, HouseholdProfile, LocationInfo } from "@/schemas/domain";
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
  onNavigate: (tab: string) => void;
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
    if (trimmed.length < 2) {
      return;
    }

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
        if (!res.ok) {
          throw new Error(data.error || "Location search failed");
        }
        setSearchResults(data.results ?? []);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setSearchError(err instanceof Error ? err.message : "Search failed");
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const origWeighted = optimization.originalExposure.activityWeightedProxyUgHm3;
  const optWeighted = optimization.optimizedExposure.activityWeightedProxyUgHm3;
  const expDelta = origWeighted - optWeighted;
  const expPct = origWeighted > 0 ? (expDelta / origWeighted) * 100 : 0;

  const origEm = optimization.originalEmissions.totalOperationalCo2eKg;
  const optEm = optimization.optimizedEmissions.totalOperationalCo2eKg;
  const emDelta = origEm - optEm;

  return (
    <div className="space-y-6">
      {/* Top Action & Scenario Banner */}
      <section
        aria-label="Scenario and Location Controls"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#1f2421]">
              The Cleanest Feasible Day — {profile.name}
            </h2>
            <p className="mt-0.5 text-sm text-[#4a524d]">
              Constraint-aware household schedule optimization using modeled hourly PM2.5.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadDelhiPreset}
              className="inline-flex items-center gap-2 rounded-md bg-[#1b4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Load Delhi Winter Smog Family Scenario
            </button>
            <div
              role="group"
              aria-label="Environmental data mode"
              className="inline-flex rounded-md border border-[#e2dfd7] bg-[#f3f1ec] p-0.5"
            >
              <button
                type="button"
                onClick={() => onModeChange("demo")}
                aria-pressed={mode === "demo"}
                className={`rounded px-3 py-1.5 text-xs font-medium ${
                  mode === "demo"
                    ? "bg-white text-[#1f2421] shadow-xs"
                    : "text-[#4a524d] hover:text-[#1f2421]"
                }`}
              >
                Reproducible Smog Demo
              </button>
              <button
                type="button"
                onClick={() => onModeChange("live")}
                aria-pressed={mode === "live"}
                className={`rounded px-3 py-1.5 text-xs font-medium ${
                  mode === "live"
                    ? "bg-white text-[#1f2421] shadow-xs"
                    : "text-[#4a524d] hover:text-[#1f2421]"
                }`}
              >
                Live Location Mode
              </button>
            </div>
          </div>
        </div>

        {/* Location Search */}
        <div className="mt-4 border-t border-[#e2dfd7] pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="relative flex-1">
              <label
                htmlFor="location-search-input"
                className="mb-1 block text-xs font-medium text-[#4a524d]"
              >
                Search city for live Open-Meteo air quality forecast (Indian & global cities)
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
                  placeholder="e.g., Delhi, Gurugram, Lucknow, Mumbai, London..."
                  className="w-full rounded-md border border-[#e2dfd7] bg-[#faf9f6] py-2 pl-9 pr-3 text-sm text-[#1f2421]"
                />
              </div>
              {isSearching && (
                <p className="mt-1 text-xs text-[#4a524d]" role="status">
                  Searching locations...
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
                  className="mt-1 max-h-48 overflow-y-auto rounded-md border border-[#e2dfd7] bg-white shadow-sm"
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
              {[
                { name: "New Delhi", country: "India", latitude: 28.6139, longitude: 77.209, timezone: "Asia/Kolkata" },
                { name: "Mumbai", country: "India", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" },
                { name: "Bengaluru", country: "India", latitude: 12.9716, longitude: 77.5946, timezone: "Asia/Kolkata" },
              ].map((quick) => (
                <button
                  key={quick.name}
                  type="button"
                  onClick={() => onSelectLocation(quick)}
                  className="inline-flex items-center gap-1 rounded border border-[#e2dfd7] bg-[#f3f1ec] px-2.5 py-2 text-xs font-medium text-[#1f2421] hover:bg-[#e8e5dd]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#1b4332]" aria-hidden="true" />
                  {quick.name} (Live)
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Current Environmental Conditions */}
      <section aria-label="Current Environmental Conditions" className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-[#4a524d]">Location</p>
              <h3 className="mt-1 text-base font-semibold text-[#1f2421]">
                {forecast.location.name}
              </h3>
              <p className="text-xs text-[#4a524d]">
                {forecast.location.country} • {forecast.location.timezone}
              </p>
            </div>
            {isLoadingForecast && (
              <RefreshCw className="h-4 w-4 animate-spin text-[#1b4332]" aria-label="Loading forecast" />
            )}
          </div>
          <div className="mt-3">
            <ProvenanceBadge provenance={forecast.provenance} reliability={forecast.reliability} />
          </div>
          <p className="mt-2 text-[11px] text-[#4a524d]">
            Updated: {new Date(forecast.fetchedAt).toLocaleString()} • {forecast.sourceAttribution}
          </p>
          {forecastError && (
            <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-800" role="alert">
              Live fetch error: {forecastError}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-[#4a524d]">
            Current Modeled PM2.5 & US AQI
          </p>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <span className="text-2xl font-bold text-[#1f2421]">
                {forecast.current.pm25 !== null ? Math.round(forecast.current.pm25) : "—"}
              </span>
              <span className="ml-1 text-xs text-[#4a524d]">µg/m³ PM2.5</span>
            </div>
            <div>
              <span className="text-2xl font-bold text-[#1f2421]">
                {forecast.current.usAqi !== null ? Math.round(forecast.current.usAqi) : "—"}
              </span>
              <span className="ml-1 text-xs text-[#4a524d]">US AQI</span>
            </div>
          </div>
          <p className="mt-2 text-xs text-[#4a524d]">
            Explicitly labeled as <strong>US AQI</strong> (not Indian CPCB AQI). WHO 24h guideline:
            15 µg/m³.
          </p>
        </div>

        <div className="rounded-lg border border-[#e2dfd7] bg-white p-4" aria-live="polite">
          <p className="text-xs font-medium uppercase tracking-wide text-[#4a524d]">
            Cleanest Feasible Day Impact
          </p>
          <div className="mt-2 space-y-1">
            <p className="text-xl font-bold text-[#1b4332]">
              {expDelta > 0
                ? `-${expDelta.toFixed(1)} µg·h/m³ (${expPct.toFixed(0)}% lower)`
                : "No exposure reduction"}
            </p>
            <p className="text-xs text-[#1f2421]">
              Operational CO2e:{" "}
              <strong>
                {emDelta >= 0 ? `-${emDelta.toFixed(2)}` : `+${Math.abs(emDelta).toFixed(2)}`} kg
              </strong>{" "}
              • Additional Cost: <strong>₹{optimization.optimizedCostInr}</strong>
            </p>
            <p className="text-xs text-[#4a524d]">
              {optimization.preservedFixedCount} fixed commitments preserved •{" "}
              {optimization.modifiedCount} activities optimized
            </p>
          </div>
        </div>
      </section>

      {/* Hourly Chart */}
      <HourlyPm25Chart hourly={forecast.hourly} />

      {/* Priority Recommendations & Conflicts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-label="Optimized Routine Highlights"
          className="rounded-lg border border-[#e2dfd7] bg-white p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1f2421]">
              Priority Routine Recommendations ({optimization.changes.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("lab")}
              className="text-xs font-semibold text-[#1b4332] underline hover:text-[#143326]"
            >
              Open Decision Lab →
            </button>
          </div>

          {!optimization.isValid ? (
            <div className="rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900" role="alert">
              <p className="font-semibold">Schedule has constraint conflicts:</p>
              <ul className="mt-1 list-disc pl-4">
                {optimization.validationErrors.map((e, i) => (
                  <li key={i}>{e.message}</li>
                ))}
              </ul>
            </div>
          ) : optimization.changes.length === 0 ? (
            <p className="text-sm text-[#4a524d]">
              {optimization.noImprovementReason ??
                "Current routine is already optimal for your constraints."}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {optimization.changes.map((ch) => (
                <li
                  key={ch.activityId}
                  className="rounded-md border border-[#e2dfd7] bg-[#faf9f6] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-[#1f2421]">
                      {ch.activityTitle} ({ch.memberName})
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#1b4332]">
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
          aria-label="Exposure-Emission Conflict Detector"
          className="rounded-lg border border-[#e2dfd7] bg-white p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1f2421]">
              Exposure vs. Emissions Trade-offs ({optimization.conflicts.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("assistant")}
              className="text-xs font-semibold text-[#1b4332] underline hover:text-[#143326]"
            >
              Ask Gemini Assistant →
            </button>
          </div>
          {optimization.conflicts.length === 0 ? (
            <p className="text-sm text-[#4a524d]">
              No competing exposure-emission conflicts detected across your current alternatives.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {optimization.conflicts.map((conf) => (
                <li
                  key={conf.id}
                  className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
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
    </div>
  );
}
