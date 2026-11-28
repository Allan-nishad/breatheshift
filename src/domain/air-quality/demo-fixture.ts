import type { AirQualityForecast, HourlyPollutantPoint } from "@/schemas/domain";

/**
 * Deterministic synthetic severe winter smog fixture for Delhi.
 * Models a classic winter inversion diurnal curve:
 * - Severe morning peak (06:00-10:00): 280-340 ug/m3
 * - Midday boundary-layer mixing dip (13:00-16:00): 125-155 ug/m3
 * - Evening/night inversion buildup (19:00-23:00): 240-310 ug/m3
 * Clearly labeled as synthetic_demo; never disguised as live data.
 */
const DELHI_SMOG_HOURLY_PM25: readonly number[] = [
  245, 252, 260, 268, 280, 298, 322, 340, 335, 305, 255, 205,
  165, 142, 128, 134, 152, 185, 225, 265, 290, 305, 295, 275,
];

function computeApproximateUsAqiFromPm25(pm25: number): number {
  if (pm25 <= 12) return Math.round((50 / 12) * pm25);
  if (pm25 <= 35.4) return Math.round(51 + ((100 - 51) / (35.4 - 12.1)) * (pm25 - 12.1));
  if (pm25 <= 55.4) return Math.round(101 + ((150 - 101) / (55.4 - 35.5)) * (pm25 - 35.5));
  if (pm25 <= 150.4) return Math.round(151 + ((200 - 151) / (150.4 - 55.5)) * (pm25 - 55.5));
  if (pm25 <= 250.4) return Math.round(201 + ((300 - 201) / (250.4 - 150.5)) * (pm25 - 150.5));
  return Math.round(301 + ((500 - 301) / (500.4 - 250.5)) * Math.min(pm25 - 250.5, 250));
}

export function getDelhiWinterSmogDemoForecast(referenceDate = "2026-11-28"): AirQualityForecast {
  const hourly: HourlyPollutantPoint[] = [];
  for (let h = 0; h < 24; h++) {
    const pm25 = DELHI_SMOG_HOURLY_PM25[h] ?? 200;
    const pm10 = Math.round(pm25 * 1.48);
    const usAqi = computeApproximateUsAqiFromPm25(pm25);
    const hourStr = String(h).padStart(2, "0");
    hourly.push({
      time: `${referenceDate}T${hourStr}:00`,
      hourIndex: h,
      pm25,
      pm10,
      usAqi,
      no2: Math.round(45 + (pm25 / 340) * 55),
    });
  }

  const currentPoint = hourly[7] ?? hourly[0]!;
  return {
    location: {
      id: "demo-delhi-ncr",
      name: "New Delhi (Severe Winter Smog Demo)",
      country: "India",
      admin1: "Delhi",
      latitude: 28.6139,
      longitude: 77.209,
      timezone: "Asia/Kolkata",
    },
    fetchedAt: `${referenceDate}T07:00:00+05:30`,
    provenance: "synthetic_demo",
    reliability: "demonstration",
    aqiStandard: "US_AQI",
    sourceAttribution: "Synthetic Delhi Winter Smog Demonstration Fixture (Reproducible)",
    hourly,
    current: {
      pm25: currentPoint.pm25,
      pm10: currentPoint.pm10,
      usAqi: currentPoint.usAqi,
      time: currentPoint.time,
    },
  };
}
