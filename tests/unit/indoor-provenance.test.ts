import { describe, it, expect } from "vitest";
import {
  computeVentilationGuidance,
  generateIndoorRecommendations,
} from "@/domain/indoor/engine";
import { getDelhiWinterSmogDemoForecast } from "@/domain/air-quality/demo-fixture";
import { getDelhiWinterSmogFamilyPreset } from "@/domain/household/presets";
import { isValidEvidenceId } from "@/domain/evidence/registry";

describe("Contextual Indoor Air Engine & Evidence Registry", () => {
  const demo = getDelhiWinterSmogDemoForecast();
  const { profile } = getDelhiWinterSmogFamilyPreset();

  it("identifies midday lower-pollution window but warns that severe-all-day air is not safe", () => {
    const vent = computeVentilationGuidance(demo);
    expect(vent.bestWindowLabel).toBe("14:00–16:00");
    expect(vent.bestWindowPm25).toBeLessThan(150);
    expect(vent.caveat.toLowerCase()).toContain("not");
  });

  it("flags severe-all-day when minimum 2-hour PM2.5 exceeds 150", () => {
    const severeForecast = {
      ...demo,
      hourly: demo.hourly.map((h) => ({ ...h, pm25: 220 })),
    };
    const vent = computeVentilationGuidance(severeForecast);
    expect(vent.isSevereAllDay).toBe(true);
    expect(vent.guidance).toContain("severe all day");
  });

  it("prioritizes zero-cost recommendations under zero_cost budget and cites valid evidence IDs", () => {
    const zeroIndoor = { ...profile.indoorContext, budget: "zero_cost" as const };
    const { recommendations } = generateIndoorRecommendations(zeroIndoor, demo);
    expect(recommendations.length).toBeGreaterThan(0);
    for (const rec of recommendations) {
      expect(rec.costCategory).toBe("zero_cost");
      expect(isValidEvidenceId(rec.evidenceId)).toBe(true);
    }
  });
});
