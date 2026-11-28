"use client";

import { useState } from "react";
import { Lock, Unlock, Plus, Trash2 } from "lucide-react";
import type {
  Activity,
  BudgetCategory,
  HouseholdProfile,
  OptimizationPriority,
} from "@/schemas/domain";
import type { OptimizationResult } from "@/domain/optimization/optimizer";
import { formatMinutesAsTime } from "@/domain/routines/validator";

interface DailyPlannerViewProps {
  profile: HouseholdProfile;
  activities: Activity[];
  optimization: OptimizationResult;
  onUpdateProfile: (profile: HouseholdProfile) => void;
  onUpdateActivities: (activities: Activity[]) => void;
}

export function DailyPlannerView({
  profile,
  activities,
  optimization,
  onUpdateProfile,
  onUpdateActivities,
}: DailyPlannerViewProps) {
  const [newTitle, setNewTitle] = useState("");
  const [newMemberId, setNewMemberId] = useState(profile.members[0]?.id ?? "");
  const [newStartHour, setNewStartHour] = useState(14);
  const [newDuration, setNewDuration] = useState(45);

  const memberMap = new Map(profile.members.map((m) => [m.id, m.name]));

  const handleToggleFixed = (actId: string) => {
    onUpdateActivities(
      activities.map((a) => (a.id === actId ? { ...a, isFixed: !a.isFixed } : a))
    );
  };

  const handleTimeChange = (actId: string, timeStr: string) => {
    const [hh, mm] = timeStr.split(":").map(Number);
    if (hh === undefined || mm === undefined || Number.isNaN(hh) || Number.isNaN(mm)) return;
    const startMinute = hh * 60 + mm;
    onUpdateActivities(
      activities.map((a) =>
        a.id === actId
          ? {
              ...a,
              startMinute,
              earliestStartMinute: Math.min(a.earliestStartMinute, startMinute),
              latestEndMinute: Math.max(a.latestEndMinute, startMinute + a.durationMinutes),
            }
          : a
      )
    );
  };

  const handleDurationChange = (actId: string, durationMinutes: number) => {
    const safeDur = Math.max(5, Math.min(480, Math.round(durationMinutes)));
    onUpdateActivities(
      activities.map((a) =>
        a.id === actId
          ? {
              ...a,
              durationMinutes: safeDur,
              latestEndMinute: Math.max(a.latestEndMinute, a.startMinute + safeDur),
            }
          : a
      )
    );
  };

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || activities.length >= 15) return;
    const memberId = newMemberId || profile.members[0]?.id || "m-aarav";
    const startMinute = newStartHour * 60;
    const newAct: Activity = {
      id: `act-${Date.now()}`,
      memberId,
      title,
      category: "walking",
      startMinute,
      durationMinutes: newDuration,
      isFixed: false,
      earliestStartMinute: 6 * 60,
      latestEndMinute: 21 * 60,
      microenvironment: "outdoor_general",
      indoorOutdoor: "outdoor",
      intensity: "moderate",
      travelMode: "walk",
      distanceKm: 1,
      additionalCostInr: 0,
      alternatives: [
        {
          id: "alt-custom-outdoor",
          label: "Outdoor",
          category: "walking",
          microenvironment: "outdoor_general",
          travelMode: "walk",
          additionalCostInr: 0,
          indoorOutdoor: "outdoor",
          intensity: "moderate",
          description: "Standard outdoor activity.",
        },
        {
          id: "alt-custom-indoor",
          label: "Indoor Alternative",
          category: "indoor_household",
          microenvironment: "indoor_room",
          travelMode: "none",
          additionalCostInr: 0,
          indoorOutdoor: "indoor",
          intensity: "low",
          description: "Move activity indoors during peak smog.",
        },
      ],
      selectedAlternativeId: "alt-custom-outdoor",
    };
    onUpdateActivities([...activities, newAct]);
    setNewTitle("");
  };

  const handleRemoveActivity = (actId: string) => {
    if (activities.length <= 1) return;
    onUpdateActivities(activities.filter((a) => a.id !== actId));
  };

  return (
    <div className="space-y-6">
      {/* Household Constraints & Optimization Settings */}
      <section
        aria-label="Optimization Preferences and Budget"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <h2 className="text-base font-semibold text-[#1f2421]">
          Household Constraints &amp; Optimization Settings
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="opt-priority"
              className="mb-1 block text-xs font-medium text-[#4a524d]"
            >
              Optimization Priority
            </label>
            <select
              id="opt-priority"
              value={profile.priority}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  priority: e.target.value as OptimizationPriority,
                })
              }
              className="w-full rounded-md border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm text-[#1f2421]"
            >
              <option value="balanced">Balanced (Exposure + Emissions + Disruption)</option>
              <option value="exposure">Exposure Reduction First</option>
              <option value="emissions">Emissions Reduction First</option>
              <option value="min_disruption">Minimum Schedule Disruption</option>
              <option value="min_cost">Minimum Additional Spending</option>
            </select>
          </div>

          <div>
            <label htmlFor="opt-budget" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Budget Category
            </label>
            <select
              id="opt-budget"
              value={profile.budget}
              onChange={(e) => {
                const budget = e.target.value as BudgetCategory;
                onUpdateProfile({
                  ...profile,
                  budget,
                  maxAdditionalBudgetInr:
                    budget === "zero_cost" ? 0 : budget === "low_cost" ? 150 : 1000,
                  indoorContext: { ...profile.indoorContext, budget },
                });
              }}
              className="w-full rounded-md border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm text-[#1f2421]"
            >
              <option value="zero_cost">Zero-Cost Only (₹0)</option>
              <option value="low_cost">Low-Cost (up to ₹150/day)</option>
              <option value="flexible">Flexible Budget (up to ₹1000/day)</option>
            </select>
          </div>

          <div>
            <label htmlFor="opt-max-inr" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Max Additional Daily Budget (₹)
            </label>
            <input
              id="opt-max-inr"
              type="number"
              min={0}
              max={10000}
              value={profile.maxAdditionalBudgetInr}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  maxAdditionalBudgetInr: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full rounded-md border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm text-[#1f2421]"
            />
          </div>
        </div>
      </section>

      {/* Validation Status */}
      {!optimization.isValid && (
        <div
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          role="alert"
        >
          <p className="font-semibold">Hard Constraint Violation Detected</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {optimization.validationErrors.map((err, idx) => (
              <li key={idx}>{err.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Editable Routine Table */}
      <section
        aria-label="Household Routine Editor"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <h3 className="text-sm font-semibold text-[#1f2421]">
          Household Activities ({activities.length}/15)
        </h3>
        <p className="mb-3 text-xs text-[#4a524d]">
          Edit start times, durations, or lock mandatory commitments. All changes are keyboard
          accessible without drag-and-drop.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e2dfd7] bg-[#f3f1ec] text-[#1f2421]">
              <tr>
                <th className="px-3 py-2 font-semibold">Activity</th>
                <th className="px-3 py-2 font-semibold">Member</th>
                <th className="px-3 py-2 font-semibold">Original Start</th>
                <th className="px-3 py-2 font-semibold">Duration (min)</th>
                <th className="px-3 py-2 font-semibold">Commitment</th>
                <th className="px-3 py-2 font-semibold">Optimized Slot</th>
                <th className="px-3 py-2 font-semibold">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2dfd7]">
              {activities.map((act) => {
                const optAct = optimization.optimizedActivities.find((o) => o.id === act.id);
                const optAlt = optAct?.alternatives.find(
                  (al) => al.id === optAct.selectedAlternativeId
                );
                return (
                  <tr key={act.id}>
                    <td className="px-3 py-2 font-medium text-[#1f2421]">
                      <div>{act.title}</div>
                      <div className="text-[11px] text-[#4a524d]">
                        {act.indoorOutdoor} • {act.travelMode.replace("_", " ")}
                        {act.sharedResource ? ` • Uses ${act.sharedResource}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[#4a524d]">
                      {memberMap.get(act.memberId) ?? act.memberId}
                    </td>
                    <td className="px-3 py-2">
                      <label htmlFor={`start-${act.id}`} className="sr-only">
                        Start time for {act.title}
                      </label>
                      <input
                        id={`start-${act.id}`}
                        type="time"
                        value={formatMinutesAsTime(act.startMinute)}
                        onChange={(e) => handleTimeChange(act.id, e.target.value)}
                        className="rounded border border-[#e2dfd7] bg-[#faf9f6] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <label htmlFor={`dur-${act.id}`} className="sr-only">
                        Duration in minutes for {act.title}
                      </label>
                      <input
                        id={`dur-${act.id}`}
                        type="number"
                        min={5}
                        max={480}
                        step={5}
                        value={act.durationMinutes}
                        onChange={(e) => handleDurationChange(act.id, Number(e.target.value))}
                        className="w-20 rounded border border-[#e2dfd7] bg-[#faf9f6] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleFixed(act.id)}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
                          act.isFixed
                            ? "border-[#1b4332] bg-emerald-50 text-[#1b4332]"
                            : "border-[#e2dfd7] bg-[#f3f1ec] text-[#4a524d]"
                        }`}
                      >
                        {act.isFixed ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" /> Fixed
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3 w-3" aria-hidden="true" /> Flexible
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-medium text-[#1b4332]">
                      {optAct
                        ? `${formatMinutesAsTime(optAct.startMinute)} (${optAlt?.label ?? optAct.indoorOutdoor})`
                        : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleRemoveActivity(act.id)}
                        disabled={activities.length <= 1}
                        aria-label={`Remove ${act.title}`}
                        className="rounded p-1 text-[#4a524d] hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Activity Form */}
        <form
          onSubmit={handleAddActivity}
          className="mt-4 flex flex-wrap items-end gap-3 border-t border-[#e2dfd7] pt-4"
        >
          <div className="min-w-[180px] flex-1">
            <label htmlFor="new-act-title" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Add Flexible Activity
            </label>
            <input
              id="new-act-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Afternoon Cycling or Pharmacy Visit"
              className="w-full rounded border border-[#e2dfd7] bg-[#faf9f6] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-act-member" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Member
            </label>
            <select
              id="new-act-member"
              value={newMemberId}
              onChange={(e) => setNewMemberId(e.target.value)}
              className="rounded border border-[#e2dfd7] bg-[#faf9f6] px-2.5 py-1.5 text-sm"
            >
              {profile.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-act-hour" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Start Hour
            </label>
            <input
              id="new-act-hour"
              type="number"
              min={0}
              max={23}
              value={newStartHour}
              onChange={(e) => setNewStartHour(Number(e.target.value))}
              className="w-20 rounded border border-[#e2dfd7] bg-[#faf9f6] px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-act-dur" className="mb-1 block text-xs font-medium text-[#4a524d]">
              Minutes
            </label>
            <input
              id="new-act-dur"
              type="number"
              min={5}
              max={240}
              step={5}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
              className="w-20 rounded border border-[#e2dfd7] bg-[#faf9f6] px-2.5 py-1.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded bg-[#1b4332] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[#143326]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Activity
          </button>
        </form>
      </section>
    </div>
  );
}
