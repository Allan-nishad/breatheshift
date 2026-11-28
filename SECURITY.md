# Security Policy & Implemented Controls

## Threat Model

BreatheShift processes household routine preferences and environmental queries without user accounts or server-side persistence. Primary security risks include:
1. Exposure of `GEMINI_API_KEY` to client bundles or Git history.
2. Abuse or cost exhaustion of `/api/assistant` and `/api/air-quality` endpoints.
3. Prompt injection or hallucinated evidence citations from user input or LLM output.
4. Oversized payloads or malformed external API responses causing crashes or XSS.

## Implemented Controls

- **Credential Protection:** `GEMINI_API_KEY` and `GEMINI_MODEL` are read strictly in server-side route handlers (`src/services/ai/gemini-assistant.ts`). No `NEXT_PUBLIC_` secret variables exist. `.env*` is gitignored.
- **Input & Payload Validation:** All API inputs (`/api/geocode`, `/api/air-quality`, `/api/assistant`) are validated with Zod schemas (`src/schemas/domain.ts`, `src/services/ai/gemini-assistant.ts`). `/api/assistant` enforces a 32 KB maximum request body size (`HTTP 413`).
- **Rate Limiting:** `ProcessLocalRateLimiter` (`src/services/security/rate-limit.ts`) bounds requests per client IP and returns `HTTP 429` with `Retry-After`.
- **External Request Safety:** Fixed HTTPS destinations (`geocoding-api.open-meteo.com`, `air-quality-api.open-meteo.com`), `redirect: "error"`, 8-second explicit timeouts, and Zod validation of upstream JSON. No arbitrary URL fetching.
- **AI Output Guardrails:** Gemini uses structured JSON output, strict system instructions, and server-side filtering of `evidenceIds` against `EVIDENCE_REGISTRY`. AI never modifies schedules or overrides deterministic metrics.
- **Security Headers:** Configured in `next.config.ts` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Content-Security-Policy`).
- **Privacy:** Zero server-side storage of household profiles. Only non-sensitive UI preferences (`priority`, `budget`) are stored in `localStorage`, with a one-click reset in Methodology.

## Known Limitations

- Rate limiting is **process-local in-memory**; in multi-instance serverless deployments (such as Netlify Functions), each warm instance maintains its own sliding window rather than a globally shared Redis counter.
- `unsafe-inline` is permitted in CSP `script-src`/`style-src` for Next.js App Router compatibility.
