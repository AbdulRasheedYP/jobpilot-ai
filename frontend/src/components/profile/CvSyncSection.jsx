import React from 'react';
import { FileCheck, Upload } from 'lucide-react';

export default function CvSyncSection({
  resumes,
  selectedResume,
  setSelectedResume,
  fileInputRef,
  uploadingResume,
}) {
  const list = Array.isArray(resumes) ? resumes : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FileCheck className="w-5 h-5 text-emerald-600" />
          <span>CV Document &amp; Auto-Sync Center</span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Upload your CV (PDF or DOCX). Facts are extracted without hallucination and auto-filled into your profile draft.
        </p>
      </div>

      <div className="p-5 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 hover:bg-slate-50 transition-all text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <Upload className="w-6 h-6" />
        </div>
        <div>
          <h4 className="font-bold text-sm text-slate-800">
            {selectedResume ? `Active CV: ${selectedResume.file_name}` : 'Upload Your Candidate CV'}
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">Supports PDF, DOCX, and TXT files up to 10MB.</p>
        </div>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingResume}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer shadow-md shadow-emerald-600/20"
        >
          <Upload className="w-4 h-4" />
          <span>{uploadingResume ? 'Parsing Document...' : selectedResume ? 'Upload Replacement CV' : 'Select CV File'}</span>
        </button>
      </div>

      {list.length > 0 && (
        <div className="space-y-3 pt-2">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Uploaded Documents ({list.length})
          </h4>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {list.map((r) => (
              <div key={r.id} className="p-3.5 bg-white hover:bg-slate-50 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-800 flex items-center gap-2">
                    <span>{r.file_name}</span>
                    {selectedResume?.id === r.id && (
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                        Active Source
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Uploaded on {r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent'} •{' '}
                    {r.file_size ? `${Math.round(r.file_size / 1024)} KB` : 'PDF'}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedResume(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                    selectedResume?.id === r.id
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-bold'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {selectedResume?.id === r.id ? 'Selected' : 'Use as Active'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
