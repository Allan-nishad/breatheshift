"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { Leaf } from "lucide-react";
import type { Activity, AirQualityForecast, HouseholdProfile, LocationInfo } from "@/schemas/domain";
import { getDelhiWinterSmogDemoForecast } from "@/domain/air-quality/demo-fixture";
import { getDelhiWinterSmogFamilyPreset } from "@/domain/household/presets";
import { optimizeHouseholdRoutine } from "@/domain/optimization/optimizer";
import { TodayView } from "@/components/dashboard/TodayView";
import { DailyPlannerView } from "@/components/planner/DailyPlannerView";
import { DecisionLabView } from "@/components/simulator/DecisionLabView";
import { IndoorAirView } from "@/components/indoor/IndoorAirView";
import { CommunityView } from "@/components/community/CommunityView";
import { AiAssistantView } from "@/components/assistant/AiAssistantView";
import { MethodologyView } from "@/components/dashboard/MethodologyView";

const TABS = [
  { id: "today", label: "Today's Plan" },
  { id: "plan", label: "Edit & What-If" },
  { id: "home", label: "Home & Community" },
  { id: "ai", label: "AI & Science" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

const STORAGE_KEY_PREFS = "breatheshift_ui_prefs_v1";

export function BreatheShiftApp() {
  const initialPreset = useMemo(() => getDelhiWinterSmogFamilyPreset(), []);
  const demoForecast = useMemo(() => getDelhiWinterSmogDemoForecast(), []);

  const [activeTab, setActiveTab] = useState<TabId>("today");
  const [mode, setMode] = useState<"live" | "demo">("demo");
  const [forecast, setForecast] = useState<AirQualityForecast>(demoForecast);
  const [isLoadingForecast, setIsLoadingForecast] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [profile, setProfile] = useState<HouseholdProfile>(() => {
    const base = initialPreset.profile;
    if (typeof window === "undefined") return base;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFS);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          priority?: HouseholdProfile["priority"];
          budget?: HouseholdProfile["budget"];
        };
        return {
          ...base,
          priority: parsed.priority ?? base.priority,
          budget: parsed.budget ?? base.budget,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return base;
  });
  const [activities, setActivities] = useState<Activity[]>(initialPreset.activities);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({ priority: profile.priority, budget: profile.budget })
      );
    } catch {
      // Ignore storage errors
    }
  }, [profile.priority, profile.budget]);

  const fetchLiveForLocation = useCallback(async (loc: LocationInfo) => {
    setIsLoadingForecast(true);
    setForecastError(null);
    setMode("live");
    try {
      const params = new URLSearchParams({
        lat: String(loc.latitude),
        lon: String(loc.longitude),
        name: loc.name,
        country: loc.country,
        timezone: loc.timezone,
      });
      const res = await fetch(`/api/air-quality?${params.toString()}`);
      const data = (await res.json()) as { forecast?: AirQualityForecast; error?: string };
      if (!res.ok || !data.forecast) {
        throw new Error(data.error || "Live air quality fetch failed");
      }
      const liveForecast = data.forecast;
      setForecast(liveForecast);
      setProfile((prev) => ({ ...prev, location: liveForecast.location }));
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : "Live fetch error");
    } finally {
      setIsLoadingForecast(false);
    }
  }, []);

  const handleModeChange = (nextMode: "live" | "demo") => {
    setMode(nextMode);
    if (nextMode === "demo") {
      setForecast(demoForecast);
      setForecastError(null);
      setProfile((prev) => ({ ...prev, location: demoForecast.location }));
    } else {
      void fetchLiveForLocation({
        name: "New Delhi",
        country: "India",
        latitude: 28.6139,
        longitude: 77.209,
        timezone: "Asia/Kolkata",
      });
    }
  };

  const handleLoadDelhiPreset = () => {
    const preset = getDelhiWinterSmogFamilyPreset();
    setProfile(preset.profile);
    setActivities(preset.activities);
    setMode("demo");
    setForecast(demoForecast);
    setForecastError(null);
  };

  const handleResetLocalData = () => {
    try {
      localStorage.removeItem(STORAGE_KEY_PREFS);
    } catch {
      // ignore
    }
    handleLoadDelhiPreset();
    setActiveTab("today");
  };

  const optimization = useMemo(
    () => optimizeHouseholdRoutine(activities, profile, forecast.hourly),
    [activities, profile, forecast.hourly]
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print border-b border-[#e2dfd7] bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1b4332] text-white">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#1f2421]">BreatheShift</h1>
              <p className="text-xs text-[#4a524d]">
                Don&apos;t just monitor the air. Redesign your day around it.
              </p>
            </div>
          </div>

          <nav aria-label="Primary Navigation" className="flex flex-wrap gap-1.5">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-[#1b4332] text-white"
                      : "bg-[#f3f1ec] text-[#1f2421] hover:bg-[#e8e5dd]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {activeTab === "today" && (
          <TodayView
            forecast={forecast}
            isLoadingForecast={isLoadingForecast}
            forecastError={forecastError}
            mode={mode}
            onModeChange={handleModeChange}
            onSelectLocation={fetchLiveForLocation}
            onLoadDelhiPreset={handleLoadDelhiPreset}
            profile={profile}
            optimization={optimization}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === "plan" && (
          <div className="space-y-8">
            <DecisionLabView profile={profile} forecast={forecast} optimization={optimization} />
            <DailyPlannerView
              profile={profile}
              activities={activities}
              optimization={optimization}
              onUpdateProfile={setProfile}
              onUpdateActivities={setActivities}
            />
          </div>
        )}
        {activeTab === "home" && (
          <div className="space-y-8">
            <IndoorAirView
              profile={profile}
              forecast={forecast}
              onUpdateProfile={setProfile}
            />
            <CommunityView profile={profile} forecast={forecast} optimization={optimization} />
          </div>
        )}
        {activeTab === "ai" && (
          <div className="space-y-8">
            <AiAssistantView profile={profile} forecast={forecast} optimization={optimization} />
            <MethodologyView onResetLocalData={handleResetLocalData} />
          </div>
        )}
      </main>

      <footer className="no-print border-t border-[#e2dfd7] bg-white py-4 text-center text-xs text-[#4a524d]">
        BreatheShift — Urban Air Quality Assistant • Estimates are for daily planning only, not
        medical advice. Seek medical care for severe breathing symptoms.
      </footer>
    </div>
  );
}
