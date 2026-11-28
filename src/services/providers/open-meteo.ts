import { z } from "zod";
import type { AirQualityForecast, HourlyPollutantPoint, LocationInfo } from "@/schemas/domain";
import { BoundedTtlCache } from "@/services/cache/ttl-cache";

const OPEN_METEO_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const OPEN_METEO_AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const REQUEST_TIMEOUT_MS = 8000;

const OpenMeteoGeocodeResponseSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number().optional(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        timezone: z.string().optional(),
      })
    )
    .optional(),
});

const OpenMeteoAirQualityResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().optional(),
  hourly: z.object({
    time: z.array(z.string()),
    pm2_5: z.array(z.number().nullable()).optional(),
    pm10: z.array(z.number().nullable()).optional(),
    us_aqi: z.array(z.number().nullable()).optional(),
    nitrogen_dioxide: z.array(z.number().nullable()).optional(),
  }),
  current: z
    .object({
      time: z.string(),
      pm2_5: z.number().nullable().optional(),
      pm10: z.number().nullable().optional(),
      us_aqi: z.number().nullable().optional(),
    })
    .optional(),
});

const geocodeCache = new BoundedTtlCache<LocationInfo[]>(100, 60 * 60 * 1000);
const airQualityCache = new BoundedTtlCache<AirQualityForecast>(100, 15 * 60 * 1000);

async function fetchWithTimeoutAndRetry(url: string, retries = 1): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: "error",
      });
      if (response.status >= 500 && attempt < retries) {
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt >= retries) break;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("External request failed");
}

export async function searchLocations(query: string): Promise<LocationInfo[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = trimmed.toLowerCase();
  const { value } = await geocodeCache.getOrFetch(cacheKey, async () => {
    const params = new URLSearchParams({
      name: trimmed,
      count: "8",
      language: "en",
      format: "json",
    });
    const url = `${OPEN_METEO_GEOCODE_URL}?${params.toString()}`;
    const res = await fetchWithTimeoutAndRetry(url, 1);
    if (!res.ok) {
      throw new Error(`Geocoding provider returned HTTP ${res.status}`);
    }
    const raw: unknown = await res.json();
    const parsed = OpenMeteoGeocodeResponseSchema.parse(raw);

    return (parsed.results ?? []).map((item) => ({
      id: item.id !== undefined ? String(item.id) : `${item.latitude},${item.longitude}`,
      name: item.name,
      country: item.country ?? "Unknown",
      admin1: item.admin1,
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone ?? "UTC",
    }));
  });

  return value;
}

export async function fetchAirQualityForecast(location: LocationInfo): Promise<AirQualityForecast> {
  const cacheKey = `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`;

  const existing = airQualityCache.get(cacheKey);
  if (existing && !existing.isStale) {
    return {
      ...existing.value,
      provenance: "cached",
    };
  }

  try {
    const { value } = await airQualityCache.getOrFetch(cacheKey, async () => {
      const params = new URLSearchParams({
        latitude: String(location.latitude),
        longitude: String(location.longitude),
        hourly: "pm2_5,pm10,us_aqi,nitrogen_dioxide",
        current: "pm2_5,pm10,us_aqi",
        timezone: location.timezone || "auto",
        forecast_days: "2",
      });
      const url = `${OPEN_METEO_AIR_QUALITY_URL}?${params.toString()}`;
      const res = await fetchWithTimeoutAndRetry(url, 1);
      if (!res.ok) {
        throw new Error(`Air quality provider returned HTTP ${res.status}`);
      }
      const raw: unknown = await res.json();
      const parsed = OpenMeteoAirQualityResponseSchema.parse(raw);

      const times = parsed.hourly.time;
      const pm25Arr = parsed.hourly.pm2_5 ?? [];
      const pm10Arr = parsed.hourly.pm10 ?? [];
      const aqiArr = parsed.hourly.us_aqi ?? [];
      const no2Arr = parsed.hourly.nitrogen_dioxide ?? [];

      const count = Math.min(times.length, 48);
      if (count === 0) {
        throw new Error("Air quality provider returned empty hourly forecast");
      }

      const hourly: HourlyPollutantPoint[] = [];
      let validPm25Count = 0;

      for (let i = 0; i < count; i++) {
        const rawPm25 = pm25Arr[i] ?? null;
        const pm25 = rawPm25 !== null && Number.isFinite(rawPm25) && rawPm25 >= 0 ? rawPm25 : null;
        if (pm25 !== null) validPm25Count++;

        const rawPm10 = pm10Arr[i] ?? null;
        const pm10 = rawPm10 !== null && Number.isFinite(rawPm10) && rawPm10 >= 0 ? rawPm10 : null;

        const rawAqi = aqiArr[i] ?? null;
        const usAqi = rawAqi !== null && Number.isFinite(rawAqi) && rawAqi >= 0 ? rawAqi : null;

        const rawNo2 = no2Arr[i] ?? null;
        const no2 = rawNo2 !== null && Number.isFinite(rawNo2) && rawNo2 >= 0 ? rawNo2 : null;

        hourly.push({
          time: times[i] ?? "",
          hourIndex: i,
          pm25,
          pm10,
          usAqi,
          no2,
        });
      }

      const completeness = validPm25Count / count;
      const currentPm25 = parsed.current?.pm2_5 ?? hourly[0]?.pm25 ?? null;
      const currentPm10 = parsed.current?.pm10 ?? hourly[0]?.pm10 ?? null;
      const currentAqi = parsed.current?.us_aqi ?? hourly[0]?.usAqi ?? null;

      return {
        location: {
          ...location,
          timezone: parsed.timezone ?? location.timezone,
        },
        fetchedAt: new Date().toISOString(),
        provenance: "live_modeled",
        reliability: completeness >= 0.8 ? "supported" : "limited_data",
        aqiStandard: "US_AQI",
        sourceAttribution: "Open-Meteo Air Quality API (CAMS Global Modeled Forecast, US AQI)",
        hourly,
        current: {
          pm25: currentPm25 !== null && currentPm25 >= 0 ? currentPm25 : null,
          pm10: currentPm10 !== null && currentPm10 >= 0 ? currentPm10 : null,
          usAqi: currentAqi !== null && currentAqi >= 0 ? currentAqi : null,
          time: parsed.current?.time ?? hourly[0]?.time ?? new Date().toISOString(),
        },
      };
    });

    return value;
  } catch (err) {
    // If stale cache exists, return it explicitly labeled as stale rather than silently fabricating
    if (existing) {
      return {
        ...existing.value,
        provenance: "stale",
        reliability: "limited_data",
      };
    }
    throw err;
  }
}

export function clearProviderCaches(): void {
  geocodeCache.clear();
  airQualityCache.clear();
}
