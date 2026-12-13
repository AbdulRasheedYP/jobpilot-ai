import React from 'react';
import { ExternalLink, Eye, Trash2, Globe, CheckCircle2 } from 'lucide-react';

export default function ApplicationsTab({
  applications,
  resumes,
  setViewingApp,
  setModalTab,
  handleDeleteApplication,
  setActiveTab,
}) {
  const confirmedCount = applications.filter((a) => a.status === 'APPLIED_CONFIRMED').length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Step 5: Applications Tracker</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track every company link you applied to, along with your CV snapshot and verification status.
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

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider font-semibold border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">Role &amp; Company</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Tracking ID</th>
              <th className="py-3 px-4">Applied At</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {applications.length > 0 ? (
              applications.map((app) => {
                const jobTitle = app.job?.title || 'Software Developer';
                const company = app.job?.company_name || 'Employer';
                const sourceName = app.source_name || app.job?.source_name || 'Portal';
                const receiptCode = app.confirmation_evidence?.receipt_code || '—';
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
                      <div className="text-[11px] text-slate-500 font-normal flex items-center gap-2 mt-0.5">
                        <span>{company}</span>
                        <span>•</span>
                        <span className="text-emerald-700 font-medium">CV: {cvName}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          app.status === 'APPLIED_CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : app.status === 'READY' || app.status === 'PREPARED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {String(app.status || '').replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="py-4 px-4 font-mono text-[11px] text-slate-700">
                      {receiptCode}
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
                          onClick={() => {
                            setViewingApp(app);
                            setModalTab('resume');
                          }}
                          className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-slate-600" />
                          <span>View</span>
                        </button>

                        <button
                          onClick={() => handleDeleteApplication(app.id, app.job_id)}
                          className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          title="Remove application"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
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
