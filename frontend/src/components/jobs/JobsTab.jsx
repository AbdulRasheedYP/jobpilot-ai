import React from 'react';
import {
  Globe,
  ExternalLink,
  Check,
  CheckCircle2,
  XCircle,
  Sliders,
  Bot,
  SearchX,
  Play,
  ShieldCheck,
  Filter,
} from 'lucide-react';

export default function JobsTab({
  jobs,
  loading,
  handleMarkApplied,
  hasEverRun,
  setActiveTab,
  validatedOnly,
  onToggleValidatedOnly,
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between mb-6 gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Step-by-Step Validated Real Jobs</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Every job listed here is validated sequentially against your Search Fields, Candidate Profile, CV Skills, and Verified Official Link.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleValidatedOnly(!validatedOnly)}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border flex items-center gap-1.5 cursor-pointer transition-all ${
              validatedOnly
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
            title="Toggle between strictly validated matches and all evaluated jobs"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{validatedOnly ? 'Validated Matches Only' : 'Showing All Evaluated'}</span>
          </button>

          <button
            onClick={() => setActiveTab('agent')}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Search Criteria</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading validated matches...</div>
        ) : jobs.length > 0 ? (
          jobs.map((job) => {
            const fitScore = job.match_score !== undefined && job.match_score !== null ? job.match_score : null;
            const reasons = job.decision_reasons || [];
            const matchedSkillsList = job.matched_skills || [];
            const validationSteps = Array.isArray(job.validation_steps) ? job.validation_steps : [];
            const applyUrl = job.application_url || job.canonical_url;

            return (
              <div
                key={job.id}
                className="p-5 rounded-xl border border-slate-200 hover:shadow-md transition-all flex flex-col gap-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-base">{job.title}</h3>
                      {job.is_remote && (
                        <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                          Remote
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <Globe className="w-3 h-3 text-emerald-600" />
                        <span>{job.source_name || 'Verified Feed'}</span>
                      </span>
                      {job.eligibility_passed === false && (
                        <span className="text-[10px] font-bold bg-rose-50 text-rose-700 px-2 py-0.5 rounded-full border border-rose-200">
                          Filtered Out
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-2.5">
                      <span className="font-semibold text-slate-800">{job.company_name}</span>
                      <span>•</span>
                      <span>{job.location || 'Remote'}</span>
                      {job.posted_at && (
                        <>
                          <span>•</span>
                          <span className="text-slate-500">
                            Posted {new Date(job.posted_at).toLocaleDateString()}
                          </span>
                        </>
                      )}
                      {job.salary_max && (
                        <>
                          <span>•</span>
                          <span className="font-semibold text-slate-700">
                            {job.salary_min ? `${job.salary_min}–${job.salary_max}` : `Up to ${job.salary_max}`} {job.currency || ''}
                          </span>
                        </>
                      )}
                    </p>

                    {/* Step-by-Step Validation Pipeline Chips */}
                    {validationSteps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {validationSteps.map((step) => {
                          const passed = step.status === 'PASS';
                          return (
                            <span
                              key={step.key || step.step}
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                                passed
                                  ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {passed ? (
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <XCircle className="w-3 h-3 text-rose-500" />
                              )}
                              <span>
                                Step {step.step}: {step.label}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {reasons && reasons.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-semibold text-slate-700 mb-1">Validation Rationale:</p>
                        <ul className="text-xs text-slate-600 list-disc list-inside space-y-0.5">
                          {reasons.slice(0, 3).map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {job.skills_required &&
                        job.skills_required.map((s) => {
                          const isMatched = matchedSkillsList.some(
                            (ms) => ms.toLowerCase() === s.toLowerCase()
                          );
                          return (
                            <span
                              key={s}
                              className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                                isMatched
                                  ? 'bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {s} {isMatched ? '✓' : ''}
                            </span>
                          );
                        })}
                    </div>
                  </div>

                  <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-3 border-t md:border-t-0 pt-3 md:pt-0 shrink-0">
                    <div className="text-right">
                      <div
                        className={`text-2xl font-black ${
                          fitScore && fitScore >= 80
                            ? 'text-emerald-600'
                            : fitScore && fitScore >= 60
                            ? 'text-blue-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {fitScore !== null && fitScore > 0 ? `${Math.round(fitScore)}%` : '—'}
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">CV Match Score</span>
                    </div>

                    <div className="flex flex-col sm:flex-row md:flex-col items-stretch gap-2">
                      {applyUrl && (
                        <a
                          href={applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm"
                          title="Open verified company job page to apply directly"
                        >
                          <span>Apply on Official Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {job.is_applied ? (
                        <span className="py-2 px-3 bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-xs rounded-lg flex items-center justify-center gap-1">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Tracked as Applied</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMarkApplied(job.id)}
                          className="py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          title="Mark this job as applied in your personal tracker after submitting on the company site"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                          <span>I Applied (Track)</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        ) : !hasEverRun ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center border-2 border-dashed border-slate-200 rounded-xl">
            <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mb-5 border border-emerald-100">
              <Bot className="w-8 h-8 text-emerald-600" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">Run Validated Job Search</h3>
            <p className="text-sm text-slate-500 max-w-md mb-4 leading-relaxed">
              Complete your CV & Profile, set your Search Criteria, and run validation to list only real matching jobs with verified links.
            </p>
            <button
              onClick={() => setActiveTab('agent')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Configure Search & Run Validation
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center border-2 border-dashed border-slate-200 rounded-xl">
            <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mb-5 border border-amber-100">
              <SearchX className="w-8 h-8 text-amber-500" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">No Validated Matches Met All Rules</h3>
            <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
              Live jobs were scanned, but none passed all 3 validation layers at your current threshold. Try lowering your minimum score or broadening locations/roles, or click &quot;Validated Matches Only&quot; above to inspect filtered jobs.
            </p>
            <button
              onClick={() => setActiveTab('agent')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Sliders className="w-4 h-4" />
              Adjust Search Criteria
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
