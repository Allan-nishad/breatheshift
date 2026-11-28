export interface EvidenceEntry {
  id: string;
  organization: string;
  title: string;
  url: string;
  supportedClaim: string;
  applicableConditions: string;
  limitation: string;
}

export const EVIDENCE_REGISTRY: Record<string, EvidenceEntry> = {
  WHO_AQG_2021: {
    id: "WHO_AQG_2021",
    organization: "World Health Organization",
    title: "WHO global air quality guidelines: particulate matter (PM2.5 and PM10), ozone, nitrogen dioxide, sulfur dioxide and carbon monoxide",
    url: "https://www.who.int/publications/i/item/9789240034228",
    supportedClaim:
      "24-hour mean PM2.5 guideline level is 15 µg/m³ and annual mean is 5 µg/m³; elevated PM2.5 exposure is associated with respiratory and cardiovascular risk.",
    applicableConditions: "Ambient and general population exposure guidance.",
    limitation: "Guideline thresholds do not translate individual daily routine changes into guaranteed disease-risk reduction.",
  },
  EPA_PM_BASICS: {
    id: "EPA_PM_BASICS",
    organization: "US Environmental Protection Agency",
    title: "Particulate Matter (PM) Basics & Air Quality Index Guide",
    url: "https://www.epa.gov/pm-pollution/particulate-matter-pm-basics",
    supportedClaim:
      "Fine inhalable particles (PM2.5) penetrate deep into the respiratory tract; reducing exertion outdoors during high-PM periods lowers inhaled dose.",
    applicableConditions: "High ambient PM2.5 episodes, sensitive groups, children, and older adults.",
    limitation: "US AQI breakpoints differ from Indian CPCB National AQI breakpoints and must be labeled explicitly as US AQI.",
  },
  EPA_INDOOR_AIR: {
    id: "EPA_INDOOR_AIR",
    organization: "US Environmental Protection Agency",
    title: "Improving Ventilation and Indoor Air Quality",
    url: "https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality",
    supportedClaim:
      "Source control (avoiding indoor smoking, combustion, and unvented cooking), targeted kitchen exhaust, and HEPA particulate filtration reduce indoor PM2.5.",
    applicableConditions: "Residential indoor spaces; avoid ozone-generating air cleaners.",
    limitation: "Indoor infiltration depends on building airtightness and air exchange rate, which vary by home.",
  },
  CPCB_AQI_PORTAL: {
    id: "CPCB_AQI_PORTAL",
    organization: "Central Pollution Control Board (India)",
    title: "National Air Quality Index & Urban Winter Smog Advisories",
    url: "https://cpcb.nic.in/National-Air-Quality-Index/",
    supportedClaim:
      "Indian urban winter episodes frequently combine meteorological inversion with vehicular, biomass, and dust emissions, creating sharp diurnal PM2.5 peaks.",
    applicableConditions: "Indian urban centers during winter smog episodes.",
    limitation: "Coarse modeled forecasts do not capture hyperlocal street-canyon spikes.",
  },
  OPEN_METEO_AQ: {
    id: "OPEN_METEO_AQ",
    organization: "Open-Meteo",
    title: "Air Quality API Documentation (CAMS Global & US AQI)",
    url: "https://open-meteo.com/en/docs/air-quality-api",
    supportedClaim:
      "Provides hourly modeled PM2.5, PM10, and US AQI forecasts derived from atmospheric dispersion models.",
    applicableConditions: "Global locations where CAMS modeled grid data is available.",
    limitation: "Grid-resolution modeled forecast, not direct street-level regulatory monitor measurements.",
  },
  DEFRA_GHG_FACTORS: {
    id: "DEFRA_GHG_FACTORS",
    organization: "UK DESNZ / DEFRA & India GHG Context",
    title: "Government Conversion Factors for Company Reporting (Passenger Transport)",
    url: "https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting",
    supportedClaim:
      "Provides standardized direct operational tailpipe/well-to-wheel CO2e per passenger-km benchmarks for walking/cycling (0 operational), metro/rail, bus, two-wheeler, and passenger cars.",
    applicableConditions: "Scenario-level operational transport emissions comparison.",
    limitation: "Actual emissions vary by vehicle age, fuel quality, occupancy, and regional electricity grid mix.",
  },
};

export function isValidEvidenceId(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(EVIDENCE_REGISTRY, id);
}

export function getValidEvidenceEntries(ids: string[]): EvidenceEntry[] {
  return ids
    .filter((id) => isValidEvidenceId(id))
    .map((id) => EVIDENCE_REGISTRY[id])
    .filter((entry): entry is EvidenceEntry => entry !== undefined);
}
