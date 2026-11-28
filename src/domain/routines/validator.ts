import type { Activity, HouseholdProfile } from "@/schemas/domain";

export interface ValidationError {
  code:
    | "INVALID_DURATION"
    | "WINDOW_VIOLATION"
    | "MEMBER_OVERLAP"
    | "SHARED_RESOURCE_CONFLICT"
    | "DEPENDENCY_VIOLATION"
    | "BUDGET_EXCEEDED"
    | "PROHIBITED_ALTERNATIVE";
  activityId?: string;
  message: string;
}

export interface ScheduleValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  totalAdditionalCostInr: number;
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function formatMinutesAsTime(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function validateSchedule(
  activities: Activity[],
  profile: HouseholdProfile
): ScheduleValidationResult {
  const errors: ValidationError[] = [];
  let totalAdditionalCostInr = 0;

  const byId = new Map<string, Activity>();
  for (const act of activities) {
    byId.set(act.id, act);
  }

  // 1. Per-activity checks
  for (const act of activities) {
    if (!Number.isFinite(act.durationMinutes) || act.durationMinutes < 5) {
      errors.push({
        code: "INVALID_DURATION",
        activityId: act.id,
        message: `"${act.title}" has an invalid duration (${act.durationMinutes} min). Minimum is 5 minutes.`,
      });
    }

    const endMinute = act.startMinute + act.durationMinutes;
    if (act.startMinute < act.earliestStartMinute || endMinute > act.latestEndMinute) {
      errors.push({
        code: "WINDOW_VIOLATION",
        activityId: act.id,
        message: `"${act.title}" (${formatMinutesAsTime(act.startMinute)}–${formatMinutesAsTime(endMinute)}) falls outside its permissible window (${formatMinutesAsTime(act.earliestStartMinute)}–${formatMinutesAsTime(act.latestEndMinute)}).`,
      });
    }

    if (
      act.selectedAlternativeId &&
      act.prohibitedAlternativeIds?.includes(act.selectedAlternativeId)
    ) {
      errors.push({
        code: "PROHIBITED_ALTERNATIVE",
        activityId: act.id,
        message: `"${act.title}" uses a prohibited alternative (${act.selectedAlternativeId}).`,
      });
    }

    if (act.dependsOnActivityId) {
      const dep = byId.get(act.dependsOnActivityId);
      if (dep && act.startMinute < dep.startMinute + dep.durationMinutes) {
        errors.push({
          code: "DEPENDENCY_VIOLATION",
          activityId: act.id,
          message: `"${act.title}" cannot start before its prerequisite "${dep.title}" finishes.`,
        });
      }
    }

    totalAdditionalCostInr += Math.max(0, act.additionalCostInr);
  }

  // 2. Per-member non-overlap
  const byMember = new Map<string, Activity[]>();
  for (const act of activities) {
    const list = byMember.get(act.memberId) ?? [];
    list.push(act);
    byMember.set(act.memberId, list);
  }

  for (const [, memberActs] of byMember) {
    const sorted = [...memberActs].sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i]!;
        const b = sorted[j]!;
        if (
          intervalsOverlap(
            a.startMinute,
            a.startMinute + a.durationMinutes,
            b.startMinute,
            b.startMinute + b.durationMinutes
          )
        ) {
          errors.push({
            code: "MEMBER_OVERLAP",
            activityId: b.id,
            message: `Schedule overlap for member: "${a.title}" (${formatMinutesAsTime(a.startMinute)}–${formatMinutesAsTime(a.startMinute + a.durationMinutes)}) overlaps with "${b.title}" (${formatMinutesAsTime(b.startMinute)}–${formatMinutesAsTime(b.startMinute + b.durationMinutes)}).`,
          });
        }
      }
    }
  }

  // 3. Shared-resource capacity checks
  for (const res of profile.sharedResources) {
    const using = activities.filter((a) => a.sharedResource === res.id);
    if (using.length <= res.capacity) continue;

    // Sweep-line event check
    const events: { minute: number; delta: number; title: string; actId: string }[] = [];
    for (const act of using) {
      events.push({ minute: act.startMinute, delta: 1, title: act.title, actId: act.id });
      events.push({
        minute: act.startMinute + act.durationMinutes,
        delta: -1,
        title: act.title,
        actId: act.id,
      });
    }
    events.sort((a, b) => (a.minute !== b.minute ? a.minute - b.minute : a.delta - b.delta));

    let activeCount = 0;
    for (const ev of events) {
      activeCount += ev.delta;
      if (activeCount > res.capacity) {
        errors.push({
          code: "SHARED_RESOURCE_CONFLICT",
          activityId: ev.actId,
          message: `Shared resource "${res.name}" (capacity ${res.capacity}) is overbooked at ${formatMinutesAsTime(ev.minute)} involving "${ev.title}".`,
        });
        break;
      }
    }
  }

  // 4. Budget constraint
  if (profile.budget === "zero_cost" && totalAdditionalCostInr > 0) {
    errors.push({
      code: "BUDGET_EXCEEDED",
      message: `Total additional cost (₹${totalAdditionalCostInr}) exceeds Zero-Cost-Only budget.`,
    });
  } else if (totalAdditionalCostInr > profile.maxAdditionalBudgetInr) {
    errors.push({
      code: "BUDGET_EXCEEDED",
      message: `Total additional cost (₹${totalAdditionalCostInr}) exceeds household budget limit (₹${profile.maxAdditionalBudgetInr}).`,
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    totalAdditionalCostInr,
  };
}
