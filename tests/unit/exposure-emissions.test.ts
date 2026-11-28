import { describe, it, expect } from "vitest";
import {
  calculateActivityExposure,
  calculateExposureSensitivity,
  calculateRoutineExposure,
} from "@/domain/impact/exposure";
import {
  calculateActivityEmissionsKg,
  calculateRoutineEmissions,
  detectExposureEmissionConflicts,
} from "@/domain/impact/emissions";
import { calculateCommunityImpact } from "@/domain/community/calculator";
import { getDelhiWinterSmogDemoForecast } from "@/domain/air-quality/demo-fixture";
import { getDelhiWinterSmogFamilyPreset } from "@/domain/household/presets";
import type { Activity, HourlyPollutantPoint } from "@/schemas/domain";

describe("Exposure, Emissions, and Community Calculations", () => {
  const demo = getDelhiWinterSmogDemoForecast();
  const preset = getDelhiWinterSmogFamilyPreset();

  it("integrates partial-hour activities across hourly boundaries", () => {
    const act: Activity = {
      ...preset.activities[0]!,
      startMinute: 6 * 60 + 30, // 06:30 -> 30m in hour 6 (322), 15m in hour 7 (340)
      durationMinutes: 45,
      microenvironment: "outdoor_general",
      category: "walking",
    };
    const res = calculateActivityExposure(act, demo.hourly);
    // Expected basic: 322 * 0.5 + 340 * 0.25 = 161 + 85 = 246
    expect(res.basicProxyUgHm3).toBeCloseTo(246, 4);
    // Expected weighted: 246 * 1.0 * 1.8 = 442.8
    expect(res.activityWeightedProxyUgHm3).toBeCloseTo(442.8, 4);
    expect(res.completenessRatio).toBe(1);
  });

  it("handles cross-midnight activities cleanly", () => {
    const act: Activity = {
      ...preset.activities[0]!,
      startMinute: 23 * 60 + 30, // 23:30 for 60 min -> 30m in h23 (275), 30m in h0 (245)
      durationMinutes: 60,
      latestEndMinute: 25 * 60,
      microenvironment: "outdoor_general",
      category: "resting",
    };
    const res = calculateActivityExposure(act, demo.hourly);
    // Expected basic: 275 * 0.5 + 245 * 0.5 = 260
    expect(res.basicProxyUgHm3).toBeCloseTo(260, 4);
    expect(res.activityWeightedProxyUgHm3).toBeCloseTo(260 * 1.0 * 0.8, 4);
  });

  it("never treats missing pollutant hours as zero", () => {
    const partialHourly: HourlyPollutantPoint[] = demo.hourly.map((pt, i) =>
      i === 7 ? { ...pt, pm25: null } : pt
    );
    const act: Activity = {
      ...preset.activities[0]!,
      startMinute: 7 * 60,
      durationMinutes: 60,
    };
    const res = calculateActivityExposure(act, partialHourly);
    expect(res.basicProxyUgHm3).toBeNull();
    expect(res.unknownMinutes).toBe(60);
    expect(res.completenessRatio).toBe(0);
  });

  it("uses measured indoor PM2.5 directly without outdoor infiltration factor", () => {
    const act: Activity = {
      ...preset.activities[0]!,
      microenvironment: "indoor_room",
      indoorOutdoor: "indoor",
      category: "indoor_work",
      durationMinutes: 120,
      measuredIndoorPm25: 40,
    };
    const res = calculateActivityExposure(act, demo.hourly);
    expect(res.isMeasuredIndoor).toBe(true);
    expect(res.basicProxyUgHm3).toBeCloseTo(80, 4);
    expect(res.activityWeightedProxyUgHm3).toBeCloseTo(80, 4); // Factivity=1.0, Fmicro not applied
  });

  it("computes finite nonnegative sensitivity bands", () => {
    const band = calculateExposureSensitivity(
      preset.activities,
      demo.hourly,
      preset.profile.indoorContext
    );
    expect(band.lowWeightedUgHm3).toBeLessThanOrEqual(band.centralWeightedUgHm3);
    expect(band.centralWeightedUgHm3).toBeLessThanOrEqual(band.highWeightedUgHm3);
    expect(Number.isFinite(band.highWeightedUgHm3)).toBe(true);
  });

  it("calculates transport emissions accurately with zero-distance safety", () => {
    const zeroDist: Activity = { ...preset.activities[1]!, distanceKm: 0 };
    expect(calculateActivityEmissionsKg(zeroDist)).toBe(0);

    const petrolCar: Activity = { ...preset.activities[2]!, travelMode: "car_petrol", distanceKm: 10 };
    expect(calculateActivityEmissionsKg(petrolCar)).toBeCloseTo(1.71, 4);

    const routineEm = calculateRoutineEmissions(preset.activities);
    expect(routineEm.totalOperationalCo2eKg).toBeGreaterThan(0);
  });

  it("detects exposure-emission conflicts (e.g., roadside walk+bus vs closed car)", () => {
    const conflicts = detectExposureEmissionConflicts(
      preset.activities,
      demo.hourly,
      preset.profile.indoorContext
    );
    const hasLowEmHighExp = conflicts.some((c) => c.type === "low_emission_high_exposure");
    expect(hasLowEmHighExp).toBe(true);
  });

  it("computes community impact projections and distinguishes non-transport actions", () => {
    const res = calculateCommunityImpact({
      communityType: "apartment_community",
      actionType: "carpooling",
      totalHouseholds: 100,
      adoptionPercent: 30,
      avoidedTripsPerWeekPerHousehold: 2,
      avgTripDistanceKm: 5,
      replacedTravelMode: "car_petrol",
    });
    expect(res.participatingHouseholds).toBe(30);
    expect(res.weeklyAvoidedTrips).toBe(60);
    expect(res.weeklyAvoidedKm).toBe(300);
    expect(res.weeklyAvoidedCo2eKg).toBeCloseTo(51.3, 4);
    expect(res.fourWeekAvoidedCo2eKg).toBeCloseTo(205.2, 4);

    const nonTransport = calculateCommunityImpact({
      communityType: "neighborhood_group",
      actionType: "avoid_open_waste_burning",
      totalHouseholds: 50,
      adoptionPercent: 50,
      avoidedTripsPerWeekPerHousehold: 4,
      avgTripDistanceKm: 5,
      replacedTravelMode: "car_petrol",
    });
    expect(nonTransport.isQuantifiableTransportAction).toBe(false);
    expect(nonTransport.weeklyAvoidedCo2eKg).toBe(0);
  });

  it("handles empty routine without NaN or division by zero", () => {
    const res = calculateRoutineExposure([], demo.hourly);
    expect(res.basicProxyUgHm3).toBe(0);
    expect(res.activityWeightedProxyUgHm3).toBe(0);
    expect(res.completenessRatio).toBe(1);
  });
});
