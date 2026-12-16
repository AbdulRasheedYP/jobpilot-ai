import React, { useState, useMemo } from 'react';
import {
  Bookmark,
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
  Search,
  RefreshCw,
  Lock,
  Sparkles,
} from 'lucide-react';
import { JobsListSkeleton } from '../layout/Skeletons';

export default function JobsTab({
  jobs,
  loading,
  initialLoading,
  markingJobId,
  bookmarkingJobId,
  handleMarkApplied,
  handleToggleBookmark,
  hasEverRun,
  setActiveTab,
  validatedOnly,
  onToggleValidatedOnly,
  lockedJobsCount = 0,
  onOpenUpgrade,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [remoteFilter, setRemoteFilter] = useState('all'); // 'all' | 'remote'
  const [hideApplied, setHideApplied] = useState(false);
  const [strongOnly, setStrongOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('score'); // 'score' | 'date'

  const filteredJobs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = (jobs || []).filter((job) => {
      if (remoteFilter === 'remote' && !job.is_remote) return false;
      if (hideApplied && job.is_applied) return false;
      if (strongOnly && (job.match_score || 0) < 80) return false;
      if (savedOnly && !job.is_saved) return false;
      if (q) {
        const hay = `${job.title || ''} ${job.company_name || ''} ${job.location || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date') {
        const ta = a.posted_at ? new Date(a.posted_at).getTime() : 0;
        const tb = b.posted_at ? new Date(b.posted_at).getTime() : 0;
        return tb - ta;
      }
      return (b.match_score || 0) - (a.match_score || 0);
    });
  }, [jobs, searchTerm, remoteFilter, hideApplied, strongOnly, savedOnly, sortBy]);

  return (
    <div className="bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#24195D] shrink-0" />
            <span>Step 4: Validated Real Jobs ({filteredJobs.length})</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pre-screened against your Search Fields, Profile Eligibility, CV Skills, and Verified Official Links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleValidatedOnly(!validatedOnly)}
            className={`flex-1 sm:flex-none justify-center px-3 py-2 text-xs font-semibold rounded-xl border flex items-center gap-1.5 cursor-pointer transition-all ${
              validatedOnly
                ? 'bg-[#E7E6ED] border-[#C4C7D8] text-[#1F1952]'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
            title="Toggle between strictly validated matches and all evaluated jobs"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{validatedOnly ? 'Validated Only' : 'All Evaluated'}</span>
          </button>

          <button
            onClick={() => setActiveTab('agent')}
            className="flex-1 sm:flex-none justify-center px-3.5 py-2 bg-[#24195D] hover:bg-[#1F1952] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Refine Search</span>
          </button>
        </div>
      </div>

      {/* Quick Filter Toolbar (shown when jobs exist) */}
      {jobs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#F2F3F7] border border-[#D6D5E3]/80">
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter results by title, company, or city..."
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-[#D6D5E3] rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#24195D]"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setRemoteFilter(remoteFilter === 'remote' ? 'all' : 'remote')}
              className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-all ${
                remoteFilter === 'remote'
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : 'bg-white border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
              }`}
            >
              Remote Only
            </button>
            <button
              type="button"
              onClick={() => setStrongOnly(!strongOnly)}
              className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-all ${
                strongOnly
                  ? 'bg-[#E7E6ED] border-[#C4C7D8] text-[#24195D]'
                  : 'bg-white border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
              }`}
            >
              80%+ Strong Fit
            </button>
            <button
              type="button"
              onClick={() => setSavedOnly(!savedOnly)}
              className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-all inline-flex items-center gap-1 ${
                savedOnly
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-white border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Bookmark className={`w-3 h-3 ${savedOnly ? 'fill-amber-500 text-amber-600' : ''}`} />
              <span>Saved</span>
            </button>
            <button
              type="button"
              onClick={() => setHideApplied(!hideApplied)}
              className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-all ${
                hideApplied
                  ? 'bg-[#E7E6ED] border-[#C4C7D8] text-[#24195D]'
                  : 'bg-white border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
              }`}
            >
              Hide Applied
            </button>
            <button
              type="button"
              onClick={() => setSortBy(sortBy === 'score' ? 'date' : 'score')}
              className="px-3 py-1.5 rounded-lg border border-[#D6D5E3] bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer transition-all"
              title="Toggle job sort order"
            >
              Sort: {sortBy === 'score' ? 'Best Match' : 'Newest'}
            </button>
          </div>
        </div>
      )}

      {/* Results List */}
      <div className="space-y-4">
        {initialLoading || loading ? (
          <JobsListSkeleton count={4} />
        ) : filteredJobs.length > 0 ? (
          filteredJobs.map((job) => {
            const fitScore = job.match_score !== undefined && job.match_score !== null ? job.match_score : null;
            const reasons = job.decision_reasons || [];
            const matchedSkillsList = job.matched_skills || [];
            const validationSteps = Array.isArray(job.validation_steps) ? job.validation_steps : [];
            const applyUrl = job.application_url || job.canonical_url;

            return (
              <div
                key={job.id}
                className="p-5 rounded-xl border border-[#D6D5E3] hover:border-[#A8A4C6] hover:shadow-md transition-all flex flex-col gap-4"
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
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#E7E6ED] text-[#24195D] px-2.5 py-0.5 rounded-full border border-[#C4C7D8]">
                        <Globe className="w-3 h-3 text-[#24195D]" />
                        <span>{job.source_name || 'Verified Feed'}</span>
                      </span>
                      {job.eligibility_passed === false && (
                        <span className="text-[10px] font-bold bg-rose-50 text-rose-700 px-2 py-0.5 rounded-full border border-rose-200">
                          Filtered Out
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-2.5">
                      <span
                        className={`font-semibold text-slate-800 ${
                          job.is_locked ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {job.company_name}
                      </span>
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

                    {validationSteps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {validationSteps.map((step) => {
                          const passed = step.status === 'PASS';
                          return (
                            <span
                              key={step.key || step.step}
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                                passed
                                  ? 'bg-[#E7E6ED]/70 text-[#1F1952] border-[#C4C7D8]'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {passed ? (
                                <CheckCircle2 className="w-3 h-3 text-[#24195D]" />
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

                    {reasons.length > 0 && (
                      <ul className="mt-2.5 text-xs text-slate-600 list-disc list-inside space-y-0.5">
                        {reasons.slice(0, 2).map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    )}

                    {job.skills_required && job.skills_required.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {job.skills_required.map((s) => {
                          const isMatched = matchedSkillsList.some(
                            (ms) => ms.toLowerCase() === s.toLowerCase()
                          );
                          return (
                            <span
                              key={s}
                              className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                                isMatched
                                  ? 'bg-[#E7E6ED] text-[#1F1952] font-semibold border border-[#C4C7D8]'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {s} {isMatched ? '✓' : ''}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end justify-between md:justify-center gap-3 border-t md:border-t-0 pt-3 md:pt-0 shrink-0">
                    <div className="flex sm:block items-baseline justify-between md:text-right">
                      <div
                        className={`text-2xl font-black ${
                          fitScore && fitScore >= 80
                            ? 'text-[#24195D]'
                            : fitScore && fitScore >= 60
                            ? 'text-blue-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {fitScore !== null && fitScore > 0 ? `${Math.round(fitScore)}%` : '—'}
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">CV Match Score</span>
                    </div>

                    <div className="flex flex-col sm:flex-row md:flex-col items-stretch gap-2 w-full sm:w-auto">
                      {job.is_locked ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenUpgrade?.(
                              `Unlock ${lockedJobsCount > 0 ? `${lockedJobsCount} more` : 'all'} high-match employers & direct apply links.`
                            )
                          }
                          className="py-2.5 px-4 bg-[#24195D] hover:bg-[#1F1952] text-white font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Unlock Employer &amp; Apply</span>
                        </button>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5">
                            {applyUrl && (
                              <a
                                href={applyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 py-2 px-4 bg-[#24195D] hover:bg-[#1F1952] text-white font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm"
                                title="Open verified company job page to apply directly"
                              >
                                <span>Apply on Official Link</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {handleToggleBookmark && (
                              <button
                                type="button"
                                disabled={bookmarkingJobId === job.id}
                                onClick={() => handleToggleBookmark(job.id)}
                                className={`p-2 rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                                  job.is_saved
                                    ? 'bg-amber-50 border-amber-200 text-amber-600'
                                    : 'bg-white border-[#D6D5E3] text-slate-400 hover:text-amber-600 hover:border-amber-200'
                                }`}
                                title={job.is_saved ? 'Remove bookmark' : 'Save job bookmark'}
                              >
                                {bookmarkingJobId === job.id ? (
                                  <RefreshCw className="w-4 h-4 animate-spin text-amber-600" />
                                ) : (
                                  <Bookmark className={`w-4 h-4 ${job.is_saved ? 'fill-amber-500' : ''}`} />
                                )}
                              </button>
                            )}
                          </div>

                          {job.is_applied ? (
                            <span className="py-2 px-3 bg-[#E7E6ED] text-[#1F1952] border border-[#C4C7D8] font-semibold text-xs rounded-lg flex items-center justify-center gap-1">
                              <Check className="w-3.5 h-3.5 text-[#24195D]" />
                              <span>Tracked as Applied</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={markingJobId === job.id}
                              onClick={() => handleMarkApplied(job.id)}
                              className="py-2 px-3 bg-white hover:bg-[#F2F3F7] disabled:opacity-60 text-slate-700 border border-[#D6D5E3] font-medium text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                              title="Mark this job as applied after submitting on the company site"
                            >
                              {markingJobId === job.id ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#24195D]" />
                                  <span>Tracking...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                                  <span>I Applied (Track)</span>
                                </>
                              )}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        ) : jobs.length > 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-[#D6D5E3] rounded-xl space-y-2">
            <p>No jobs match your quick filter above.</p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setRemoteFilter('all');
                setHideApplied(false);
                setStrongOnly(false);
                setSavedOnly(false);
              }}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
            >
              Reset Quick Filters
            </button>
          </div>
        ) : !hasEverRun ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center border-2 border-dashed border-[#D6D5E3] rounded-xl">
            <div className="w-16 h-16 bg-[#E7E6ED] rounded-2xl flex items-center justify-center mb-5 border border-[#D6D5E3]">
              <Bot className="w-8 h-8 text-[#24195D]" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">Run Validated Job Search</h3>
            <p className="text-sm text-slate-500 max-w-md mb-4 leading-relaxed">
              Complete your CV &amp; Profile, set your Search Criteria, and run validation to list only real matching jobs with verified links.
            </p>
            <button
              onClick={() => setActiveTab('agent')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#24195D] hover:bg-[#1F1952] text-white text-sm font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Configure Search &amp; Run Validation</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center border-2 border-dashed border-[#D6D5E3] rounded-xl">
            <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mb-5 border border-amber-100">
              <SearchX className="w-8 h-8 text-amber-500" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">No Validated Matches Met All Rules</h3>
            <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
              Live jobs were scanned, but none passed all 3 validation layers at your current threshold. Try lowering your minimum score or broadening locations/roles.
            </p>
            <button
              onClick={() => setActiveTab('agent')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Sliders className="w-4 h-4" />
              <span>Adjust Search Criteria</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
