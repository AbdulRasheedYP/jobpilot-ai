import React, { useMemo, useState } from 'react';
import { ExternalLink, Eye, Trash2, Globe, CheckCircle2, RefreshCw } from 'lucide-react';
import { TableSkeleton } from '../layout/Skeletons';

const STAGE_OPTIONS = [
  { id: 'APPLIED', label: 'Applied', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'INTERVIEWING', label: 'Interviewing', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  { id: 'OFFER', label: 'Offer', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  { id: 'REJECTED', label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'WITHDRAWN', label: 'Withdrawn', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
];

export default function ApplicationsTab({
  applications,
  resumes,
  appsLoading,
  initialLoading,
  updatingAppId,
  deletingAppId,
  setViewingApp,
  setModalTab,
  handleUpdateApplication,
  handleDeleteApplication,
  setActiveTab,
}) {
  const [stageFilter, setStageFilter] = useState('ALL');

  const confirmedCount = applications.filter((a) => a.status === 'APPLIED_CONFIRMED').length;

  const filteredApps = useMemo(() => {
    if (stageFilter === 'ALL') return applications;
    return applications.filter(
      (a) => String(a.pipeline_stage || 'APPLIED').toUpperCase() === stageFilter
    );
  }, [applications, stageFilter]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">Step 5: Applications Tracker</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track every applied job, update interview progress stages, and record notes.
          </p>
        </div>

        {applications.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-semibold">
              Total: {applications.length}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Confirmed: {confirmedCount}</span>
            </span>
          </div>
        )}
      </div>

      {applications.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setStageFilter('ALL')}
            className={`px-3 py-1 rounded-full font-semibold border cursor-pointer transition-colors ${
              stageFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All ({applications.length})
          </button>
          {STAGE_OPTIONS.map((st) => {
            const count = applications.filter(
              (a) => String(a.pipeline_stage || 'APPLIED').toUpperCase() === st.id
            ).length;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                className={`px-3 py-1 rounded-full font-semibold border cursor-pointer transition-colors ${
                  stageFilter === st.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st.label} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Mobile Card List (clean zero-horizontal-scroll UX on phones) */}
      <div className="md:hidden space-y-3">
        {initialLoading || appsLoading ? (
          <TableSkeleton rows={3} />
        ) : filteredApps.length > 0 ? (
          filteredApps.map((app) => {
            const jobTitle = app.job?.title || 'Software Developer';
            const company = app.job?.company_name || 'Employer';
            const sourceName = app.source_name || app.job?.source_name || 'Portal';
            const currentStage = String(app.pipeline_stage || 'APPLIED').toUpperCase();
            const stageMeta =
              STAGE_OPTIONS.find((s) => s.id === currentStage) || STAGE_OPTIONS[0];
            const dateLabel = app.submitted_at
              ? new Date(app.submitted_at).toLocaleDateString()
              : app.created_at
              ? new Date(app.created_at).toLocaleDateString()
              : 'Pending';

            return (
              <div
                key={app.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 text-sm leading-snug">{jobTitle}</h3>
                    <p className="text-slate-500 mt-0.5">
                      {company} • {dateLabel}
                    </p>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                    <Globe className="w-2.5 h-2.5" />
                    <span>{sourceName}</span>
                  </span>
                </div>

                {app.notes && (
                  <p className="text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-100 line-clamp-2">
                    {app.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {handleUpdateApplication ? (
                    <select
                      disabled={updatingAppId === app.id}
                      value={STAGE_OPTIONS.some((s) => s.id === currentStage) ? currentStage : 'APPLIED'}
                      onChange={(e) =>
                        handleUpdateApplication(app.id, { pipeline_stage: e.target.value })
                      }
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-60 ${stageMeta.cls}`}
                    >
                      {STAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${stageMeta.cls}`}>
                      {stageMeta.label}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    {(app.job?.application_url || app.job?.canonical_url) && (
                      <a
                        href={app.job.application_url || app.job.canonical_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-1.5 px-2.5 bg-white border border-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Apply</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setViewingApp(app);
                        setModalTab('notes');
                      }}
                      className="py-1.5 px-2.5 bg-white border border-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Notes</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingAppId === app.id}
                      onClick={() => handleDeleteApplication(app.id, app.job_id)}
                      className="p-1.5 bg-white border border-slate-200 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      aria-label="Remove application"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        ) : applications.length > 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No applications in this stage.{' '}
            <button
              type="button"
              onClick={() => setStageFilter('ALL')}
              className="text-emerald-600 font-semibold hover:underline cursor-pointer"
            >
              Show All
            </button>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-500 space-y-3">
            <p>No applications tracked yet. Apply from Validated Jobs to track progress here.</p>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('jobs')}
                className="px-4 py-2 bg-emerald-600 text-white font-semibold text-xs rounded-xl cursor-pointer"
              >
                Go to Validated Jobs
              </button>
            )}
          </div>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider font-semibold border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">Role &amp; Company</th>
              <th className="py-3 px-4">Pipeline Stage</th>
              <th className="py-3 px-4">Verification</th>
              <th className="py-3 px-4">Applied At</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {initialLoading || appsLoading ? (
              <tr>
                <td colSpan={5} className="p-0">
                  <TableSkeleton rows={4} />
                </td>
              </tr>
            ) : filteredApps.length > 0 ? (
              filteredApps.map((app) => {
                const jobTitle = app.job?.title || 'Software Developer';
                const company = app.job?.company_name || 'Employer';
                const sourceName = app.source_name || app.job?.source_name || 'Portal';
                const currentStage = String(app.pipeline_stage || 'APPLIED').toUpperCase();
                const stageMeta =
                  STAGE_OPTIONS.find((s) => s.id === currentStage) || STAGE_OPTIONS[0];
                const cvName =
                  app.resume_file_name ||
                  (resumes && resumes[0]?.file_name) ||
                  'Uploaded CV';

                return (
                  <tr key={app.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-4 px-4 font-bold text-slate-900">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{jobTitle}</span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                          <Globe className="w-2.5 h-2.5 text-emerald-600" />
                          <span>{sourceName}</span>
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-normal flex flex-wrap items-center gap-2 mt-0.5">
                        <span>{company}</span>
                        <span>•</span>
                        <span className="text-emerald-700 font-medium">CV: {cvName}</span>
                        {app.notes && (
                          <>
                            <span>•</span>
                            <span className="text-slate-400 truncate max-w-[180px]" title={app.notes}>
                              {app.notes}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      {handleUpdateApplication ? (
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            disabled={updatingAppId === app.id}
                            value={STAGE_OPTIONS.some((s) => s.id === currentStage) ? currentStage : 'APPLIED'}
                            onChange={(e) =>
                              handleUpdateApplication(app.id, { pipeline_stage: e.target.value })
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-60 focus:outline-none ${stageMeta.cls}`}
                          >
                            {STAGE_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {updatingAppId === app.id && (
                            <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" />
                          )}
                        </div>
                      ) : (
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${stageMeta.cls}`}>
                          {stageMeta.label}
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          app.status === 'APPLIED_CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : app.status === 'WITHDRAWN'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {String(app.status || '').replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-slate-600">
                      {app.submitted_at
                        ? new Date(app.submitted_at).toLocaleDateString()
                        : app.created_at
                        ? new Date(app.created_at).toLocaleDateString()
                        : 'Pending'}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {(app.job?.application_url || app.job?.canonical_url) && (
                          <a
                            href={app.job.application_url || app.job.canonical_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                            title="Open live employer job page"
                          >
                            <ExternalLink className="w-3 h-3 text-slate-600" />
                            <span>Apply Link</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setViewingApp(app);
                            setModalTab('notes');
                          }}
                          className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-slate-600" />
                          <span>Details</span>
                        </button>

                        <button
                          type="button"
                          disabled={deletingAppId === app.id}
                          onClick={() => handleDeleteApplication(app.id, app.job_id)}
                          className="p-1.5 hover:bg-rose-50 disabled:opacity-60 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          title="Remove application"
                        >
                          {deletingAppId === app.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-500" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : applications.length > 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  No applications in this stage.{' '}
                  <button
                    type="button"
                    onClick={() => setStageFilter('ALL')}
                    className="text-emerald-600 font-semibold hover:underline cursor-pointer"
                  >
                    Show All
                  </button>
                </td>
              </tr>
            ) : (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-500 space-y-3">
                  <p>No applications tracked yet. Open Validated Jobs, apply on the official company link, and click &quot;I Applied (Track)&quot;.</p>
                  {setActiveTab && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('jobs')}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl cursor-pointer transition-colors shadow-sm"
                    >
                      Go to Step 4: Validated Jobs
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
