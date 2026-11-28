import type { TravelMode } from "@/schemas/domain";
import { OPERATIONAL_EMISSION_FACTORS_KG_PER_KM } from "@/domain/impact/emissions";

export type CommunityType =
  | "residential_association"
  | "apartment_community"
  | "school_community"
  | "neighborhood_group";

export type CommunityActionType =
  | "no_idling_school_pickup"
  | "shared_errands"
  | "carpooling"
  | "avoid_unnecessary_trips"
  | "avoid_open_waste_burning"
  | "household_awareness";

export interface CommunityInput {
  communityType: CommunityType;
  actionType: CommunityActionType;
  totalHouseholds: number;
  adoptionPercent: number;
  avoidedTripsPerWeekPerHousehold: number;
  avgTripDistanceKm: number;
  replacedTravelMode: TravelMode;
}

export interface CommunityImpactResult {
  participatingHouseholds: number;
  weeklyAvoidedTrips: number;
  weeklyAvoidedKm: number;
  weeklyAvoidedCo2eKg: number;
  fourWeekAvoidedCo2eKg: number;
  isQuantifiableTransportAction: boolean;
  assumptions: string[];
  limitations: string[];
}

export const COMMUNITY_ACTION_LABELS: Record<CommunityActionType, string> = {
  no_idling_school_pickup: "No-Idling School Pickup Zone",
  shared_errands: "Consolidated Neighborhood Errands",
  carpooling: "Apartment / School Carpooling",
  avoid_unnecessary_trips: "Replacing Short Private Vehicle Trips",
  avoid_open_waste_burning: "Zero Open Leaf/Waste Burning Pledge",
  household_awareness: "Smog-Day Household Awareness Drive",
};

export function calculateCommunityImpact(input: CommunityInput): CommunityImpactResult {
  const totalHouseholds = Math.max(0, Math.floor(input.totalHouseholds));
  const adoptionFraction = Math.min(1, Math.max(0, input.adoptionPercent / 100));
  const participatingHouseholds = Math.round(totalHouseholds * adoptionFraction);

  const isQuantifiableTransportAction =
    input.actionType !== "avoid_open_waste_burning" && input.actionType !== "household_awareness";

  const tripsPerHousehold = isQuantifiableTransportAction
    ? Math.max(0, input.avoidedTripsPerWeekPerHousehold)
    : 0;
  const distanceKm = isQuantifiableTransportAction ? Math.max(0, input.avgTripDistanceKm) : 0;
  const emissionFactor = OPERATIONAL_EMISSION_FACTORS_KG_PER_KM[input.replacedTravelMode] ?? 0;

  const weeklyAvoidedTrips = participatingHouseholds * tripsPerHousehold;
  const weeklyAvoidedKm = weeklyAvoidedTrips * distanceKm;
  const weeklyAvoidedCo2eKg = weeklyAvoidedKm * emissionFactor;
  const fourWeekAvoidedCo2eKg = weeklyAvoidedCo2eKg * 4;

  const assumptions = [
    `Hypothetical adoption rate of ${input.adoptionPercent.toFixed(0)}% across ${totalHouseholds} households (${participatingHouseholds} participating).`,
    isQuantifiableTransportAction
      ? `Operational emission factor: ${emissionFactor.toFixed(3)} kg CO2e/passenger-km for ${input.replacedTravelMode.replace("_", " ")}.`
      : "Non-transport community pledge (open waste burning prevention / awareness) is qualitative here and not assigned a speculative CO2e number.",
  ];

  const limitations = [
    "Represents hypothetical scenario adoption, not measured participation.",
    "Avoided operational transport CO2e does not directly translate into a specific local PM2.5 or AQI reduction.",
    "Excludes vehicle manufacturing lifecycle and induced rebound travel.",
  ];

  return {
    participatingHouseholds,
    weeklyAvoidedTrips,
    weeklyAvoidedKm,
    weeklyAvoidedCo2eKg,
    fourWeekAvoidedCo2eKg,
    isQuantifiableTransportAction,
    assumptions,
    limitations,
  };
}
