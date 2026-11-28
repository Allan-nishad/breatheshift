import type {
  Activity,
  ActivityCategory,
  HourlyPollutantPoint,
  IndoorContext,
  Microenvironment,
} from "@/schemas/domain";

/**
 * Scenario assumption factors for microenvironment PM2.5 infiltration/elevation.
 * Clearly labeled as configurable scenario assumptions, not hyperlocal measurements.
 */
export const DEFAULT_MICROENVIRONMENT_FACTORS: Record<Microenvironment, number> = {
  outdoor_general: 1.0,
  roadside: 1.25,
  indoor_room: 0.65,
  indoor_filtered: 0.25,
  vehicle_cabin: 0.7,
};

/**
 * Scenario assumption factors for relative ventilation/exertion by activity category.
 */
export const DEFAULT_ACTIVITY_FACTORS: Record<ActivityCategory, number> = {
  resting: 0.8,
  indoor_work: 1.0,
  indoor_household: 1.2,
  walking: 1.8,
  vehicle_travel: 1.0,
  outdoor_exercise: 2.6,
  vigorous_exercise: 3.4,
};

export interface ExposureAssumptions {
  microFactors: Record<Microenvironment, number>;
  activityFactors: Record<ActivityCategory, number>;
}

export const DEFAULT_EXPOSURE_ASSUMPTIONS: ExposureAssumptions = {
  microFactors: DEFAULT_MICROENVIRONMENT_FACTORS,
  activityFactors: DEFAULT_ACTIVITY_FACTORS,
};

export interface ActivityExposureResult {
  activityId: string;
  basicProxyUgHm3: number | null;
  activityWeightedProxyUgHm3: number | null;
  knownMinutes: number;
  unknownMinutes: number;
  totalMinutes: number;
  completenessRatio: number;
  isMeasuredIndoor: boolean;
}

export interface RoutineExposureResult {
  basicProxyUgHm3: number;
  activityWeightedProxyUgHm3: number;
  knownHours: number;
  unknownHours: number;
  totalHours: number;
  completenessRatio: number;
  perActivity: Record<string, ActivityExposureResult>;
}

function sanitizeNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

function getHourlyPm25AtHour(hourly: HourlyPollutantPoint[], hourIndex: number): number | null {
  if (hourly.length === 0) return null;
  const normalizedHour = ((hourIndex % 24) + 24) % 24;
  // Prefer exact hourIndex match if available (supports 24h or 48h forecasts)
  const exact = hourly.find((p) => p.hourIndex === hourIndex);
  if (exact) return exact.pm25;
  const wrapped = hourly.find((p) => p.hourIndex === normalizedHour);
  if (wrapped) return wrapped.pm25;
  const byPos = hourly[normalizedHour % hourly.length];
  return byPos ? byPos.pm25 : null;
}

/**
 * Integrates concentration-time exposure across hourly intervals,
 * supporting partial-hour activities, cross-midnight activities,
 * measured indoor PM2.5, and missing data (never treating missing as zero).
 */
export function calculateActivityExposure(
  activity: Activity,
  hourly: HourlyPollutantPoint[],
  indoorContext?: IndoorContext,
  assumptions: ExposureAssumptions = DEFAULT_EXPOSURE_ASSUMPTIONS
): ActivityExposureResult {
  const durationMinutes = sanitizeNonNegative(activity.durationMinutes);
  if (durationMinutes === 0) {
    return {
      activityId: activity.id,
      basicProxyUgHm3: 0,
      activityWeightedProxyUgHm3: 0,
      knownMinutes: 0,
      unknownMinutes: 0,
      totalMinutes: 0,
      completenessRatio: 1,
      isMeasuredIndoor: false,
    };
  }

  const isIndoor =
    activity.microenvironment === "indoor_room" || activity.microenvironment === "indoor_filtered";

  const measuredIndoor =
    activity.measuredIndoorPm25 ?? (isIndoor ? (indoorContext?.measuredIndoorPm25 ?? null) : null);

  const fActivity = sanitizeNonNegative(assumptions.activityFactors[activity.category] ?? 1.0);

  if (measuredIndoor !== null && Number.isFinite(measuredIndoor) && measuredIndoor >= 0 && isIndoor) {
    const dtHours = durationMinutes / 60;
    const basic = measuredIndoor * dtHours;
    // When measured indoor PM2.5 is provided directly, do not apply outdoor infiltration Fmicro
    const weighted = measuredIndoor * fActivity * dtHours;
    return {
      activityId: activity.id,
      basicProxyUgHm3: basic,
      activityWeightedProxyUgHm3: weighted,
      knownMinutes: durationMinutes,
      unknownMinutes: 0,
      totalMinutes: durationMinutes,
      completenessRatio: 1,
      isMeasuredIndoor: true,
    };
  }

  const fMicro = sanitizeNonNegative(assumptions.microFactors[activity.microenvironment] ?? 1.0);

  let cursorMinute = activity.startMinute;
  let remainingMinutes = durationMinutes;
  let basicSum = 0;
  let weightedSum = 0;
  let knownMinutes = 0;
  let unknownMinutes = 0;

  while (remainingMinutes > 0) {
    const hourIndex = Math.floor(cursorMinute / 60);
    const minuteIntoHour = cursorMinute % 60;
    const sliceMinutes = Math.min(remainingMinutes, 60 - minuteIntoHour);
    const dtHours = sliceMinutes / 60;

    const pm25 = getHourlyPm25AtHour(hourly, hourIndex);
    if (pm25 === null || !Number.isFinite(pm25) || pm25 < 0) {
      unknownMinutes += sliceMinutes;
    } else {
      basicSum += pm25 * dtHours;
      weightedSum += pm25 * fMicro * fActivity * dtHours;
      knownMinutes += sliceMinutes;
    }

    cursorMinute += sliceMinutes;
    remainingMinutes -= sliceMinutes;
  }

  const completenessRatio = durationMinutes > 0 ? knownMinutes / durationMinutes : 1;

  return {
    activityId: activity.id,
    basicProxyUgHm3: knownMinutes > 0 ? basicSum : null,
    activityWeightedProxyUgHm3: knownMinutes > 0 ? weightedSum : null,
    knownMinutes,
    unknownMinutes,
    totalMinutes: durationMinutes,
    completenessRatio,
    isMeasuredIndoor: false,
  };
}

