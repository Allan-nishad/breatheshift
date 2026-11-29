import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BoundedTtlCache } from "@/services/cache/ttl-cache";
import {
  clearProviderCaches,
  fetchAirQualityForecast,
  searchLocations,
} from "@/services/providers/open-meteo";
import { generateGroundedAssistantResponse } from "@/services/ai/gemini-assistant";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: class {
      models = {
        generateContent: mockGenerateContent,
      };
    },
    Type: {
      OBJECT: "OBJECT",
      STRING: "STRING",
      ARRAY: "ARRAY",
    },
  };
});

describe("BoundedTtlCache, Open-Meteo Providers, and Gemini Cascade", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockGenerateContent.mockReset();
    clearProviderCaches();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("evicts oldest cache entries when maxEntries is exceeded and marks expired entries stale", async () => {
    const cache = new BoundedTtlCache<string>(2, 50);
    cache.set("a", "1", 50);
    cache.set("b", "2", 50);
    cache.set("c", "3", 50);

    expect(cache.size()).toBe(2);
    expect(cache.get("a")).toBeNull();
    expect(cache.get("b")?.value).toBe("2");

    await new Promise((r) => setTimeout(r, 70));
    expect(cache.get("b")?.isStale).toBe(true);
  });

  it("deduplicates concurrent in-flight getOrFetch requests", async () => {
    const cache = new BoundedTtlCache<number>(10, 1000);
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return 42;
    };

    const [r1, r2] = await Promise.all([
      cache.getOrFetch("key", fetcher),
      cache.getOrFetch("key", fetcher),
    ]);

    expect(calls).toBe(1);
    expect(r1.value).toBe(42);
    expect(r2.value).toBe(42);
  });

  it("searchLocations validates Open-Meteo geocoding responses and caches results", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 1261481,
              name: "New Delhi",
              latitude: 28.6139,
              longitude: 77.209,
              country: "India",
              admin1: "Delhi",
              timezone: "Asia/Kolkata",
            },
          ],
        }),
        { status: 200 }
      )
    );

    const first = await searchLocations("New Delhi");
    const second = await searchLocations("new delhi");
    expect(first).toHaveLength(1);
    expect(first[0]?.name).toBe("New Delhi");
    expect(second).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("fetchAirQualityForecast preserves null pollutant hours and marks cached responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          latitude: 28.61,
          longitude: 77.21,
          timezone: "Asia/Kolkata",
          current: { time: "2026-11-29T10:00", pm2_5: 180, pm10: 250, us_aqi: 230 },
          hourly: {
            time: ["2026-11-29T10:00", "2026-11-29T11:00"],
            pm2_5: [180, null],
            pm10: [250, null],
            us_aqi: [230, null],
          },
        }),
        { status: 200 }
      )
    );

    const loc = {
      name: "New Delhi",
      country: "India",
      latitude: 28.6139,
      longitude: 77.209,
      timezone: "Asia/Kolkata",
    };

    const live = await fetchAirQualityForecast(loc);
    expect(live.provenance).toBe("live_modeled");
    expect(live.reliability).toBe("limited_data"); // 1/2 hours valid -> 50% < 80%
    expect(live.hourly[1]?.pm25).toBeNull();

    const cached = await fetchAirQualityForecast(loc);
    expect(cached.provenance).toBe("cached");
  });

  it("cascades Gemini models on failure, strips markdown fences, and filters unknown evidence IDs", async () => {
    process.env.GEMINI_API_KEY = "test-key-not-real";
    process.env.GEMINI_MODEL = "gemini-3.8-flash";

    mockGenerateContent
      .mockRejectedValueOnce(new Error("404 model not found"))
      .mockResolvedValueOnce({
        text: "```json\n" +
          JSON.stringify({
            summary: "Shifted morning walk to 14:00.",
            actions: ["Move walk to 14:00"],
            reasoning: "Midday PM2.5 is lower.",
            tradeOffs: ["None"],
            limitations: ["Scenario model"],
            evidenceIds: ["WHO_AQG_2021", "FAKE_HALLUCINATED_ID"],
            followUpSuggestions: ["How to reduce indoor PM2.5?"],
          }) +
          "\n```",
      });

    const res = await generateGroundedAssistantResponse({
      question: "Why did my walk move?",
      context: {
        locationName: "New Delhi",
        provenance: "synthetic_demo",
        currentPm25: 340,
        currentUsAqi: 372,
        budget: "low_cost",
        priority: "balanced",
        originalWeightedExposure: 2400,
        optimizedWeightedExposure: 1506,
        originalEmissionsKg: 3.42,
        optimizedEmissionsKg: 1.0,
        additionalCostInr: 60,
        preservedFixedCount: 2,
        changes: [],
        conflicts: [],
        indoorHighlights: [],
        availableEvidenceIds: ["WHO_AQG_2021", "EPA_INDOOR_AIR"],
      },
    });

    expect(res.isAiGenerated).toBe(true);
    expect(res.modelUsed).toBe("gemini-2.5-flash");
    expect(res.evidenceIds).toEqual(["WHO_AQG_2021"]);
  });
});
