import React from 'react';
import {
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
} from 'lucide-react';

export default function DashboardTab({
  kpis,
  jobs,
  setActiveTab,
  hasEverRun,
  stepStatus = {},
  skillsCount = 0,
}) {
  const topJobs = jobs.slice(0, 6);

  // Determine the next actionable step in the SaaS onboarding flow
  const getNextStepGuide = () => {
    if (!stepStatus.hasCv) {
      return {
        step: 1,
        title: 'Step 1: Upload & Confirm Your CV',
        description: 'Start by uploading your PDF or DOCX resume. We extract your real skills and experience with zero fabrication.',
        cta: 'Upload CV & Setup Profile',
        tab: 'profile',
        icon: Upload,
      };
    }
    if (!stepStatus.hasSearch) {
      return {
        step: 2,
        title: 'Step 2: Configure Search & Validation Filters',
        description: 'Choose your target job roles, locations, work mode (All, Remote Only, or On-site), experience level, and minimum match threshold.',
        cta: 'Set Search Criteria',
        tab: 'agent',
        icon: Sliders,
      };
    }
    if (!hasEverRun) {
      return {
        step: 3,
        title: 'Step 3: Run Live Job Discovery & Validation',
        description: 'Scan real job feeds and filter out mismatches using our 3-layer validation engine.',
        cta: 'Find & Validate Real Jobs',
        tab: 'agent',
        icon: Play,
      };
    }
    return null;
  };

  const nextGuide = getNextStepGuide();

  const renderJobsSection = () => {
    if (!hasEverRun) {
      return (
        <div className="col-span-full flex flex-col items-center justify-center py-12 px-6 text-center">
          <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mb-4 border border-emerald-100">
            <ShieldCheck className="w-7 h-7 text-emerald-600" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-2">Ready to Discover Validated Real Jobs</h3>
          <p className="text-xs text-slate-500 max-w-md mb-5 leading-relaxed">
            Follow the 4-step workflow to list only verified opportunities matching your CV, profile, and search fields.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mb-6 text-xs font-semibold text-slate-700">
            <span className={`px-3 py-1.5 rounded-full ${stepStatus.hasCv ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
              ① Upload &amp; Confirm CV
            </span>
            <span className="text-slate-300">→</span>
            <span className={`px-3 py-1.5 rounded-full ${stepStatus.hasSearch ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
              ② Set Search Filters
            </span>
            <span className="text-slate-300">→</span>
            <span className="bg-slate-100 text-slate-600 px-3 py-1.5 rounded-full">
              ③ Validate &amp; Apply
            </span>
          </div>
          <button
            onClick={() => setActiveTab(nextGuide?.tab || 'agent')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{nextGuide?.cta || 'Configure Search & Run'}</span>
          </button>
        </div>
      );
    }

    if (topJobs.length === 0) {
      return (
        <div className="col-span-full flex flex-col items-center justify-center py-12 px-6 text-center">
          <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center mb-4 border border-amber-100">
            <SearchX className="w-7 h-7 text-amber-500" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-2">No Validated Matches Found</h3>
          <p className="text-xs text-slate-500 max-w-md mb-4 leading-relaxed">
            Live feeds were checked, but no postings passed all 3 validation layers at your current filters. Try broadening locations, adding Remote, or lowering your minimum match threshold.
          </p>
          <button
            onClick={() => setActiveTab('agent')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
            <span>Adjust Search Criteria</span>
          </button>
        </div>
      );
    }

    return topJobs.map((job) => {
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
                <h3 className="font-bold text-slate-900 text-sm leading-snug">{job.title}</h3>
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
                <span className="block text-[10px] text-slate-400 font-medium">CV Match</span>
              </div>
            </div>

            {totalSteps > 0 && (
              <div className="mt-2.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{passedCount}/{totalSteps} Validation Gates Passed</span>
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
            <span className="text-[11px] text-slate-500 font-medium">
              {job.is_applied ? '✓ Applied & Tracked' : job.source_name || 'Verified Link'}
            </span>
            <a
              href={job.application_url || job.canonical_url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
            >
              <span>Apply Link</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      );
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Guided Next-Step Banner */}
      {nextGuide && (
        <div className="p-5 rounded-2xl bg-white border border-emerald-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <nextGuide.icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{nextGuide.title}</h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{nextGuide.description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab(nextGuide.tab)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer transition-all"
          >
            <span>{nextGuide.cta}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SaaS Dashboard KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Validated Matches</span>
          <div className="flex items-baseline justify-between mt-3">
            <span className="text-3xl font-extrabold text-slate-900">{kpis.total_matches}</span>
            <span className={`text-[11px] font-semibold px-2 py-1 rounded-md ${hasEverRun ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500 bg-slate-100'}`}>
              {hasEverRun ? '3-Layer Verified' : 'Pending Search'}
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Strong Fits (≥80%)</span>
          <div className="flex items-baseline justify-between mt-3">
            <span className="text-3xl font-extrabold text-emerald-600">{kpis.strong_matches}</span>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-md">Top Priority</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Applications Tracked</span>
          <div className="flex items-baseline justify-between mt-3">
            <span className="text-3xl font-extrabold text-blue-600">{kpis.applied_confirmed}</span>
            <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded-md">Applied Self</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Confirmed CV Skills</span>
          <div className="flex items-baseline justify-between mt-3">
            <span className="text-3xl font-extrabold text-slate-800">{skillsCount}</span>
            <span className={`text-[11px] font-semibold px-2 py-1 rounded-md ${skillsCount > 0 ? 'text-emerald-700 bg-emerald-50' : 'text-amber-700 bg-amber-50'}`}>
              {skillsCount > 0 ? 'Profile Ready' : 'Upload CV'}
            </span>
          </div>
        </div>
      </div>

      {/* Top Validated Matches Board */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between mb-5 border-b border-slate-100 pb-4 gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Top Validated Real Jobs</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Passed your Search Fields, Profile Eligibility, and CV Match Score gates. Click any Apply Link to apply directly.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setActiveTab('agent')}
              className="text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-emerald-600" />
              <span>Search &amp; Validation</span>
            </button>
            {hasEverRun && jobs.length > 0 && (
              <button
                onClick={() => setActiveTab('jobs')}
                className="text-xs text-slate-700 hover:text-emerald-700 font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                View All ({jobs.length})
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {renderJobsSection()}
        </div>
      </div>
    </div>
  );
}
