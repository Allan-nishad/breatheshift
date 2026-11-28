import { NextRequest, NextResponse } from "next/server";
import {
  AssistantRequestSchema,
  generateGroundedAssistantResponse,
} from "@/services/ai/gemini-assistant";
import { ProcessLocalRateLimiter } from "@/services/security/rate-limit";

const MAX_BODY_BYTES = 32 * 1024; // 32 KB
const assistantLimiter = new ProcessLocalRateLimiter(12, 60_000);

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "local-client";
}

export async function POST(req: NextRequest) {
  const rate = assistantLimiter.check(getClientKey(req));
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "AI assistant rate limit reached. Please wait before sending another question.",
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len) && len > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request body exceeds maximum allowed size (32 KB)." },
        { status: 413 }
      );
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return NextResponse.json({ error: "Unable to read request body." }, { status: 400 });
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Request body exceeds maximum allowed size (32 KB)." },
      { status: 413 }
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = AssistantRequestSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid assistant request payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const response = await generateGroundedAssistantResponse(parsed.data);
  return NextResponse.json(response);
}
