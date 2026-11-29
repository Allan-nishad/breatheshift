import { describe, it, expect } from "vitest";
import { optimizeHouseholdRoutine } from "@/domain/optimization/optimizer";
import { validateSchedule } from "@/domain/routines/validator";
import { getDelhiWinterSmogDemoForecast } from "@/domain/air-quality/demo-fixture";
import { getDelhiWinterSmogFamilyPreset } from "@/domain/household/presets";

describe("Household Routine Optimizer & Invariants", () => {
  const demo = getDelhiWinterSmogDemoForecast();

  it("preserves fixed commitments, durations, and all hard constraints on Delhi preset", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const result = optimizeHouseholdRoutine(activities, profile, demo.hourly);

    expect(result.isValid).toBe(true);
    expect(result.validationErrors).toHaveLength(0);
    expect(result.optimizedActivities).toHaveLength(activities.length);
    expect(result.improvementAvailable).toBe(true);
    expect(result.objectiveScoreOptimized).toBeLessThanOrEqual(result.objectiveScoreOriginal);

    for (let i = 0; i < activities.length; i++) {
      const orig = activities[i]!;
      const opt = result.optimizedActivities[i]!;
      expect(opt.id).toBe(orig.id);
      expect(opt.durationMinutes).toBe(orig.durationMinutes);
      if (orig.isFixed) {
        expect(opt.startMinute).toBe(orig.startMinute);
      }
      expect(opt.startMinute).toBeGreaterThanOrEqual(orig.earliestStartMinute);
      expect(opt.startMinute + opt.durationMinutes).toBeLessThanOrEqual(orig.latestEndMinute);
    }

    const postVal = validateSchedule(result.optimizedActivities, profile);
    expect(postVal.isValid).toBe(true);
  });

  it("is strictly deterministic across repeated runs", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const r1 = optimizeHouseholdRoutine(activities, profile, demo.hourly);
    const r2 = optimizeHouseholdRoutine(activities, profile, demo.hourly);

    expect(r1.objectiveScoreOptimized).toBe(r2.objectiveScoreOptimized);
    expect(r1.changes).toEqual(r2.changes);
    expect(r1.optimizedActivities).toEqual(r2.optimizedActivities);
  });

  it("respects zero-cost budget constraint", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const zeroBudgetProfile = {
      ...profile,
      budget: "zero_cost" as const,
      maxAdditionalBudgetInr: 0,
    };
    const result = optimizeHouseholdRoutine(activities, zeroBudgetProfile, demo.hourly);
    expect(result.isValid).toBe(true);
    expect(result.optimizedCostInr).toBe(0);
  });

  it("rejects invalid original schedules (overlapping fixed commitments & shared resource double-booking)", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    // Force office commute to overlap with school dropoff (both use family-car)
    const conflicting = activities.map((a) =>
      a.id === "act-office-commute" ? { ...a, startMinute: 8 * 60 + 15 } : a
    );
    const result = optimizeHouseholdRoutine(conflicting, profile, demo.hourly);
    expect(result.isValid).toBe(false);
    expect(result.validationErrors.some((e) => e.code === "SHARED_RESOURCE_CONFLICT")).toBe(true);
    expect(result.improvementAvailable).toBe(false);
  });

  it("preserves valid original schedule when no feasible improvement exists", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const allFixedZeroBudget = {
      ...profile,
      budget: "zero_cost" as const,
      maxAdditionalBudgetInr: 0,
    };
    const fixedActivities = activities.map((a) => ({
      ...a,
      isFixed: true,
      alternatives: [],
    }));
    const result = optimizeHouseholdRoutine(fixedActivities, allFixedZeroBudget, demo.hourly);
    expect(result.isValid).toBe(true);
    expect(result.improvementAvailable).toBe(false);
    expect(result.changes).toHaveLength(0);
    expect(result.noImprovementReason).toBeTruthy();
  });

  it("completes optimization well within bounded latency", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const result = optimizeHouseholdRoutine(activities, profile, demo.hourly);
    expect(result.searchStats.durationMs).toBeLessThan(200);
    expect(result.searchStats.iterations).toBeLessThanOrEqual(250);
  });

  it("does not mutate input household profile or activities", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const profileSnapshot = JSON.stringify(profile);
    const activitiesSnapshot = JSON.stringify(activities);

    optimizeHouseholdRoutine(activities, profile, demo.hourly);

    expect(JSON.stringify(profile)).toBe(profileSnapshot);
    expect(JSON.stringify(activities)).toBe(activitiesSnapshot);
  });

  it("detects dependency, window, member overlap, and prohibited alternative violations", () => {
    const { profile, activities } = getDelhiWinterSmogFamilyPreset();
    const invalid = activities.map((a) => {
      if (a.id === "act-morning-walk") {
        return {
          ...a,
          startMinute: 5 * 60, // outside earliestStartMinute (06:00)
          dependsOnActivityId: "act-school-dropoff",
          prohibitedAlternativeIds: ["alt-walk-outdoor"],
        };
      }
      return a;
    });

    const val = validateSchedule(invalid, profile);
    expect(val.isValid).toBe(false);
    const codes = val.errors.map((e) => e.code);
    expect(codes).toContain("WINDOW_VIOLATION");
    expect(codes).toContain("DEPENDENCY_VIOLATION");
    expect(codes).toContain("PROHIBITED_ALTERNATIVE");
  });
});
