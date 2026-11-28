import type {
  Activity,
  ActivityAlternative,
  HourlyPollutantPoint,
  HouseholdProfile,
  OptimizationPriority,
} from "@/schemas/domain";
import { calculateRoutineExposure, type RoutineExposureResult } from "@/domain/impact/exposure";
import {
  calculateRoutineEmissions,
  detectExposureEmissionConflicts,
  type ConflictAlert,
  type RoutineEmissionsResult,
} from "@/domain/impact/emissions";
import { formatMinutesAsTime, validateSchedule, type ValidationError } from "@/domain/routines/validator";

export interface OptimizerConfig {
  slotStepMinutes: number;
  beamWidth: number;
  maxIterations: number;
}

export const DEFAULT_OPTIMIZER_CONFIG: OptimizerConfig = {
  slotStepMinutes: 30,
  beamWidth: 8,
  maxIterations: 250,
};

export interface RoutineChange {
  activityId: string;
  activityTitle: string;
  memberName: string;
  originalStartMinute: number;
  optimizedStartMinute: number;
  originalAlternativeLabel: string;
  optimizedAlternativeLabel: string;
  exposureDeltaUgHm3: number | null;
  emissionsDeltaKg: number;
  costDeltaInr: number;
  disruptionMinutes: number;
  reason: string;
}

export interface OptimizationResult {
  isValid: boolean;
  validationErrors: ValidationError[];
  originalActivities: Activity[];
  optimizedActivities: Activity[];
  originalExposure: RoutineExposureResult;
  optimizedExposure: RoutineExposureResult;
  originalEmissions: RoutineEmissionsResult;
  optimizedEmissions: RoutineEmissionsResult;
  originalCostInr: number;
  optimizedCostInr: number;
  disruptionMinutes: number;
  preservedFixedCount: number;
  modifiedCount: number;
  objectiveScoreOriginal: number;
  objectiveScoreOptimized: number;
  improvementAvailable: boolean;
  noImprovementReason?: string;
  changes: RoutineChange[];
  conflicts: ConflictAlert[];
  searchStats: {
    iterations: number;
    candidatesEvaluated: number;
    durationMs: number;
    beamWidth: number;
  };
}

const PRIORITY_WEIGHTS: Record<
  OptimizationPriority,
  { wE: number; wC: number; wD: number; wB: number }
> = {
  balanced: { wE: 0.45, wC: 0.25, wD: 0.15, wB: 0.15 },
  exposure: { wE: 0.7, wC: 0.1, wD: 0.1, wB: 0.1 },
  emissions: { wE: 0.2, wC: 0.6, wD: 0.1, wB: 0.1 },
  min_disruption: { wE: 0.35, wC: 0.15, wD: 0.4, wB: 0.1 },
  min_cost: { wE: 0.35, wC: 0.2, wD: 0.1, wB: 0.35 },
};

function computeObjectiveScore(
  weightedExposure: number,
  emissionsKg: number,
  disruptionMinutes: number,
  additionalCostInr: number,
  refExposure: number,
  refEmissions: number,
  refCost: number,
  priority: OptimizationPriority
): number {
  const weights = PRIORITY_WEIGHTS[priority];
  const safeRefExp = Math.max(refExposure, 10);
  const safeRefEm = Math.max(refEmissions, 0.5);
  const safeRefDisruption = 180; // 3 hours reference scale
  const safeRefCost = Math.max(refCost, 100);

  return (
    weights.wE * (weightedExposure / safeRefExp) +
    weights.wC * (emissionsKg / safeRefEm) +
    weights.wD * (disruptionMinutes / safeRefDisruption) +
    weights.wB * (additionalCostInr / safeRefCost)
  );
}

function applyAlternative(activity: Activity, alt: ActivityAlternative): Activity {
  return {
    ...activity,
    category: alt.category,
    microenvironment: alt.microenvironment,
    travelMode: alt.travelMode,
    indoorOutdoor: alt.indoorOutdoor,
    intensity: alt.intensity,
    additionalCostInr: alt.additionalCostInr,
    selectedAlternativeId: alt.id,
  };
}

