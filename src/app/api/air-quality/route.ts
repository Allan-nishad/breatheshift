import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchAirQualityForecast } from "@/services/providers/open-meteo";
import { ProcessLocalRateLimiter } from "@/services/security/rate-limit";

const AirQualityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120).default("Selected Location"),
  country: z.string().trim().min(1).max(80).default("Unknown"),
  timezone: z.string().trim().min(1).max(80).default("auto"),
});

const airQualityLimiter = new ProcessLocalRateLimiter(30, 60_000);

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "local-client";
}

export async function GET(req: NextRequest) {
  const rate = airQualityLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for air quality requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const params = req.nextUrl.searchParams;
  const parsed = AirQualityQuerySchema.safeParse({
    lat: params.get("lat"),
    lon: params.get("lon"),
    name: params.get("name") ?? undefined,
    country: params.get("country") ?? undefined,
    timezone: params.get("timezone") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid coordinates or location parameters.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const forecast = await fetchAirQualityForecast({
      name: parsed.data.name,
      country: parsed.data.country,
      latitude: parsed.data.lat,
      longitude: parsed.data.lon,
      timezone: parsed.data.timezone,
    });
    return NextResponse.json({ forecast });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Air quality provider unavailable";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
