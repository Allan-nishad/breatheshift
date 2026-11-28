# BreatheShift

> **Don't just monitor the air. Redesign your day around it.**

BreatheShift is a constraint-aware urban air quality decision-support platform built for **Google for Developers × Hack2skill | PromptWars Virtual Challenge 6** (Urban Air Quality Assistant).

## Official Problem Statement & Chosen Vertical

- **Problem Statement:** Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution by suggesting low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to location and lifestyle, while clearly explaining the direct impact of choices.
- **Chosen Vertical:** Urban air quality, household environmental decision support, and sustainable community lifestyles (with primary focus on Indian urban winter smog and global Open-Meteo coverage).

## Core Innovations

1. **The Cleanest Feasible Day (Multi-Member Household Routine Optimizer):** A deterministic bounded beam-search scheduler (`src/domain/optimization/optimizer.ts`) that shifts flexible activities to lower-pollution hours or indoor/low-emission alternatives while strictly preserving fixed school/work commitments, durations, time windows, shared resources, dependencies, and budget limits.
2. **Activity-Weighted Exposure Intelligence (`src/domain/impact/exposure.ts`):** Integrates hourly PM2.5 across partial hours and cross-midnight intervals using configurable microenvironment (`Fmicro`) and exertion (`Factivity`) scenario assumptions, supporting measured indoor PM2.5 and never treating missing data as zero.
3. **Counterfactual Decision Lab (`src/components/simulator/DecisionLabView.tsx`):** Live local what-if simulator with an **Exposure-Emission Conflict Detector** (`src/domain/impact/emissions.ts`) that flags trade-offs (e.g., roadside walking cutting CO2e while increasing particulate exposure).
4. **Contextual Indoor Air Engine (`src/domain/indoor/engine.ts`):** Zero-cost/low-cost indoor recommendations and conditional ventilation window intelligence.
5. **Community Impact Multiplier & Printable Smog Day Card (`src/components/community/CommunityView.tsx`):** Quantifies hypothetical collective avoided trips/CO2e for RWAs and schools, paired with a print-ready, copyable Smog Day Card.
6. **Grounded Gemini Integration (`src/services/ai/gemini-assistant.ts`):** Server-side `@google/genai` structured explanation engine grounded strictly in deterministic outputs and a curated evidence registry (`src/domain/evidence/registry.ts`), with explicit non-AI deterministic fallback.

## Architecture

```mermaid
flowchart LR
  UI["Next.js App Router UI (7 Views)"] -->|"Local deterministic math"| Domain["Domain Engine (Exposure, Emissions, Optimizer, Indoor, Community)"]
  UI -->|"/api/geocode & /api/air-quality"| Providers["Open-Meteo HTTPS Providers + Bounded TTL Cache"]
  UI -->|"Explicit user click /api/assistant"| AI["Server-Side Gemini (@google/genai) + Schema & Evidence Validator"]
  AI -->|"Unavailable / Invalid"| Fallback["Non-AI Deterministic Fallback"]
```

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict + `noUncheckedIndexedAccess`), Tailwind CSS, Lucide Icons, lightweight accessible SVG charts + HTML tables.
- **Validation & AI:** Zod, `@google/genai` (server-side only).
- **Environmental Data:** Open-Meteo Air Quality API (US AQI explicitly labeled) & Open-Meteo Geocoding API, plus a reproducible Delhi Winter Smog demonstration fixture.
- **Testing:** Vitest, React Testing Library, Playwright, `@axe-core/playwright`.

## Local Setup & Environment Variables

```bash
npm ci
cp .env.example .env.local
# Set GEMINI_API_KEY and optional GEMINI_MODEL (default: gemini-2.5-flash) in .env.local
npm run dev
```

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Optional locally (required for live AI) | Server-side Google Gemini API key. Never expose via `NEXT_PUBLIC_`. |
| `GEMINI_MODEL` | Optional | Gemini model ID (defaults to `gemini-2.5-flash`). |

## Verification Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run audit:repo
npm run test:e2e
```

## Sample Scenario (Zero-Friction Evaluator Flow)

Open the app and click **Load Delhi Winter Smog Family Scenario** on the **Today** tab. It loads a 3-member household (working adult, school child, older adult) with shared family car constraints, fixed school/office commitments, and a reproducible winter smog PM2.5 curve.

## Deployment (Netlify Free — OpenNext Runtime)

BreatheShift is configured for **Netlify Free** using `netlify.toml` and Netlify's OpenNext-based Next.js runtime (`@netlify/plugin-nextjs`):
- **Build command:** `npm run build`
- **Publish directory:** `.next`
- **Node.js version:** `22`
- **Server-side environment variables:** Configure `GEMINI_API_KEY` and optional `GEMINI_MODEL` (`gemini-2.5-flash`) in Netlify Site Settings -> Environment Variables (never prefix secrets with `NEXT_PUBLIC_`).

## Actual Limitations

- Modeled exposure proxies use configurable scenario assumptions rather than personal dosimetry or street-level sensors.
- Open-Meteo CAMS forecasts are grid-resolution modeled data, labeled as **US AQI** (not Indian CPCB National AQI).
- Process-local rate limiting and in-memory TTL caching run per Netlify Function instance and do not enforce a global distributed limit across concurrent serverless invocations.
- Routine optimization uses bounded heuristic beam search (not guaranteed global optimality).
- Does not provide medical diagnosis or guarantee disease-risk reduction.
