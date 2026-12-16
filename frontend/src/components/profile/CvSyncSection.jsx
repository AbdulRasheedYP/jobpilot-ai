import React from 'react';
import {
  Briefcase,
  CheckCircle2,
  FileCheck,
  GraduationCap,
  RefreshCw,
  Upload,
  UserCheck,
  Zap,
} from 'lucide-react';

export default function CvSyncSection({
  resumes,
  selectedResume,
  setSelectedResume,
  onActivateResume,
  switchingResumeId = null,
  uploadingResume,
  cvSyncStage = 'idle',
  profileForm = {},
  onSwitchSection,
}) {
  const list = Array.isArray(resumes) ? resumes : [];
  const skills = Array.isArray(profileForm?.skills) ? profileForm.skills : [];
  const experience = Array.isArray(profileForm?.experience) ? profileForm.experience : [];
  const education = Array.isArray(profileForm?.education) ? profileForm.education : [];
  const showSummary = Boolean(
    selectedResume ||
      profileForm?.full_name ||
      skills.length > 0 ||
      experience.length > 0 ||
      education.length > 0
  );

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Minimal Upload & Auto-Sync Zone */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-5 sm:p-6 shadow-xs">
        {uploadingResume ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-[#E7E6ED] border border-[#C4C7D8] text-[#24195D] flex items-center justify-center">
              <RefreshCw className="w-5 h-5 animate-spin" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#1F1952]">Reading &amp; Syncing Your CV...</h3>
              <p className="text-xs text-slate-500">
                Extracting skills, experience, and education automatically
              </p>
            </div>
            <div className="max-w-xs mx-auto h-1.5 rounded-full bg-[#E7E6ED] overflow-hidden">
              <div className="h-full bg-[#24195D] rounded-full animate-progressFill" />
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#E7E6ED] border border-[#C4C7D8] text-[#24195D] flex items-center justify-center shrink-0">
                {selectedResume || cvSyncStage === 'done' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#24195D]" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {selectedResume ? selectedResume.file_name : 'Upload Your CV'}
                  </h3>
                  {(cvSyncStage === 'done' || selectedResume) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E7E6ED] text-[#24195D] border border-[#C4C7D8]">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{cvSyncStage === 'done' ? 'Done • Synced' : 'Synced'}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  {selectedResume
                    ? 'Details below are auto-synced from your CV. Upload another file anytime to refresh.'
                    : 'Supports PDF, DOCX, and TXT up to 10MB. Extracted details appear automatically below.'}
                </p>
              </div>
            </div>

            <label
              htmlFor="cv-file-upload"
              className="px-4 py-2.5 bg-[#24195D] hover:bg-[#1F1952] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 shadow-sm shadow-[#24195D]/15 transition-all cursor-pointer shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>{selectedResume ? 'Replace CV' : 'Upload CV'}</span>
            </label>
          </div>
        )}
      </div>

      {/* Extracted CV Contents Overview: Shows everything synced right away */}
      {showSummary && !uploadingResume && (
        <div className="bg-white rounded-2xl border border-[#D6D5E3] p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#1F1952] flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#24195D]" />
                <span>Synced From Your CV</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Everything extracted from your resume — click any card to refine details.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Personal Card */}
            <button
              type="button"
              onClick={() => onSwitchSection?.('personal')}
              className="p-4 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7]/60 hover:bg-[#E7E6ED]/50 text-left transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#1F1952]">
                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#24195D]" />
                  <span>Personal Details</span>
                </span>
                <span className="text-[10px] font-semibold text-[#24195D]">Edit</span>
              </div>
              <div className="text-xs text-slate-700 space-y-0.5">
                <p className="font-semibold truncate">{profileForm.full_name || 'Name not set'}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {[profileForm.email, profileForm.current_location].filter(Boolean).join(' • ') ||
                    'Add contact & location'}
                </p>
              </div>
            </button>

            {/* Skills Card */}
            <button
              type="button"
              onClick={() => onSwitchSection?.('skills')}
              className="p-4 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7]/60 hover:bg-[#E7E6ED]/50 text-left transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#1F1952]">
                <span className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#24195D]" />
                  <span>Skills ({skills.length})</span>
                </span>
                <span className="text-[10px] font-semibold text-[#24195D]">Edit</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {skills.length === 0 ? (
                  <span className="text-[11px] text-slate-500">No skills extracted yet</span>
                ) : (
                  <>
                    {skills.slice(0, 6).map((skill) => (
                      <span
                        key={skill}
                        className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white border border-[#D6D5E3] text-[#1F1952]"
                      >
                        {skill}
                      </span>
                    ))}
                    {skills.length > 6 && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold text-[#24195D]">
                        +{skills.length - 6} more
                      </span>
                    )}
                  </>
                )}
              </div>
            </button>

            {/* Experience Card */}
            <button
              type="button"
              onClick={() => onSwitchSection?.('experience')}
              className="p-4 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7]/60 hover:bg-[#E7E6ED]/50 text-left transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#1F1952]">
                <span className="flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-[#24195D]" />
                  <span>Work Experience ({experience.length})</span>
                </span>
                <span className="text-[10px] font-semibold text-[#24195D]">Edit</span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-1">
                {experience.length === 0 ? (
                  <p className="text-slate-500">Fresher / no listed roles</p>
                ) : (
                  experience.slice(0, 2).map((exp, idx) => (
                    <p key={idx} className="truncate">
                      <span className="font-semibold text-slate-800">{exp.title || 'Role'}</span>
                      {exp.company ? ` at ${exp.company}` : ''}
                    </p>
                  ))
                )}
              </div>
            </button>

            {/* Education Card */}
            <button
              type="button"
              onClick={() => onSwitchSection?.('education')}
              className="p-4 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7]/60 hover:bg-[#E7E6ED]/50 text-left transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#1F1952]">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#24195D]" />
                  <span>Education ({education.length})</span>
                </span>
                <span className="text-[10px] font-semibold text-[#24195D]">Edit</span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-1">
                {education.length === 0 ? (
                  <p className="text-slate-500">No education records extracted</p>
                ) : (
                  education.slice(0, 2).map((edu, idx) => (
                    <p key={idx} className="truncate">
                      <span className="font-semibold text-slate-800">{edu.degree || 'Degree'}</span>
                      {edu.institution ? ` • ${edu.institution}` : ''}
                    </p>
                  ))
                )}
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Compact Uploaded History List (Zero Yellow Badges) */}
      {list.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-5 shadow-xs space-y-2.5">
          <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Saved CVs ({list.length})
          </h4>
          <div className="divide-y divide-slate-100 border border-[#D6D5E3] rounded-xl overflow-hidden">
            {list.map((r) => {
              const isSelected = selectedResume?.id === r.id;
              const isSwitching = switchingResumeId === r.id;
              const rawSkills =
                r.parsed_facts?.confirmed_skills ||
                r.parsed_facts?.extracted_skills ||
                r.parsed_facts?.skills;
              const skillCount = Array.isArray(rawSkills) ? rawSkills.length : null;

              return (
                <div
                  key={r.id}
                  className="px-3.5 py-2.5 bg-white hover:bg-[#F2F3F7] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-slate-800 flex items-center gap-2">
                      <span className="truncate">{r.file_name}</span>
                      {isSelected && (
                        <span className="text-[10px] bg-[#E7E6ED] text-[#24195D] font-bold px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 block">
                      {r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent'} •{' '}
                      {r.file_size ? `${Math.round(r.file_size / 1024)} KB` : 'PDF'}
                      {skillCount !== null ? ` • ${skillCount} skills` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isSelected || Boolean(switchingResumeId)}
                    onClick={() => (onActivateResume ? onActivateResume(r) : setSelectedResume?.(r))}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#E7E6ED] text-[#24195D] border-[#C4C7D8] cursor-default'
                        : 'bg-[#F2F3F7] text-slate-600 border-[#D6D5E3] hover:bg-slate-100 cursor-pointer disabled:opacity-60'
                    }`}
                  >
                    {isSwitching && <RefreshCw className="w-3 h-3 animate-spin" />}
                    <span>{isSelected ? 'Selected' : isSwitching ? 'Switching...' : 'Use This'}</span>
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
