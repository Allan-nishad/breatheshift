"use client";

import { EVIDENCE_REGISTRY } from "@/domain/evidence/registry";
import {
  DEFAULT_ACTIVITY_FACTORS,
  DEFAULT_MICROENVIRONMENT_FACTORS,
} from "@/domain/impact/exposure";
import { OPERATIONAL_EMISSION_FACTORS_KG_PER_KM } from "@/domain/impact/emissions";

export function MethodologyView({ onResetLocalData }: { onResetLocalData: () => void }) {
  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#e2dfd7] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1f2421]">
          Scientific Methodology &amp; Deterministic Assumptions
        </h2>
        <p className="mt-1 text-xs text-[#4a524d]">
          BreatheShift separates deterministic environmental math and constraint-aware optimization
          from Generative AI explanations.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded border border-[#e2dfd7] bg-[#faf9f6] p-3 text-xs">
            <h3 className="font-semibold text-[#1f2421]">Exposure Proxy Formulas</h3>
            <p className="mt-1 font-mono text-[11px]">
              E = Σ(C × Δt) &nbsp;|&nbsp; W = Σ(C × Fmicro × Factivity × Δt)
            </p>
            <p className="mt-1 text-[#4a524d]">
              Integrated slice-by-slice across hourly PM2.5 intervals (handling partial hours and
              cross-midnight activities). Missing hours are never treated as zero. When measured
              indoor PM2.5 is supplied, it replaces outdoor infiltration estimates for indoor
              periods.
            </p>
          </div>

          <div className="rounded border border-[#e2dfd7] bg-[#faf9f6] p-3 text-xs">
            <h3 className="font-semibold text-[#1f2421]">Multi-Objective Routine Optimizer</h3>
            <p className="mt-1 font-mono text-[11px]">
              Score = wE·(W/Wref) + wC·(CO2e/Cref) + wD·(Δt/180) + wB·(Cost/Bref)
            </p>
            <p className="mt-1 text-[#4a524d]">
              Bounded discrete-slot beam search (30-min slots, beam width 8, max 250 iterations).
              Preserves fixed commitments, durations, time windows, per-person non-overlap,
              shared-resource capacity, dependencies, and budget limits.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3 text-xs">
          <div className="rounded border border-[#e2dfd7] p-3">
            <h4 className="font-semibold text-[#1f2421]">Microenvironment Factors (Fmicro)</h4>
            <ul className="mt-1 space-y-0.5 text-[#4a524d]">
              {Object.entries(DEFAULT_MICROENVIRONMENT_FACTORS).map(([k, v]) => (
                <li key={k}>
                  {k}: <strong>{v}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded border border-[#e2dfd7] p-3">
            <h4 className="font-semibold text-[#1f2421]">Exertion Factors (Factivity)</h4>
            <ul className="mt-1 space-y-0.5 text-[#4a524d]">
              {Object.entries(DEFAULT_ACTIVITY_FACTORS).map(([k, v]) => (
                <li key={k}>
                  {k}: <strong>{v}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded border border-[#e2dfd7] p-3">
            <h4 className="font-semibold text-[#1f2421]">Operational CO2e (kg/km)</h4>
            <ul className="mt-1 space-y-0.5 text-[#4a524d]">
              {Object.entries(OPERATIONAL_EMISSION_FACTORS_KG_PER_KM).map(([k, v]) => (
                <li key={k}>
                  {k}: <strong>{v}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Evidence Registry */}
      <section className="rounded-lg border border-[#e2dfd7] bg-white p-5">
        <h3 className="text-sm font-semibold text-[#1f2421]">Curated Evidence Registry</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f3f1ec] text-[#1f2421]">
              <tr>
                <th className="px-3 py-2 font-semibold">ID</th>
                <th className="px-3 py-2 font-semibold">Organization</th>
                <th className="px-3 py-2 font-semibold">Supported Claim</th>
                <th className="px-3 py-2 font-semibold">Limitation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2dfd7]">
              {Object.values(EVIDENCE_REGISTRY).map((ev) => (
                <tr key={ev.id}>
                  <td className="px-3 py-2 font-mono font-medium text-[#1b4332]">
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {ev.id}
                    </a>
                  </td>
                  <td className="px-3 py-2">{ev.organization}</td>
                  <td className="px-3 py-2 text-[#4a524d]">{ev.supportedClaim}</td>
                  <td className="px-3 py-2 text-[#4a524d]">{ev.limitation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Privacy & Local Data Reset */}
      <section className="rounded-lg border border-[#e2dfd7] bg-white p-5 text-xs">
        <h3 className="text-sm font-semibold text-[#1f2421]">
          Privacy &amp; Local Preferences
        </h3>
        <p className="mt-1 text-[#4a524d]">
          BreatheShift does not store household profiles on a server database. Only non-sensitive UI
          preferences are optionally saved in your browser&apos;s localStorage. When you click
          &ldquo;Ask Assistant&rdquo;, only your question and anonymized routine metrics are sent to
          the server-side Gemini API.
        </p>
        <button
          type="button"
          onClick={onResetLocalData}
          className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-1.5 font-medium text-red-900 hover:bg-red-100"
        >
          Reset Local Data &amp; Restore Default Scenario
        </button>
      </section>
    </div>
  );
}
