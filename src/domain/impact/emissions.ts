import type {
  Activity,
  HourlyPollutantPoint,
  IndoorContext,
  TravelMode,
} from "@/schemas/domain";
import { calculateActivityExposure } from "./exposure";

/**
 * Direct operational CO2e emission factors in kg CO2e per passenger-km.
 * Scope: Direct operational (tailpipe / traction electricity) only; excludes vehicle manufacturing lifecycle.
 * Reference: DEFRA / DESNZ Passenger Transport Conversion Factors & India Urban Transport Benchmarks.
 */
export const OPERATIONAL_EMISSION_FACTORS_KG_PER_KM: Record<TravelMode, number> = {
  none: 0,
  walk: 0,
  cycle: 0,
  metro: 0.035,
  two_wheeler: 0.062,
  shared_carpool: 0.085,
  bus: 0.089,
  car_ev: 0.095,
  car_petrol: 0.171,
};

export const TRAVEL_MODE_LABELS: Record<TravelMode, string> = {
  none: "No Travel (At Home/Indoors)",
  walk: "Walking",
  cycle: "Cycling",
  metro: "Metro Rail",
  two_wheeler: "Two-Wheeler",
  shared_carpool: "Shared Carpool",
  bus: "Public Bus",
  car_ev: "Electric Car",
  car_petrol: "Petrol Car",
};

export interface RoutineEmissionsResult {
  totalOperationalCo2eKg: number;
  perActivityCo2eKg: Record<string, number>;
}

export function calculateActivityEmissionsKg(activity: Activity): number {
  const distance = Number.isFinite(activity.distanceKm) && activity.distanceKm > 0 ? activity.distanceKm : 0;
  const factor = OPERATIONAL_EMISSION_FACTORS_KG_PER_KM[activity.travelMode] ?? 0;
  return distance * factor;
}

export function calculateRoutineEmissions(activities: Activity[]): RoutineEmissionsResult {
  let total = 0;
  const perActivityCo2eKg: Record<string, number> = {};

  for (const act of activities) {
    const kg = calculateActivityEmissionsKg(act);
    perActivityCo2eKg[act.id] = kg;
    total += kg;
  }

  return {
    totalOperationalCo2eKg: total,
    perActivityCo2eKg,
  };
}

export type ConflictType =
  | "low_emission_high_exposure"
  | "low_exposure_high_emission"
  | "low_cost_high_disruption"
  | "uncertain_indoor_benefit";

export interface ConflictAlert {
  id: string;
  activityId: string;
  activityTitle: string;
  type: ConflictType;
  title: string;
  description: string;
  alternativeLabel: string;
}

/**
 * Exposure-Emission Conflict Detector:
 * Identifies trade-offs where lowering emissions increases personal exposure
 * (e.g., walking/bus along a polluted corridor) or lowering exposure increases emissions.
 */
export function detectExposureEmissionConflicts(
  activities: Activity[],
  hourly: HourlyPollutantPoint[],
  indoorContext?: IndoorContext
): ConflictAlert[] {
  const alerts: ConflictAlert[] = [];

  for (const act of activities) {
    if (act.alternatives.length < 2) continue;

    const currentExposure = calculateActivityExposure(act, hourly, indoorContext);
    const currentEmissions = calculateActivityEmissionsKg(act);

    if (currentExposure.activityWeightedProxyUgHm3 === null) {
      if (act.indoorOutdoor === "indoor" && indoorContext?.measuredIndoorPm25 === null) {
        alerts.push({
          id: `conflict-uncertain-${act.id}`,
          activityId: act.id,
          activityTitle: act.title,
          type: "uncertain_indoor_benefit",
          title: `Indoor exposure estimate is assumption-dependent for ${act.title}`,
          description:
            "Without a measured indoor PM2.5 reading, indoor exposure relies on infiltration assumptions.",
          alternativeLabel: act.alternatives.find((a) => a.id === act.selectedAlternativeId)?.label ?? act.title,
        });
      }
      continue;
    }

    for (const alt of act.alternatives) {
      if (alt.id === act.selectedAlternativeId) continue;
      if (act.prohibitedAlternativeIds?.includes(alt.id)) continue;

      const simulated: Activity = {
        ...act,
        category: alt.category,
        microenvironment: alt.microenvironment,
        travelMode: alt.travelMode,
        indoorOutdoor: alt.indoorOutdoor,
        intensity: alt.intensity,
        additionalCostInr: alt.additionalCostInr,
        selectedAlternativeId: alt.id,
      };

      const altExposure = calculateActivityExposure(simulated, hourly, indoorContext);
      const altEmissions = calculateActivityEmissionsKg(simulated);

      if (altExposure.activityWeightedProxyUgHm3 === null) continue;

      const expDelta = altExposure.activityWeightedProxyUgHm3 - currentExposure.activityWeightedProxyUgHm3;
      const emDelta = altEmissions - currentEmissions;

      if (emDelta < -0.05 && expDelta > 5) {
        alerts.push({
          id: `conflict-le-he-${act.id}-${alt.id}`,
          activityId: act.id,
          activityTitle: act.title,
          type: "low_emission_high_exposure",
          title: `Trade-off: ${alt.label} cuts emissions but raises PM2.5 exposure`,
          description: `Switching "${act.title}" to "${alt.label}" reduces operational CO2e by ${Math.abs(emDelta).toFixed(2)} kg, but increases activity-weighted exposure by +${expDelta.toFixed(1)} µg·h/m³ due to higher outdoor/roadside breathing rate.`,
          alternativeLabel: alt.label,
        });
      } else if (expDelta < -5 && emDelta > 0.05) {
        alerts.push({
          id: `conflict-lx-he-${act.id}-${alt.id}`,
          activityId: act.id,
          activityTitle: act.title,
          type: "low_exposure_high_emission",
          title: `Trade-off: ${alt.label} lowers exposure but increases emissions`,
          description: `Switching "${act.title}" to "${alt.label}" lowers exposure by ${Math.abs(expDelta).toFixed(1)} µg·h/m³, but increases operational CO2e by +${emDelta.toFixed(2)} kg.`,
          alternativeLabel: alt.label,
        });
      }
    }
  }

  return alerts;
}
