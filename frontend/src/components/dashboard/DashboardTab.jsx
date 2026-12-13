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
      title: 'Upload & Verify Profile',
      subtitle: 'Extract CV facts cleanly with zero hallucination',
      done: Boolean(stepStatus.hasCv && stepStatus.hasProfile),
      cta: 'Setup Profile',
      tab: 'profile',
      icon: Upload,
    },
    {
      num: 2,
      title: 'Configure Search Criteria',
      subtitle: 'Pick roles, locations, work mode & experience level',
      done: Boolean(stepStatus.hasSearch),
      cta: 'Search Rules',
      tab: 'agent',
      icon: Sliders,
    },
    {
      num: 3,
      title: 'Execute Live Validation',
      subtitle: 'Watch real-time wave search & 3-layer job validation',
      done: Boolean(hasEverRun && jobs.length > 0),
      cta: 'Agent Execution',
      tab: 'execution',
      icon: Play,
    },
  ];

  const nextAction = workflowSteps.find((s) => !s.done) || workflowSteps[2];

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Validated Matches</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">{kpis.total_matches}</span>
            <span className={`text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-md ${hasEverRun ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500 bg-slate-100'}`}>
              {hasEverRun ? '3-Layer Verified' : 'Pending'}
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Strong Fits (≥80%)</span>
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600">{kpis.strong_matches}</span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">Top Priority</span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Applications</span>
            <Briefcase className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-blue-600">{kpis.applied_confirmed}</span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">Applied Self</span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Confirmed Skills</span>
            <Zap className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1 mt-2.5 sm:mt-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-800">{skillsCount}</span>
            <span className={`text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-md ${skillsCount > 0 ? 'text-emerald-700 bg-emerald-50' : 'text-amber-700 bg-amber-50'}`}>
              {skillsCount > 0 ? 'Profile Ready' : 'Needs CV'}
            </span>
          </div>
        </div>
      </div>

      {/* Onboarding Stepper OR Validated Matches Grid */}
      {!hasEverRun ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Get Started in 3 Simple Steps</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Follow each step below so JobPilot fetches and validates real jobs tailored strictly to your profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab(nextAction.tab)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
            >
              <span>{nextAction.cta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {workflowSteps.map((step) => {
              const Icon = step.icon;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setActiveTab(step.tab)}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    step.done
                      ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-300'
                      : 'bg-slate-50/70 border-slate-200 hover:border-emerald-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                        step.done ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {step.done ? <CheckCircle2 className="w-4 h-4" /> : step.num}
                    </span>
                    <Icon className={`w-4 h-4 ${step.done ? 'text-emerald-600' : 'text-slate-400'}`} />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">{step.title}</h3>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{step.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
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
                <Activity className="w-3.5 h-3.5 text-emerald-600" />
                <span>Execution Log</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('agent')}
                className="text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-emerald-600" />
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
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 hover:border-emerald-300 hover:bg-white transition-all flex flex-col justify-between gap-3 shadow-2xs"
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
                          <span className="text-base font-black text-emerald-600">
                            {score > 0 ? `${score.toFixed(0)}%` : 'New'}
                          </span>
                          <span className="block text-[10px] text-slate-400 font-medium">Match</span>
                        </div>
                      </div>

                      {totalSteps > 0 && (
                        <div className="mt-2.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>{passedCount}/{totalSteps} Gates Passed</span>
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {job.skills_required &&
                          job.skills_required.slice(0, 3).map((s) => (
                            <span
                              key={s}
                              className="text-[11px] font-medium bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md"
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
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 shadow-2xs transition-all cursor-pointer shrink-0"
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
