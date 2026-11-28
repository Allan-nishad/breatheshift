import { z } from "zod";

export const DataProvenanceSchema = z.enum([
  "live_modeled",
  "cached",
  "stale",
  "user_provided",
  "documented_guidance",
  "scenario_assumption",
  "synthetic_demo",
  "unavailable",
]);
export type DataProvenance = z.infer<typeof DataProvenanceSchema>;

export const ReliabilityLevelSchema = z.enum([
  "supported",
  "assumption_dependent",
  "limited_data",
  "demonstration",
]);
export type ReliabilityLevel = z.infer<typeof ReliabilityLevelSchema>;

export const LocationInfoSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  name: z.string().min(1).max(120),
  country: z.string().min(1).max(80),
  admin1: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().min(1).max(80),
});
export type LocationInfo = z.infer<typeof LocationInfoSchema>;

export const HourlyPollutantPointSchema = z.object({
  time: z.string(),
  hourIndex: z.number().int().min(0).max(47),
  pm25: z.number().min(0).nullable(),
  pm10: z.number().min(0).nullable(),
  usAqi: z.number().min(0).nullable(),
  no2: z.number().min(0).nullable().optional(),
});
export type HourlyPollutantPoint = z.infer<typeof HourlyPollutantPointSchema>;

export const AirQualityForecastSchema = z.object({
  location: LocationInfoSchema,
  fetchedAt: z.string(),
  provenance: DataProvenanceSchema,
  reliability: ReliabilityLevelSchema,
  aqiStandard: z.literal("US_AQI"),
  sourceAttribution: z.string(),
  hourly: z.array(HourlyPollutantPointSchema).min(1).max(48),
  current: z.object({
    pm25: z.number().min(0).nullable(),
    pm10: z.number().min(0).nullable(),
    usAqi: z.number().min(0).nullable(),
    time: z.string(),
  }),
});
export type AirQualityForecast = z.infer<typeof AirQualityForecastSchema>;

export const ActivityCategorySchema = z.enum([
  "resting",
  "indoor_work",
  "walking",
  "outdoor_exercise",
  "vigorous_exercise",
  "vehicle_travel",
  "indoor_household",
]);
export type ActivityCategory = z.infer<typeof ActivityCategorySchema>;

export const MicroenvironmentSchema = z.enum([
  "outdoor_general",
  "roadside",
  "indoor_room",
  "indoor_filtered",
  "vehicle_cabin",
]);
export type Microenvironment = z.infer<typeof MicroenvironmentSchema>;

export const TravelModeSchema = z.enum([
  "none",
  "walk",
  "cycle",
  "two_wheeler",
  "car_petrol",
  "car_ev",
  "bus",
  "metro",
  "shared_carpool",
]);
export type TravelMode = z.infer<typeof TravelModeSchema>;

export const OptimizationPrioritySchema = z.enum([
  "balanced",
  "exposure",
  "emissions",
  "min_disruption",
  "min_cost",
]);
export type OptimizationPriority = z.infer<typeof OptimizationPrioritySchema>;

export const BudgetCategorySchema = z.enum(["zero_cost", "low_cost", "flexible"]);
export type BudgetCategory = z.infer<typeof BudgetCategorySchema>;

export const ActivityIntensitySchema = z.enum(["low", "moderate", "vigorous"]);
export type ActivityIntensity = z.infer<typeof ActivityIntensitySchema>;

export const HouseholdMemberSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  role: z.enum(["working_adult", "school_child", "older_adult", "caregiver", "general"]),
  sensitivity: z.enum(["standard", "sensitive"]),
});
export type HouseholdMember = z.infer<typeof HouseholdMemberSchema>;

export const ActivityAlternativeSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  category: ActivityCategorySchema,
  microenvironment: MicroenvironmentSchema,
  travelMode: TravelModeSchema,
  additionalCostInr: z.number().min(0).max(50000),
  indoorOutdoor: z.enum(["indoor", "outdoor", "transit"]),
  intensity: ActivityIntensitySchema,
  description: z.string().max(240),
});
export type ActivityAlternative = z.infer<typeof ActivityAlternativeSchema>;

export const ActivitySchema = z.object({
  id: z.string().min(1).max(64),
  memberId: z.string().min(1).max(64),
  title: z.string().min(1).max(120),
  category: ActivityCategorySchema,
  startMinute: z.number().int().min(0).max(1439),
  durationMinutes: z.number().int().min(5).max(720),
  isFixed: z.boolean(),
  earliestStartMinute: z.number().int().min(0).max(1439),
  latestEndMinute: z.number().int().min(5).max(2880),
  microenvironment: MicroenvironmentSchema,
  indoorOutdoor: z.enum(["indoor", "outdoor", "transit"]),
  intensity: ActivityIntensitySchema,
  travelMode: TravelModeSchema,
  distanceKm: z.number().min(0).max(300),
  additionalCostInr: z.number().min(0).max(50000),
  sharedResource: z.string().max(64).optional(),
  dependsOnActivityId: z.string().max(64).optional(),
  prohibitedAlternativeIds: z.array(z.string().max(64)).max(10).optional(),
  alternatives: z.array(ActivityAlternativeSchema).max(6),
  selectedAlternativeId: z.string().max(64).optional(),
  measuredIndoorPm25: z.number().min(0).max(2000).nullable().optional(),
});
export type Activity = z.infer<typeof ActivitySchema>;

export const IndoorContextSchema = z.object({
  cookingMethod: z.enum(["lpg_induction", "solid_fuel", "mixed"]),
  hasKitchenExhaust: z.boolean(),
  hasAirPurifier: z.boolean(),
  indoorSmoking: z.boolean(),
  incenseOrCoil: z.boolean(),
  cleaningPractice: z.enum(["dry_sweep", "damp_mop"]),
  budget: BudgetCategorySchema,
  measuredIndoorPm25: z.number().min(0).max(2000).nullable(),
});
export type IndoorContext = z.infer<typeof IndoorContextSchema>;

export const SharedResourceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  capacity: z.number().int().min(1).max(10),
});
export type SharedResource = z.infer<typeof SharedResourceSchema>;

export const HouseholdProfileSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
  location: LocationInfoSchema,
  budget: BudgetCategorySchema,
  priority: OptimizationPrioritySchema,
  maxAdditionalBudgetInr: z.number().min(0).max(100000),
  members: z.array(HouseholdMemberSchema).min(1).max(8),
  sharedResources: z.array(SharedResourceSchema).max(6),
  indoorContext: IndoorContextSchema,
});
export type HouseholdProfile = z.infer<typeof HouseholdProfileSchema>;
