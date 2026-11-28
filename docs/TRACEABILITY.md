# Traceability Matrix

## Official Evaluation Parameters

| Parameter | Implemented Feature | Source File(s) | Test File(s) | Verification | Known Limitation |
|---|---|---|---|---|---|
| **Code Quality** | Strict TS (`noUncheckedIndexedAccess`), modular domain/services/UI | `tsconfig.json`, `src/domain/**`, `src/services/**` | `tests/unit/*.test.ts` | `npm run typecheck`, `npm run lint` | Heuristic beam search (not global optimum) |
| **Security** | Server-side Gemini key, Zod validation, 32KB limit, rate limiter, CSP | `next.config.ts`, `src/app/api/**`, `src/services/security/rate-limit.ts` | `tests/integration/api-routes.test.ts` | Vitest integration suite | Process-local rate limit in serverless |
| **Efficiency** | Bounded beam search, TTL cache + deduplication, debounced search | `src/domain/optimization/optimizer.ts`, `src/services/cache/ttl-cache.ts` | `tests/unit/optimizer-invariants.test.ts` | Measured <200ms optimizer runtime | In-memory cache per server instance |
| **Testing** | Unit, invariant, mocked integration, Playwright E2E + axe | `tests/unit/**`, `tests/integration/**`, `tests/e2e/**` | Same | `npm run test`, `npm run test:e2e` | Live Gemini/Open-Meteo require separate smoke test |
| **Accessibility** | Skip link, semantic landmarks, labels, HTML chart table, axe | `src/app/layout.tsx`, `src/components/**` | `tests/e2e/core-workflow.spec.ts` | `@axe-core/playwright` | Automated axe does not replace full screen-reader audit |
| **Problem Statement** | Cleanest Feasible Day, indoor hacks, community, Gemini explainer | `src/components/**`, `src/domain/**`, `src/services/ai/**` | All suites | End-to-end workflow | Scenario assumptions, not clinical dosimetry |

## Problem Statement Clause Mapping

| Clause | Feature | Source File |
|---|---|---|
| GenAI-powered assistant | Grounded Gemini structured explainer + fallback | `src/services/ai/gemini-assistant.ts` |
| Families & Communities | Multi-member household routine + Community Impact Multiplier | `src/domain/household/presets.ts`, `src/domain/community/calculator.ts` |
| Severe winter smog & urban air pollution | Reproducible Delhi winter smog fixture + live Open-Meteo | `src/domain/air-quality/demo-fixture.ts`, `src/services/providers/open-meteo.ts` |
| Low-emission routines & sustainable alternatives | Multi-objective optimizer + travel/indoor alternatives | `src/domain/optimization/optimizer.ts` |
| Indoor air quality guidance | Contextual Indoor Air Engine + ventilation window | `src/domain/indoor/engine.ts` |
| Location & lifestyle personalization | Open-Meteo geocoding + budget/priority/member constraints | `src/app/api/geocode/route.ts`, `src/components/planner/DailyPlannerView.tsx` |
| Direct impact explanation | Before/after metrics, conflict detector, Gemini + Smog Day Card | `src/components/simulator/DecisionLabView.tsx`, `src/components/community/CommunityView.tsx` |
