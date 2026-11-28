import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { searchLocations } from "@/services/providers/open-meteo";
import { ProcessLocalRateLimiter } from "@/services/security/rate-limit";

const QuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
});

const geocodeLimiter = new ProcessLocalRateLimiter(30, 60_000);

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "local-client";
}

export async function GET(req: NextRequest) {
  const rate = geocodeLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many location search requests. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const parsed = QuerySchema.safeParse({
    q: req.nextUrl.searchParams.get("q") ?? "",
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Search query 'q' must be between 2 and 100 characters." },
      { status: 400 }
    );
  }

  try {
    const results = await searchLocations(parsed.data.q);
    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Geocoding service unavailable";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
