"use client";

import { useState } from "react";
import { Bot, Send, RotateCw } from "lucide-react";
import type { AirQualityForecast, HouseholdProfile } from "@/schemas/domain";
import type { OptimizationResult } from "@/domain/optimization/optimizer";
import type { AssistantResponsePayload } from "@/services/ai/gemini-assistant";
import { generateIndoorRecommendations } from "@/domain/indoor/engine";
import { EVIDENCE_REGISTRY } from "@/domain/evidence/registry";

interface AiAssistantViewProps {
  profile: HouseholdProfile;
  forecast: AirQualityForecast;
  optimization: OptimizationResult;
}

const SUGGESTED_QUESTIONS = [
  "Why did BreatheShift move these activities and keep school/work fixed?",
  "How can we lower exposure today without spending extra money?",
  "Explain the exposure vs. transport emissions trade-off for our commute.",
  "What are the main limitations of today's modeled numbers?",
];

export function AiAssistantView({ profile, forecast, optimization }: AiAssistantViewProps) {
  const [question, setQuestion] = useState(SUGGESTED_QUESTIONS[0]!);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<AssistantResponsePayload | null>(null);

  const askAssistant = async (qText: string) => {
    const trimmed = qText.trim();
    if (trimmed.length < 2) return;
    setIsLoading(true);
    setError(null);

    const indoor = generateIndoorRecommendations(profile.indoorContext, forecast);

    const payload = {
      question: trimmed,
      context: {
        locationName: forecast.location.name,
        provenance: forecast.provenance,
        currentPm25: forecast.current.pm25,
        currentUsAqi: forecast.current.usAqi,
        budget: profile.budget,
        priority: profile.priority,
        originalWeightedExposure: Number(
          optimization.originalExposure.activityWeightedProxyUgHm3.toFixed(2)
        ),
        optimizedWeightedExposure: Number(
          optimization.optimizedExposure.activityWeightedProxyUgHm3.toFixed(2)
        ),
        originalEmissionsKg: Number(
          optimization.originalEmissions.totalOperationalCo2eKg.toFixed(3)
        ),
        optimizedEmissionsKg: Number(
          optimization.optimizedEmissions.totalOperationalCo2eKg.toFixed(3)
        ),
        additionalCostInr: optimization.optimizedCostInr,
        preservedFixedCount: optimization.preservedFixedCount,
        changes: optimization.changes.slice(0, 10).map((c) => ({
          activityTitle: c.activityTitle,
          memberName: c.memberName,
          reason: c.reason,
        })),
        conflicts: optimization.conflicts.slice(0, 6).map((cf) => ({
          title: cf.title,
          description: cf.description,
        })),
        indoorHighlights: indoor.recommendations.slice(0, 5).map((r) => r.action),
        availableEvidenceIds: Object.keys(EVIDENCE_REGISTRY),
      },
    };

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as AssistantResponsePayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed with HTTP ${res.status}`);
      }
      setResponse(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach assistant endpoint");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askAssistant(question);
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="Grounded Gemini AI Assistant"
        className="rounded-lg border border-[#e2dfd7] bg-white p-4"
      >
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#1f2421]">
          <Bot className="h-4 w-4 text-[#1b4332]" aria-hidden="true" />
          Grounded Gemini Explanation Assistant
        </h2>
        <p className="mt-0.5 text-xs text-[#4a524d]">
          Gemini explains your deterministically optimized routine, trade-offs, and evidence
          sources. It never overrides hard constraints or invents measurements.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => {
                setQuestion(sq);
                void askAssistant(sq);
              }}
              className="rounded-full border border-[#e2dfd7] bg-[#f3f1ec] px-3 py-1 text-xs text-[#1f2421] hover:bg-[#e8e5dd]"
            >
              {sq}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="assistant-question-input" className="sr-only">
            Ask a question about your optimized routine
          </label>
          <input
            id="assistant-question-input"
            type="text"
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your routine, indoor air steps, or trade-offs..."
            className="flex-1 rounded-md border border-[#e2dfd7] bg-[#faf9f6] px-3 py-2 text-sm text-[#1f2421]"
          />
          <button
            type="submit"
            disabled={isLoading || question.trim().length < 2}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#1b4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {isLoading ? "Generating..." : "Ask Assistant"}
          </button>
        </form>

        {error && (
          <div
            className="mt-3 flex items-center justify-between rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900"
            role="alert"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void askAssistant(question)}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
            </button>
          </div>
        )}
      </section>

      {response && (
        <section
          aria-label="Assistant Response"
          aria-live="polite"
          className="rounded-lg border border-[#e2dfd7] bg-white p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#e2dfd7] pb-3">
            <span
              className={`rounded border px-2.5 py-0.5 text-xs font-semibold ${
                response.isAiGenerated
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-amber-300 bg-amber-50 text-amber-900"
              }`}
            >
              {response.isAiGenerated
                ? `Live Gemini AI (${response.modelUsed ?? "Gemini"})`
                : "Non-AI Deterministic Fallback"}
            </span>
            {response.fallbackReason && (
              <span className="text-xs text-[#4a524d]">{response.fallbackReason}</span>
            )}
          </div>

          <div className="space-y-4 text-sm text-[#1f2421]">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
                Summary
              </h3>
              <p className="mt-1">{response.summary}</p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
                Recommended Actions
              </h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                {response.actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
                Reasoning
              </h3>
              <p className="mt-1 text-xs text-[#4a524d]">{response.reasoning}</p>
            </div>

            {response.tradeOffs.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
                  Trade-Offs
                </h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#4a524d]">
                  {response.tradeOffs.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
                Limitations
              </h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#4a524d]">
                {response.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4a524d]">
                Verified Evidence References
              </h3>
              <div className="mt-1 flex flex-wrap gap-2">
                {response.evidenceIds.map((id) => {
                  const entry = EVIDENCE_REGISTRY[id];
                  if (!entry) return null;
                  return (
                    <a
                      key={id}
                      href={entry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded border border-[#e2dfd7] bg-[#f3f1ec] px-2.5 py-1 text-xs font-medium text-[#1b4332] underline"
                    >
                      {entry.organization} ({id})
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
