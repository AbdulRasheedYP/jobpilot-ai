import React from 'react';
import { CheckCircle2, FileCheck, RefreshCw, ShieldCheck, Upload } from 'lucide-react';

export default function CvSyncSection({
  resumes,
  selectedResume,
  setSelectedResume,
  fileInputRef,
  uploadingResume,
}) {
  const list = Array.isArray(resumes) ? resumes : [];

  return (
    <div className="bg-white rounded-2xl border border-[#D5E9E6] p-6 shadow-xs space-y-5 animate-fadeIn">
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FileCheck className="w-5 h-5 text-[#0F766E]" />
          <span>CV Document &amp; Auto-Sync Center</span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Upload your CV (PDF or DOCX). Facts are extracted without hallucination and auto-filled into your profile draft.
        </p>
      </div>

      <div className="p-6 border-2 border-dashed border-[#D5E9E6] hover:border-[#99CDC5] rounded-2xl bg-[#F3F9F8]/50 hover:bg-[#E8F5F3]/20 transition-all text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E8F5F3] border border-[#D5E9E6] text-[#0F766E] flex items-center justify-center">
          {uploadingResume ? (
            <RefreshCw className="w-6 h-6 animate-spin" />
          ) : (
            <Upload className="w-6 h-6" />
          )}
        </div>
        <div>
          <h4 className="font-bold text-sm text-slate-800">
            {uploadingResume
              ? 'Extracting Verified Facts from Your CV...'
              : selectedResume
              ? `Active CV: ${selectedResume.file_name}`
              : 'Upload Your Candidate CV'}
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Supports PDF, DOCX, and TXT files up to 10MB. Zero embellishment guaranteed.
          </p>
        </div>
        <label
          htmlFor="cv-file-upload"
          aria-disabled={uploadingResume}
          className={`px-5 py-2.5 bg-[#0F766E] hover:bg-teal-800 text-white font-bold text-xs rounded-xl inline-flex items-center gap-2 shadow-sm shadow-teal-900/15 transition-all ${
            uploadingResume ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          {uploadingResume ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          <span>
            {uploadingResume
              ? 'Parsing Document...'
              : selectedResume
              ? 'Upload Replacement CV'
              : 'Select CV File'}
          </span>
        </label>
      </div>

      {list.length > 0 && (
        <div className="space-y-3 pt-1">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Uploaded Documents ({list.length})
          </h4>
          <div className="divide-y divide-slate-100 border border-[#D5E9E6] rounded-xl overflow-hidden">
            {list.map((r) => {
              const isSelected = selectedResume?.id === r.id;
              const isVerified = r.parsed_facts?.status === 'confirmed';
              const skillCount = Array.isArray(r.parsed_facts?.skills) ? r.parsed_facts.skills.length : null;

              return (
                <div key={r.id} className="p-3.5 bg-white hover:bg-[#F3F9F8] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-slate-800 flex flex-wrap items-center gap-2">
                      <span className="truncate">{r.file_name}</span>
                      {isSelected && (
                        <span className="text-[10px] bg-teal-100 text-[#134E4A] font-bold px-2 py-0.5 rounded-full">
                          Active Source
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                          isVerified ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {isVerified ? <CheckCircle2 className="w-2.5 h-2.5" /> : <ShieldCheck className="w-2.5 h-2.5" />}
                        <span>{isVerified ? 'Verified' : 'Needs Save'}</span>
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 block">
                      Uploaded on {r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent'} •{' '}
                      {r.file_size ? `${Math.round(r.file_size / 1024)} KB` : 'PDF'}
                      {skillCount !== null ? ` • ${skillCount} extracted skills` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedResume(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                      isSelected
                        ? 'bg-[#E8F5F3] text-[#0F766E] border-[#B7DCD6] font-bold'
                        : 'bg-[#F3F9F8] text-slate-600 border-[#D5E9E6] hover:bg-slate-100'
                    }`}
                  >
                    {isSelected ? 'Selected' : 'Use as Active'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
