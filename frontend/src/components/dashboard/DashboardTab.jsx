import React from 'react';
import {
  Activity,
  Sliders,
  Building,
  MapPin,
  ExternalLink,
  SearchX,
  Play,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Upload,
  Briefcase,
  Sparkles,
  Zap,
} from 'lucide-react';
import { DashboardSkeleton } from '../layout/Skeletons';

export default function DashboardTab({
  kpis,
  jobs,
  setActiveTab,
  hasEverRun,
  initialLoading,
  stepStatus = {},
  skillsCount = 0,
}) {
  if (initialLoading) {
    return <DashboardSkeleton />;
  }

  const topJobs = jobs.slice(0, 6);

  const workflowSteps = [
    {
      num: 1,
      title: 'Start here: Upload your CV',
      subtitle: 'Drop your PDF or DOCX resume. JobPilot extracts your skills & experience automatically.',
      shortLabel: '1. Upload CV',
      done: Boolean(stepStatus.hasCv),
      cta: 'Upload CV Now',
      tab: 'profile',
      icon: Upload,
    },
    {
      num: 2,
      title: 'Step 2: Choose Target Roles & Location',
      subtitle: 'Tell JobPilot which job titles, countries, and remote/onsite modes to scan.',
      shortLabel: '2. Search Rules',
      done: Boolean(stepStatus.hasSearch),
      cta: 'Set Search Rules',
      tab: 'agent',
      icon: Sliders,
    },
    {
      num: 3,
      title: 'Final Step: Run Live Job Validation',
      subtitle: 'Watch real openings get checked and matched directly against your CV.',
      shortLabel: '3. Find Jobs',
      done: Boolean(hasEverRun && jobs.length > 0),
      cta: 'Run Job Agent',
      tab: 'execution',
      icon: Play,
    },
  ];

  const nextAction = workflowSteps.find((s) => !s.done) || workflowSteps[2];
  const NextIcon = nextAction.icon;

  return (
    <div className="flex flex-col gap-6">
      {/* Focused First-Time Spotlight Banner: Highlights ONLY what the user needs to do next */}
      {!hasEverRun && (
        <div className="bg-white rounded-2xl border-2 border-[#0F766E]/40 p-5 sm:p-6 shadow-sm space-y-5 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#E8F5F3] border border-[#B7DCD6] text-[11px] font-bold text-[#0F766E]">
                <span className="w-2 h-2 rounded-full bg-[#0F766E] animate-pulse" />
                <span>
                  {nextAction.num === 1
                    ? 'Start Here • Step 1 of 3'
                    : `Next Step • Step ${nextAction.num} of 3`}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#134E4A] tracking-tight">
                {nextAction.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-xl leading-relaxed">
                {nextAction.subtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab(nextAction.tab)}
              className="px-5 py-3 bg-[#0F766E] hover:bg-teal-800 text-white text-xs sm:text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 shadow-md shadow-teal-900/15 cursor-pointer transition-all shrink-0"
            >
              <NextIcon className="w-4 h-4" />
              <span>{nextAction.cta}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Plain 3-step stage indicator (non-button visual stepper) */}
          <div className="pt-3.5 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              {workflowSteps.map((step, idx) => {
                const isCurrent = step.num === nextAction.num && !step.done;
                return (
                  <React.Fragment key={step.num}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                          step.done
                            ? 'bg-[#0F766E] text-white'
                            : isCurrent
                            ? 'bg-[#0F766E] text-white ring-4 ring-[#E8F5F3]'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {step.done ? <CheckCircle2 className="w-3 h-3" /> : step.num}
                      </span>
                      <span
                        className={`text-[11px] truncate ${
                          step.done
                            ? 'font-semibold text-[#0F766E]'
                            : isCurrent
                            ? 'font-bold text-[#134E4A]'
                            : 'font-medium text-slate-400'
                        }`}
                      >
                        {step.shortLabel}
                      </span>
                    </div>
                    {idx < workflowSteps.length - 1 && (
                      <div
                        className={`flex-1 h-0.5 rounded-full transition-colors ${
                          step.done ? 'bg-[#0F766E]' : 'bg-slate-200'
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-[#D5E9E6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Validated Matches</span>
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">{kpis.total_matches}</span>
            <span className={`text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-md ${hasEverRun ? 'text-[#0F766E] bg-[#E8F5F3]' : 'text-slate-500 bg-slate-100'}`}>
              {hasEverRun ? '3-Layer Verified' : 'Pending'}
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-[#D5E9E6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Strong Fits (≥80%)</span>
            <Sparkles className="w-4 h-4 text-[#0F766E] shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-[#0F766E]">{kpis.strong_matches}</span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-[#0F766E] bg-[#E8F5F3] px-2 py-0.5 rounded-md">Top Priority</span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-[#D5E9E6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Applications</span>
            <Briefcase className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-blue-600">{kpis.applied_confirmed}</span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">Applied Self</span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-[#D5E9E6] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Confirmed Skills</span>
            <Zap className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-800">{skillsCount}</span>
            <span className={`text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-md ${skillsCount > 0 ? 'text-[#0F766E] bg-[#E8F5F3]' : 'text-amber-700 bg-amber-50'}`}>
              {skillsCount > 0 ? 'Profile Ready' : 'Needs CV'}
            </span>
          </div>
        </div>
      </div>

      {/* Validated Matches Grid after first run */}
      {hasEverRun && (
        <div className="bg-white rounded-2xl border border-[#D5E9E6] p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between mb-5 border-b border-slate-100 pb-4 gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Top Validated Real Jobs</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Passed Search Criteria, Profile Eligibility, and CV Match Score gates.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('execution')}
                className="text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Execution Log</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('agent')}
                className="text-xs text-[#0F766E] bg-[#E8F5F3] hover:bg-teal-100 px-3 py-1.5 rounded-lg border border-[#B7DCD6] font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Refine Search</span>
              </button>
              {jobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('jobs')}
                  className="text-xs text-white hover:bg-slate-800 font-semibold px-3 py-1.5 rounded-lg bg-slate-900 transition-colors cursor-pointer"
                >
                  View All ({jobs.length})
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topJobs.length === 0 ? (
              <div className="col-span-full flex flex-col items-center justify-center py-10 px-6 text-center">
                <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center mb-3 border border-amber-100">
                  <SearchX className="w-6 h-6 text-amber-500" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">No Validated Matches Found</h3>
                <p className="text-xs text-slate-500 max-w-md mb-4 leading-relaxed">
                  Try broadening locations, enabling Remote, or adjusting your minimum CV match score.
                </p>
                <button
                  onClick={() => setActiveTab('agent')}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Adjust Search Criteria</span>
                </button>
              </div>
            ) : (
              topJobs.map((job) => {
                const score = job.match_score || 0;
                const passedCount = Array.isArray(job.validation_steps)
                  ? job.validation_steps.filter((s) => s.status === 'PASS').length
                  : 0;
                const totalSteps = Array.isArray(job.validation_steps) ? job.validation_steps.length : 0;

                return (
                  <div
                    key={job.id}
                    className="p-4 rounded-xl border border-[#D5E9E6] bg-[#F3F9F8]/40 hover:border-[#99CDC5] hover:bg-white transition-all flex flex-col justify-between gap-3 shadow-2xs"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2">{job.title}</h3>
                          <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-1.5">
                            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-medium">{job.company_name}</span>
                            <span>•</span>
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{job.location || 'Remote'}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-base font-black text-[#0F766E]">
                            {score > 0 ? `${score.toFixed(0)}%` : 'New'}
                          </span>
                          <span className="block text-[10px] text-slate-400 font-medium">Match</span>
                        </div>
                      </div>

                      {totalSteps > 0 && (
                        <div className="mt-2.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#E8F5F3] text-[#0F766E] border border-[#B7DCD6] px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3 text-[#0F766E]" />
                            <span>{passedCount}/{totalSteps} Gates Passed</span>
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {job.skills_required &&
                          job.skills_required.slice(0, 3).map((s) => (
                            <span
                              key={s}
                              className="text-[11px] font-medium bg-white border border-[#D5E9E6] text-slate-700 px-2 py-0.5 rounded-md"
                            >
                              {s}
                            </span>
                          ))}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-medium truncate">
                        {job.is_applied ? '✓ Applied' : job.source_name || 'Verified Link'}
                      </span>
                      <a
                        href={job.application_url || job.canonical_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-[#0F766E] hover:bg-teal-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1 shadow-2xs transition-all cursor-pointer shrink-0"
                      >
                        <span>Apply</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
