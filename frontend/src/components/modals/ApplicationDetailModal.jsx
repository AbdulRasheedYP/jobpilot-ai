import React, { useEffect, useState } from 'react';
import {
  Globe,
  Building,
  ExternalLink,
  X,
  FileCheck,
  Check,
  Copy,
  ShieldCheck,
  Send,
  Save,
} from 'lucide-react';

const STAGE_OPTIONS = [
  { id: 'APPLIED', label: 'Applied' },
  { id: 'INTERVIEWING', label: 'Interviewing' },
  { id: 'OFFER', label: 'Offer' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'WITHDRAWN', label: 'Withdrawn' },
];

export default function ApplicationDetailModal({
  viewingApp,
  setViewingApp,
  modalTab,
  setModalTab,
  resumes,
  profile,
  handleCopyResume,
  copied,
  handleSubmitApplication,
  handleUpdateApplication,
}) {
  const [stageDraft, setStageDraft] = useState('APPLIED');
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    if (!viewingApp) return;
    setStageDraft(String(viewingApp.pipeline_stage || 'APPLIED').toUpperCase());
    setNotesDraft(viewingApp.notes || '');
  }, [viewingApp]);

  useEffect(() => {
    if (!viewingApp) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setViewingApp(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingApp, setViewingApp]);

  if (!viewingApp) return null;

  const onSaveStageAndNotes = async () => {
    if (!handleUpdateApplication) return;
    setSavingNotes(true);
    await handleUpdateApplication(viewingApp.id, {
      pipeline_stage: stageDraft,
      notes: notesDraft,
    });
    setSavingNotes(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) setViewingApp(null);
      }}
    >
      <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 flex items-start justify-between bg-slate-50/50">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900">
                {viewingApp.job?.title || 'Job Application'}
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  viewingApp.status === 'APPLIED_CONFIRMED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : viewingApp.status === 'READY' || viewingApp.status === 'PREPARED'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {String(viewingApp.status || '').replaceAll('_', ' ')}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                <Globe className="w-3 h-3 text-emerald-600" />
                <span>Source: {viewingApp.source_name || viewingApp.job?.source_name || 'Direct Portal'}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
              <Building className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold text-slate-700">{viewingApp.job?.company_name || 'Employer'}</span>
              <span>•</span>
              <span>{viewingApp.job?.location || 'Remote'}</span>
              {(viewingApp.job?.application_url || viewingApp.job?.canonical_url) && (
                <>
                  <span>•</span>
                  <a
                    href={viewingApp.job?.application_url || viewingApp.job?.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-600 hover:text-emerald-700 font-medium"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>View Portal Posting</span>
                  </a>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewingApp(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Subtabs */}
        <div className="flex border-b border-slate-200 bg-white px-6">
          <button
            type="button"
            onClick={() => setModalTab('notes')}
            className={`py-3 px-4 border-b-2 font-semibold text-xs transition-colors cursor-pointer ${
              modalTab === 'notes'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Stage &amp; Notes
          </button>
          <button
            type="button"
            onClick={() => setModalTab('resume')}
            className={`py-3 px-4 border-b-2 font-semibold text-xs transition-colors cursor-pointer ${
              modalTab === 'resume'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Attached Uploaded CV
          </button>
          <button
            type="button"
            onClick={() => setModalTab('answers')}
            className={`py-3 px-4 border-b-2 font-semibold text-xs transition-colors cursor-pointer ${
              modalTab === 'answers'
                ? 'border-emerald-600 text-emerald-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Screening Q&amp;A ({viewingApp.answers?.length || 0})
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/40">
          {modalTab === 'notes' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">Pipeline Stage</label>
                <div className="flex flex-wrap gap-2">
                  {STAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStageDraft(opt.id)}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                        stageDraft === opt.id
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  Interview &amp; Follow-up Notes
                </label>
                <textarea
                  rows={5}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add recruiter name, interview date, salary discussion, or follow-up reminders..."
                  className="w-full p-3.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {handleUpdateApplication && (
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={onSaveStageAndNotes}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingNotes ? 'Saving...' : 'Save Stage & Notes'}</span>
                </button>
              )}
            </div>
          )}

          {modalTab === 'resume' && (
            <div className="space-y-4">
              {/* Attached File Banner */}
              <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FileCheck className="w-5 h-5 text-emerald-600" />
                  <div>
                    <div className="text-xs font-bold text-emerald-950">
                      {viewingApp.resume_file_name || (resumes && resumes[0]?.file_name) || 'Uploaded Resume Attached'}
                    </div>
                    <div className="text-[11px] text-emerald-700">
                      Using your verified original uploaded CV file (No AI embellishments)
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-bold bg-white text-emerald-800 px-2.5 py-1 rounded-full border border-emerald-200 uppercase tracking-wide">
                  Original CV
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  CV Details &amp; Verified Facts
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyResume(viewingApp.tailored_resume_text)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
                </button>
              </div>

              <pre className="p-4 rounded-xl bg-white border border-slate-200 text-xs font-mono whitespace-pre-wrap text-slate-800 leading-relaxed shadow-inner max-h-96 overflow-y-auto">
                {viewingApp.tailored_resume_text ||
                  `Candidate Name: ${profile?.full_name || 'Candidate'}\nEmail: ${profile?.email || 'N/A'}\nPhone: ${profile?.phone || 'Not provided'}\nAttached File: ${viewingApp.resume_file_name || (resumes && resumes[0]?.file_name) || 'Uploaded CV'}\n\nKEY VERIFIED SKILLS\n${profile?.skills?.length ? profile.skills.join(', ') : 'No skills recorded'}\n\nSTATUS\nYour verified uploaded CV document will be transmitted directly with this application.`}
              </pre>
            </div>
          )}

          {modalTab === 'answers' && (
            <div className="space-y-3">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider block mb-2">
                Application Screening Form Answers
              </span>
              {viewingApp.answers && viewingApp.answers.length > 0 ? (
                viewingApp.answers.map((ans, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                    <div className="text-xs font-bold text-slate-900">{ans.question}</div>
                    <div className="text-xs text-slate-700 font-medium bg-slate-50 p-2 rounded-md border border-slate-100">
                      {ans.answer}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-500 text-xs">
                  Standard candidate screening answers prepared from verified profile.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
          <span className="hidden sm:flex text-xs text-slate-500 items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Verified with Zero-Hallucination Policy</span>
          </span>
          <div className="flex items-center justify-end space-x-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setViewingApp(null)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
            {(viewingApp.status === 'READY' || viewingApp.status === 'PREPARED') && (
              <button
                type="button"
                onClick={() => handleSubmitApplication(viewingApp.id)}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Application Now</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
