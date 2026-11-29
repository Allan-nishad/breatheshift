import type { AirQualityForecast, BudgetCategory, HourlyPollutantPoint, IndoorContext } from "@/schemas/domain";

export interface IndoorRecommendation {
  id: string;
  action: string;
  reason: string;
  costCategory: "zero_cost" | "low_cost" | "moderate_cost";
  applicableConditions: string;
  evidenceId: string;
  limitation: string;
  householdContext: string;
}

export interface VentilationWindowGuidance {
  bestWindowLabel: string;
  bestWindowPm25: number | null;
  isSevereAllDay: boolean;
  guidance: string;
  caveat: string;
}

export function computeVentilationGuidance(forecast: AirQualityForecast): VentilationWindowGuidance {
  const validHours = forecast.hourly.filter(
    (h): h is HourlyPollutantPoint & { pm25: number } => h.pm25 !== null && Number.isFinite(h.pm25)
  );

  if (validHours.length === 0) {
    return {
      bestWindowLabel: "Unavailable (missing hourly PM2.5 data)",
      bestWindowPm25: null,
      isSevereAllDay: false,
      guidance:
        "Hourly PM2.5 data is unavailable. Keep indoor combustion low and ventilate briefly only when cooking or when outdoor air appears visibly clearer.",
      caveat: "Missing forecast data prevents identifying a lower-pollution ventilation window.",
    };
  }

  let bestStartIdx = 0;
  let bestAvg = Infinity;

  // Find best 2-hour contiguous window among first 24 hours
  const dayHours = validHours.slice(0, 24);
  const firstHour = dayHours[0];
  if (!firstHour) {
    return {
      bestWindowLabel: "Unavailable",
      bestWindowPm25: null,
      isSevereAllDay: false,
      guidance: "Hourly PM2.5 data is unavailable.",
      caveat: "Missing forecast data.",
    };
  }

  if (dayHours.length === 1) {
    bestAvg = firstHour.pm25;
  } else {
    for (let i = 0; i < dayHours.length - 1; i++) {
      const curr = dayHours[i];
      const next = dayHours[i + 1];
      if (!curr || !next) continue;
      const avg = (curr.pm25 + next.pm25) / 2;
      if (avg < bestAvg) {
        bestAvg = avg;
        bestStartIdx = i;
      }
    }
  }

  const startHour = (dayHours[bestStartIdx] ?? firstHour).hourIndex;
  const endHour = (startHour + 2) % 24;
  const bestWindowLabel = `${String(startHour).padStart(2, "0")}:00–${String(endHour).padStart(2, "0")}:00`;
  const roundedBest = Math.round(bestAvg);
  const isSevereAllDay = roundedBest > 150;

  if (isSevereAllDay) {
    return {
      bestWindowLabel,
      bestWindowPm25: roundedBest,
      isSevereAllDay: true,
      guidance: `Ambient PM2.5 remains severe all day (lowest 2-hour average is ~${roundedBest} µg/m³ around ${bestWindowLabel}). Avoid prolonged cross-ventilation; use brief, targeted airing only during that window if indoor smoke/CO2 builds up, and run kitchen exhaust during cooking.`,
      caveat:
        "Even the lowest-pollution window exceeds WHO 24-hour guidelines (15 µg/m³) and is NOT 'safe'. Modeled outdoor PM2.5 is not a direct indoor measurement.",
    };
  }

  if (roundedBest > 35) {
    return {
      bestWindowLabel,
      bestWindowPm25: roundedBest,
      isSevereAllDay: false,
      guidance: `Relatively lower ambient PM2.5 occurs around ${bestWindowLabel} (~${roundedBest} µg/m³). Use this window for brief cross-ventilation, while keeping windows mostly closed during morning/evening peaks.`,
      caveat:
        "Lower-pollution periods are relative, not guaranteed safe. Always vent indoor cooking smoke directly outside.",
    };
  }

  return {
    bestWindowLabel,
    bestWindowPm25: roundedBest,
    isSevereAllDay: false,
    guidance: `Ambient PM2.5 is relatively moderate around ${bestWindowLabel} (~${roundedBest} µg/m³). Natural cross-ventilation during this window helps refresh indoor air.`,
    caveat: "Outdoor conditions can change; monitor local updates.",
  };
}

function isWithinBudget(cost: IndoorRecommendation["costCategory"], budget: BudgetCategory): boolean {
  if (budget === "zero_cost") return cost === "zero_cost";
  if (budget === "low_cost") return cost === "zero_cost" || cost === "low_cost";
  return true;
}

