import type { NextRequest } from "next/server";

interface RateBucket {
  timestamps: number[];
}

/** Extracts the client identifier from proxy headers for process-local rate limiting. */
export function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "local-client";
}

/**
 * Process-local sliding-window rate limiter.
 * Limitation: In multi-instance serverless deployments (e.g. Vercel), each warm instance
 * maintains its own in-memory window; this does not enforce a global distributed limit.
 */
export class ProcessLocalRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();

  constructor(
    private readonly maxRequests = 12,
    private readonly windowMs = 60_000,
    private readonly maxClients = 500
  ) {}

  check(clientKey: string): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;

    if (this.buckets.size >= this.maxClients && !this.buckets.has(clientKey)) {
      const oldest = this.buckets.keys().next().value;
      if (oldest !== undefined) this.buckets.delete(oldest);
    }

    const bucket = this.buckets.get(clientKey) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= this.maxRequests) {
      const oldestInWindow = bucket.timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + this.windowMs - now) / 1000));
      this.buckets.set(clientKey, bucket);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    bucket.timestamps.push(now);
    this.buckets.set(clientKey, bucket);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}
