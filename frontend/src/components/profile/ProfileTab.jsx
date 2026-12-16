import React, { useState } from 'react';
import {
  UserCheck,
  RefreshCw,
  Save,
  FileCheck,
  Zap,
  Briefcase,
  GraduationCap,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import CvSyncSection from './CvSyncSection';
import { PersonalDetailsSection, TechnicalSkillsSection } from './PersonalAndSkillsSection';
import { ExperienceSection, EducationSection } from './ExperienceEducationSection';
import { ProfileSkeleton } from '../layout/Skeletons';

export default function ProfileTab({
  metaOptions,
  profileForm,
  setProfileForm,
  resumes,
  selectedResume,
  setSelectedResume,
  fileInputRef,
  uploadingResume,
  cvSyncStage = 'idle',
  switchingResumeId = null,
  initialLoading,
  handleUploadCV,
  handleActivateResume,
  handleSaveProfile,
  savingProfile,
  setActiveTab,
  handleAddSkill,
  handleRemoveSkill,
  handleSelectSkillOption,
  newSkillInput,
  setNewSkillInput,
  handleAddExperience,
  handleRemoveExperience,
  newExp,
  setNewExp,
  handleAddEducation,
  handleRemoveEducation,
  newEdu,
  setNewEdu,
}) {
  const [profileSection, setProfileSection] = useState('cv_sync');
  const [showAddExp, setShowAddExp] = useState(false);
  const [showAddEdu, setShowAddEdu] = useState(false);

  const navItems = [
    { id: 'cv_sync', label: 'CV & Summary', icon: FileCheck },
    { id: 'personal', label: 'Personal', icon: UserCheck },
    { id: 'skills', label: 'Skills', icon: Zap, count: (profileForm?.skills || []).length },
    { id: 'experience', label: 'Experience', icon: Briefcase, count: (profileForm?.experience || []).length },
    { id: 'education', label: 'Education', icon: GraduationCap, count: (profileForm?.education || []).length },
  ];

  if (initialLoading) {
    return <ProfileSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* Shared Hidden File Input for CV Uploads */}
      <input
        id="cv-file-upload"
        type="file"
        ref={fileInputRef}
        onChange={handleUploadCV}
        accept=".pdf,.docx,.doc,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/plain"
        className="sr-only"
        disabled={uploadingResume}
      />

      {/* Minimal Header + Horizontal Section Tabs */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#24195D]" />
              <span>1. CV &amp; Candidate Profile</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload your CV to auto-fill your profile, then inspect or adjust any section below.
            </p>
          </div>

          {uploadingResume ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-[#E7E6ED] text-[#24195D] border border-[#C4C7D8]">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Syncing CV...</span>
            </span>
          ) : selectedResume ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-[#E7E6ED] text-[#24195D] border border-[#C4C7D8]">
              <CheckCircle2 className="w-3 h-3" />
              <span className="truncate max-w-[200px] sm:max-w-xs">{selectedResume.file_name}</span>
            </span>
          ) : null}
        </div>

        {/* Clean Horizontal Section Switcher (Account Security moved to Top-Right User Menu) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-100">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isSelected = profileSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setProfileSection(item.id)}
                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#24195D] text-white shadow-2xs font-bold'
                    : 'text-slate-600 hover:bg-[#F2F3F7] hover:text-[#1F1952]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-[#24195D]'}`} />
                <span className="whitespace-nowrap">{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-[#E7E6ED] text-[#24195D]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Section Content */}
      <div>
        {profileSection === 'cv_sync' && (
          <CvSyncSection
            resumes={resumes}
            selectedResume={selectedResume}
            setSelectedResume={setSelectedResume}
            onActivateResume={handleActivateResume}
            switchingResumeId={switchingResumeId}
            uploadingResume={uploadingResume}
            cvSyncStage={cvSyncStage}
            profileForm={profileForm}
            onSwitchSection={setProfileSection}
          />
        )}

        {profileSection === 'personal' && (
          <PersonalDetailsSection profileForm={profileForm} setProfileForm={setProfileForm} />
        )}

        {profileSection === 'skills' && (
          <TechnicalSkillsSection
            metaOptions={metaOptions}
            profileForm={profileForm}
            handleAddSkill={handleAddSkill}
            handleRemoveSkill={handleRemoveSkill}
            handleSelectSkillOption={handleSelectSkillOption}
            newSkillInput={newSkillInput}
            setNewSkillInput={setNewSkillInput}
          />
        )}

        {profileSection === 'experience' && (
          <ExperienceSection
            experience={profileForm?.experience}
            showAddExp={showAddExp}
            setShowAddExp={setShowAddExp}
            newExp={newExp}
            setNewExp={setNewExp}
            handleAddExperience={handleAddExperience}
            handleRemoveExperience={handleRemoveExperience}
          />
        )}

        {profileSection === 'education' && (
          <EducationSection
            education={profileForm?.education}
            showAddEdu={showAddEdu}
            setShowAddEdu={setShowAddEdu}
            newEdu={newEdu}
            setNewEdu={setNewEdu}
            handleAddEducation={handleAddEducation}
            handleRemoveEducation={handleRemoveEducation}
          />
        )}
      </div>

      {/* Clean Save & Next Step Footer (Zero Yellow Friction) */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {selectedResume
            ? 'Your CV details are synced. Save edits anytime or proceed to Search & Rules.'
            : 'Upload a CV or fill your details manually, then continue to Search & Rules.'}
        </p>

        <div className="grid grid-cols-1 sm:flex items-center gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleSaveProfile}
            disabled={savingProfile}
            className="px-5 py-2.5 bg-[#24195D] hover:bg-[#1F1952] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm shadow-[#24195D]/15 transition-all cursor-pointer disabled:opacity-60"
          >
            {savingProfile ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
          </button>

          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('agent')}
              className="px-4 py-2.5 bg-[#1F1952] hover:bg-[#181344] text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Next: Search Setup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