export function calculateRoutineExposure(
  activities: Activity[],
  hourly: HourlyPollutantPoint[],
  indoorContext?: IndoorContext,
  assumptions: ExposureAssumptions = DEFAULT_EXPOSURE_ASSUMPTIONS
): RoutineExposureResult {
  let basicSum = 0;
  let weightedSum = 0;
  let knownMinutes = 0;
  let unknownMinutes = 0;
  let totalMinutes = 0;
  const perActivity: Record<string, ActivityExposureResult> = {};

  for (const act of activities) {
    const res = calculateActivityExposure(act, hourly, indoorContext, assumptions);
    perActivity[act.id] = res;
    if (res.basicProxyUgHm3 !== null) basicSum += res.basicProxyUgHm3;
    if (res.activityWeightedProxyUgHm3 !== null) weightedSum += res.activityWeightedProxyUgHm3;
    knownMinutes += res.knownMinutes;
    unknownMinutes += res.unknownMinutes;
    totalMinutes += res.totalMinutes;
  }

  const totalHours = totalMinutes / 60;
  const knownHours = knownMinutes / 60;
  const unknownHours = unknownMinutes / 60;
  const completenessRatio = totalMinutes > 0 ? knownMinutes / totalMinutes : 1;

  return {
    basicProxyUgHm3: sanitizeNonNegative(basicSum),
    activityWeightedProxyUgHm3: sanitizeNonNegative(weightedSum),
    knownHours,
    unknownHours,
    totalHours,
    completenessRatio,
    perActivity,
  };
}

export interface SensitivityBand {
  lowWeightedUgHm3: number;
  centralWeightedUgHm3: number;
  highWeightedUgHm3: number;
}

export function calculateExposureSensitivity(
  activities: Activity[],
  hourly: HourlyPollutantPoint[],
  indoorContext?: IndoorContext
): SensitivityBand {
  const lowAssumptions: ExposureAssumptions = {
    microFactors: {
      outdoor_general: 0.9,
      roadside: 1.1,
      indoor_room: 0.45,
      indoor_filtered: 0.15,
      vehicle_cabin: 0.5,
    },
    activityFactors: {
      resting: 0.75,
      indoor_work: 0.9,
      indoor_household: 1.05,
      walking: 1.5,
      vehicle_travel: 0.9,
      outdoor_exercise: 2.1,
      vigorous_exercise: 2.8,
    },
  };

  const highAssumptions: ExposureAssumptions = {
    microFactors: {
      outdoor_general: 1.1,
      roadside: 1.45,
      indoor_room: 0.85,
      indoor_filtered: 0.4,
      vehicle_cabin: 0.9,
    },
    activityFactors: {
      resting: 0.9,
      indoor_work: 1.1,
      indoor_household: 1.35,
      walking: 2.1,
      vehicle_travel: 1.1,
      outdoor_exercise: 3.0,
      vigorous_exercise: 4.0,
    },
  };

  const low = calculateRoutineExposure(activities, hourly, indoorContext, lowAssumptions);
  const central = calculateRoutineExposure(activities, hourly, indoorContext, DEFAULT_EXPOSURE_ASSUMPTIONS);
  const high = calculateRoutineExposure(activities, hourly, indoorContext, highAssumptions);

  return {
    lowWeightedUgHm3: low.activityWeightedProxyUgHm3,
    centralWeightedUgHm3: central.activityWeightedProxyUgHm3,
    highWeightedUgHm3: high.activityWeightedProxyUgHm3,
  };
}