function generateCandidatesForActivity(
  activity: Activity,
  profile: HouseholdProfile,
  slotStepMinutes: number
): Activity[] {
  const candidates: Activity[] = [];
  const seenKeys = new Set<string>();

  const candidateAlts: ActivityAlternative[] =
    activity.alternatives.length > 0
      ? activity.alternatives.filter((a) => !activity.prohibitedAlternativeIds?.includes(a.id))
      : [];

  // Filter alternatives by budget category
  const affordableAlts = candidateAlts.filter((alt) => {
    if (profile.budget === "zero_cost") return alt.additionalCostInr === 0;
    return alt.additionalCostInr <= profile.maxAdditionalBudgetInr;
  });

  const altsToTry = affordableAlts.length > 0 ? affordableAlts : [null];

  const startPositions: number[] = [activity.startMinute];
  if (!activity.isFixed) {
    const maxStart = activity.latestEndMinute - activity.durationMinutes;
    for (let s = activity.earliestStartMinute; s <= maxStart; s += slotStepMinutes) {
      if (s !== activity.startMinute) {
        startPositions.push(s);
      }
    }
  }

  for (const startMinute of startPositions) {
    for (const alt of altsToTry) {
      const base = alt ? applyAlternative(activity, alt) : { ...activity };
      const cand: Activity = { ...base, startMinute };
      const key = `${cand.startMinute}|${cand.selectedAlternativeId ?? "default"}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        candidates.push(cand);
      }
    }
  }

  return candidates;
}

function buildChangeReason(
  orig: Activity,
  opt: Activity,
  expDelta: number | null,
  emDelta: number
): string {
  const parts: string[] = [];
  if (orig.startMinute !== opt.startMinute) {
    parts.push(
      `Rescheduled from ${formatMinutesAsTime(orig.startMinute)} to ${formatMinutesAsTime(opt.startMinute)} to target lower ambient PM2.5`
    );
  }
  if (orig.selectedAlternativeId !== opt.selectedAlternativeId) {
    const optLabel =
      opt.alternatives.find((a) => a.id === opt.selectedAlternativeId)?.label ?? opt.indoorOutdoor;
    parts.push(`Switched mode/setting to "${optLabel}"`);
  }
  if (expDelta !== null && expDelta < -1) {
    parts.push(`reduces weighted exposure by ${Math.abs(expDelta).toFixed(1)} µg·h/m³`);
  }
  if (emDelta < -0.01) {
    parts.push(`cuts operational emissions by ${Math.abs(emDelta).toFixed(2)} kg CO2e`);
  }
  if (parts.length === 0) {
    return "Adjusted within household constraints for improved overall score.";
  }
  return parts.join("; ") + ".";
}

/**
 * Deterministic bounded beam-search household routine optimizer.
 * Guarantees hard constraints, preserves fixed commitments, and never fabricates improvements.
 */
export function optimizeHouseholdRoutine(
  originalActivities: Activity[],
  profile: HouseholdProfile,
  hourly: HourlyPollutantPoint[],
  config: OptimizerConfig = DEFAULT_OPTIMIZER_CONFIG
): OptimizationResult {
  const tStart = typeof performance !== "undefined" ? performance.now() : Date.now();

  const origValidation = validateSchedule(originalActivities, profile);
  const origExposure = calculateRoutineExposure(originalActivities, hourly, profile.indoorContext);
  const origEmissions = calculateRoutineEmissions(originalActivities);
  const origCost = origValidation.totalAdditionalCostInr;

  const refExp = origExposure.activityWeightedProxyUgHm3;
  const refEm = origEmissions.totalOperationalCo2eKg;
  const refCost = Math.max(profile.maxAdditionalBudgetInr, origCost, 100);

  const origScore = computeObjectiveScore(
    origExposure.activityWeightedProxyUgHm3,
    origEmissions.totalOperationalCo2eKg,
    0,
    origCost,
    refExp,
    refEm,
    refCost,
    profile.priority
  );

  const preservedFixedCount = originalActivities.filter((a) => a.isFixed).length;
  const conflicts = detectExposureEmissionConflicts(
    originalActivities,
    hourly,
    profile.indoorContext
  );

  if (!origValidation.isValid) {
    const tEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
      isValid: false,
      validationErrors: origValidation.errors,
      originalActivities,
      optimizedActivities: originalActivities,
      originalExposure: origExposure,
      optimizedExposure: origExposure,
      originalEmissions: origEmissions,
      optimizedEmissions: origEmissions,
      originalCostInr: origCost,
      optimizedCostInr: origCost,
      disruptionMinutes: 0,
      preservedFixedCount,
      modifiedCount: 0,
      objectiveScoreOriginal: origScore,
      objectiveScoreOptimized: origScore,
      improvementAvailable: false,
      noImprovementReason: "Original schedule has constraint conflicts that must be resolved first.",
      changes: [],
      conflicts,
      searchStats: {
        iterations: 0,
        candidatesEvaluated: 0,
        durationMs: Math.max(0, tEnd - tStart),
        beamWidth: config.beamWidth,
      },
    };
  }

  // Order activities: fixed first, then flexible
  const indexedActivities = originalActivities.map((act, idx) => ({ act, idx }));
  const ordered = [...indexedActivities].sort((a, b) => {
    if (a.act.isFixed !== b.act.isFixed) return a.act.isFixed ? -1 : 1;
    return a.act.id.localeCompare(b.act.id);
  });

  interface BeamNode {
    schedule: Activity[];
    score: number;
    disruption: number;
  }

  let beam: BeamNode[] = [
    {
      schedule: originalActivities.map((a) => ({ ...a })),
      score: origScore,
      disruption: 0,
    },
  ];

  let iterations = 0;
  let candidatesEvaluated = 0;

  for (const { act, idx } of ordered) {
    if (iterations >= config.maxIterations) break;
    const candidates = generateCandidatesForActivity(act, profile, config.slotStepMinutes);
    const nextBeam: BeamNode[] = [];
    const seenScheduleKeys = new Set<string>();

    for (const node of beam) {
      for (const cand of candidates) {
        if (iterations >= config.maxIterations) break;
        iterations++;
        candidatesEvaluated++;

        const trial = node.schedule.map((item, i) => (i === idx ? cand : item));
        const val = validateSchedule(trial, profile);
        if (!val.isValid) continue;

        const key = trial
          .map((a) => `${a.id}:${a.startMinute}:${a.selectedAlternativeId ?? ""}`)
          .join("|");
        if (seenScheduleKeys.has(key)) continue;
        seenScheduleKeys.add(key);

        const exp = calculateRoutineExposure(trial, hourly, profile.indoorContext);
        const em = calculateRoutineEmissions(trial);
        const disruption = trial.reduce((acc, item, i) => {
          const origItem = originalActivities[i]!;
          return acc + Math.abs(item.startMinute - origItem.startMinute);
        }, 0);

        const score = computeObjectiveScore(
          exp.activityWeightedProxyUgHm3,
          em.totalOperationalCo2eKg,
          disruption,
          val.totalAdditionalCostInr,
          refExp,
          refEm,
          refCost,
          profile.priority
        );

        nextBeam.push({ schedule: trial, score, disruption });
      }
    }

    if (nextBeam.length > 0) {
      nextBeam.sort((a, b) => {
        if (Math.abs(a.score - b.score) > 1e-9) return a.score - b.score;
        if (a.disruption !== b.disruption) return a.disruption - b.disruption;
        return 0;
      });
      beam = nextBeam.slice(0, config.beamWidth);
    }
  }

  const bestNode = beam[0]!;
  // Never return a schedule worse than the valid original baseline
  const useOptimized = bestNode.score < origScore - 1e-6;
  const finalSchedule = useOptimized ? bestNode.schedule : originalActivities;

  const finalValidation = validateSchedule(finalSchedule, profile);
  const optExposure = calculateRoutineExposure(finalSchedule, hourly, profile.indoorContext);
  const optEmissions = calculateRoutineEmissions(finalSchedule);
  const optCost = finalValidation.totalAdditionalCostInr;
  const finalScore = useOptimized ? bestNode.score : origScore;
  const totalDisruption = finalSchedule.reduce((acc, item, i) => {
    const origItem = originalActivities[i]!;
    return acc + Math.abs(item.startMinute - origItem.startMinute);
  }, 0);

  const memberMap = new Map(profile.members.map((m) => [m.id, m.name]));
  const changes: RoutineChange[] = [];

  for (let i = 0; i < originalActivities.length; i++) {
    const orig = originalActivities[i]!;
    const opt = finalSchedule[i]!;
    const changedTiming = orig.startMinute !== opt.startMinute;
    const changedAlt = orig.selectedAlternativeId !== opt.selectedAlternativeId;

    if (changedTiming || changedAlt) {
      const origActExp = origExposure.perActivity[orig.id]?.activityWeightedProxyUgHm3 ?? null;
      const optActExp = optExposure.perActivity[opt.id]?.activityWeightedProxyUgHm3 ?? null;
      const expDelta =
        origActExp !== null && optActExp !== null ? optActExp - origActExp : null;
      const emDelta =
        (optEmissions.perActivityCo2eKg[opt.id] ?? 0) -
        (origEmissions.perActivityCo2eKg[orig.id] ?? 0);

      const origAltLabel =
        orig.alternatives.find((a) => a.id === orig.selectedAlternativeId)?.label ?? orig.title;
      const optAltLabel =
        opt.alternatives.find((a) => a.id === opt.selectedAlternativeId)?.label ?? opt.title;

      changes.push({
        activityId: orig.id,
        activityTitle: orig.title,
        memberName: memberMap.get(orig.memberId) ?? orig.memberId,
        originalStartMinute: orig.startMinute,
        optimizedStartMinute: opt.startMinute,
        originalAlternativeLabel: origAltLabel,
        optimizedAlternativeLabel: optAltLabel,
        exposureDeltaUgHm3: expDelta,
        emissionsDeltaKg: emDelta,
        costDeltaInr: opt.additionalCostInr - orig.additionalCostInr,
        disruptionMinutes: Math.abs(opt.startMinute - orig.startMinute),
        reason: buildChangeReason(orig, opt, expDelta, emDelta),
      });
    }
  }

  const tEnd = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    isValid: finalValidation.isValid,
    validationErrors: finalValidation.errors,
    originalActivities,
    optimizedActivities: finalSchedule,
    originalExposure: origExposure,
    optimizedExposure: optExposure,
    originalEmissions: origEmissions,
    optimizedEmissions: optEmissions,
    originalCostInr: origCost,
    optimizedCostInr: optCost,
    disruptionMinutes: totalDisruption,
    preservedFixedCount,
    modifiedCount: changes.length,
    objectiveScoreOriginal: origScore,
    objectiveScoreOptimized: finalScore,
    improvementAvailable: changes.length > 0,
    noImprovementReason:
      changes.length === 0
        ? "No feasible schedule change improved the objective under current constraints and budget."
        : undefined,
    changes,
    conflicts,
    searchStats: {
      iterations,
      candidatesEvaluated,
      durationMs: Math.max(0, tEnd - tStart),
      beamWidth: config.beamWidth,
    },
  };
}