export function generateIndoorRecommendations(
  context: IndoorContext,
  forecast: AirQualityForecast
): { recommendations: IndoorRecommendation[]; ventilation: VentilationWindowGuidance } {
  const ventilation = computeVentilationGuidance(forecast);
  const recs: IndoorRecommendation[] = [];

  if (context.indoorSmoking) {
    recs.push({
      id: "indoor-no-smoking",
      action: "Eliminate indoor smoking completely",
      reason: "Tobacco smoke is a major indoor source of fine particulate matter (PM2.5) that lingers for hours.",
      costCategory: "zero_cost",
      applicableConditions: "Any household with indoor smoking.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Requires behavioral compliance by all household members and visitors.",
      householdContext: "Active indoor smoking reported in household profile.",
    });
  }

  if (context.incenseOrCoil) {
    recs.push({
      id: "indoor-stop-incense-coil",
      action: "Pause indoor incense sticks and mosquito coils on high-smog days",
      reason: "Burning incense or mosquito coils indoors adds concentrated PM2.5 on top of infiltrated outdoor smog.",
      costCategory: "zero_cost",
      applicableConditions: "High ambient PM2.5 days when windows are mostly closed.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Use physical mosquito screens or nets instead of combustion coils.",
      householdContext: "Incense or mosquito coil usage is enabled in your household profile.",
    });
  }

  if (context.cookingMethod === "solid_fuel" || context.cookingMethod === "mixed") {
    recs.push({
      id: "indoor-clean-cooking",
      action: "Shift indoor cooking away from solid fuels toward LPG/induction when feasible",
      reason: "Solid-fuel combustion generates extreme indoor PM2.5 peaks, especially in poorly ventilated kitchens.",
      costCategory: "low_cost",
      applicableConditions: "Households using solid fuel or mixed cooking methods.",
      evidenceId: "WHO_AQG_2021",
      limitation: "Fuel transition depends on local LPG/electricity availability and cost.",
      householdContext: `Current cooking method: ${context.cookingMethod.replace("_", " ")}.`,
    });
  }

  if (context.hasKitchenExhaust) {
    recs.push({
      id: "indoor-use-exhaust",
      action: "Run kitchen exhaust fan during and 15 minutes after cooking",
      reason: "Captures cooking-generated PM2.5 and moisture at the source before it disperses into living areas.",
      costCategory: "zero_cost",
      applicableConditions: "During frying, tadka/tempering, or boiling.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Exhaust fans draw replacement air from adjacent rooms or outdoors.",
      householdContext: "Kitchen exhaust is available in your home.",
    });
  } else {
    recs.push({
      id: "indoor-crack-kitchen-window",
      action: "Briefly crack a kitchen window and close interior doors while cooking",
      reason: "Prevents high-concentration cooking aerosols from spreading to bedrooms and older adults' rooms.",
      costCategory: "zero_cost",
      applicableConditions: "When mechanical kitchen exhaust is unavailable.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Allows some outdoor smog entry while open; keep brief and targeted.",
      householdContext: "No mechanical kitchen exhaust reported.",
    });
  }

  if (context.cleaningPractice === "dry_sweep") {
    recs.push({
      id: "indoor-damp-mop",
      action: "Switch from dry sweeping/dusting to damp mopping and wet cloth wiping",
      reason: "Dry sweeping resuspends settled coarse and fine dust back into the breathing zone.",
      costCategory: "zero_cost",
      applicableConditions: "Daily floor and surface cleaning during winter smog.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Requires slightly more effort than dry sweeping; avoid harsh chemical cleaners.",
      householdContext: "Current cleaning practice is dry sweeping.",
    });
  }

  if (context.hasAirPurifier) {
    recs.push({
      id: "indoor-hepa-maintenance",
      action: "Run HEPA air purifier continuously in the main occupied bedroom and inspect pre-filter weekly",
      reason: "True HEPA filtration reduces indoor PM2.5; clogged pre-filters reduce clean air delivery rate (CADR).",
      costCategory: "zero_cost",
      applicableConditions: "Keep doors/windows closed in the filtered room; never use ozone-generating ionizers.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Single-room purifiers do not clean the entire home if doors remain open.",
      householdContext: "Air purifier available in household.",
    });
  } else {
    recs.push({
      id: "indoor-no-ozone-seal",
      action: "Seal obvious window/door gaps with rolled towels or weatherstripping; avoid ozone-generating cleaners",
      reason: "Reduces outdoor smog infiltration during peak hours without purchasing expensive devices.",
      costCategory: "low_cost",
      applicableConditions: "High-smog nights and mornings; keep one room as a cleaner-air sanctuary.",
      evidenceId: "EPA_INDOOR_AIR",
      limitation: "Do not seal all ventilation permanently if indoor combustion occurs.",
      householdContext: "No mechanical air purifier reported.",
    });
  }

  const filtered = recs.filter((r) => isWithinBudget(r.costCategory, context.budget));
  return {
    recommendations: filtered.length > 0 ? filtered : recs.slice(0, 3),
    ventilation,
  };
}
