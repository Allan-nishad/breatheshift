import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as getGeocode } from "@/app/api/geocode/route";
import { GET as getAirQuality } from "@/app/api/air-quality/route";
import { POST as postAssistant } from "@/app/api/assistant/route";
import { clearProviderCaches } from "@/services/providers/open-meteo";

describe("API Route Integration Tests (Mocked Providers)", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.restoreAllMocks();
    clearProviderCaches();
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("rejects invalid geocode query with 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/geocode?q=a");
    const res = await getGeocode(req);
    expect(res.status).toBe(400);
  });

  it("rejects invalid air-quality coordinates with 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/air-quality?lat=999&lon=77");
    const res = await getAirQuality(req);
    expect(res.status).toBe(400);
  });

  it("handles upstream air-quality HTTP failure with 502 without fabricating synthetic data", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Upstream error", { status: 503 })
    );
    const req = new NextRequest(
      "http://localhost:3000/api/air-quality?lat=28.6&lon=77.2&name=Delhi&country=India"
    );
    const res = await getAirQuality(req);
    expect(res.status).toBe(502);
  });

  it("returns explicit non-AI deterministic fallback when GEMINI_API_KEY is missing", async () => {
    const body = {
      question: "Why did my morning walk move?",
      context: {
        locationName: "New Delhi",
        provenance: "synthetic_demo",
        currentPm25: 340,
        currentUsAqi: 390,
        budget: "low_cost",
        priority: "balanced",
        originalWeightedExposure: 1000,
        optimizedWeightedExposure: 500,
        originalEmissionsKg: 3.4,
        optimizedEmissionsKg: 2.1,
        additionalCostInr: 60,
        preservedFixedCount: 2,
        changes: [
          {
            activityTitle: "Morning Park Walk",
            memberName: "Ramesh",
            reason: "Moved to 14:00 to avoid peak morning smog.",
          },
        ],
        conflicts: [],
        indoorHighlights: ["Run kitchen exhaust"],
        availableEvidenceIds: ["WHO_AQG_2021", "EPA_INDOOR_AIR"],
      },
    };

    const req = new NextRequest("http://localhost:3000/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const res = await postAssistant(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { isAiGenerated: boolean; summary: string; evidenceIds: string[] };
    expect(data.isAiGenerated).toBe(false);
    expect(data.summary).toContain("New Delhi");
    expect(data.evidenceIds).toContain("WHO_AQG_2021");
  });

  it("rejects oversized (>32 KB) assistant payloads with 413", async () => {
    const huge = JSON.stringify({ question: "a".repeat(35000) });
    const req = new NextRequest("http://localhost:3000/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: huge,
    });
    const res = await postAssistant(req);
    expect(res.status).toBe(413);
  });

  it("enforces rate limiting with HTTP 429 and Retry-After header", async () => {
    const reqFactory = () =>
      new NextRequest("http://localhost:3000/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({ question: "short" }),
      });

    for (let i = 0; i < 12; i++) {
      await postAssistant(reqFactory());
    }
    const limited = await postAssistant(reqFactory());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
  });
});
