import React, { useState } from 'react';
import {
  UserCheck,
  Upload,
  RefreshCw,
  Save,
  ShieldCheck,
  FileCheck,
  Zap,
  Briefcase,
  GraduationCap,
  ArrowRight,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import CvSyncSection from './CvSyncSection';
import { PersonalDetailsSection, TechnicalSkillsSection } from './PersonalAndSkillsSection';
import { ExperienceSection, EducationSection } from './ExperienceEducationSection';
import SecuritySection from './SecuritySection';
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
  initialLoading,
  handleUploadCV,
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
  user,
  handleChangePassword,
  onEmailVerified,
  showToast,
}) {
  const [profileSection, setProfileSection] = useState('cv_sync');
  const [showAddExp, setShowAddExp] = useState(false);
  const [showAddEdu, setShowAddEdu] = useState(false);

  const needsVerification = Boolean(selectedResume && selectedResume.parsed_facts?.status !== 'confirmed');

  const navItems = [
    { id: 'cv_sync', label: 'CV File & Sync', icon: FileCheck, badge: selectedResume ? 'Uploaded' : 'Empty' },
    { id: 'personal', label: 'Personal Details', icon: UserCheck, badge: profileForm?.full_name ? 'Ready' : 'Required' },
    { id: 'skills', label: 'Technical Skills', icon: Zap, badge: `${(profileForm?.skills || []).length}` },
    { id: 'experience', label: 'Work Experience', icon: Briefcase, badge: `${(profileForm?.experience || []).length}` },
    { id: 'education', label: 'Education', icon: GraduationCap, badge: `${(profileForm?.education || []).length}` },
    { id: 'security', label: 'Account Security', icon: Lock },
  ];

  if (initialLoading) {
    return <ProfileSkeleton />;
  }

  return (
    <div className="space-y-5">
      {uploadingResume && (
        <div className="p-3.5 rounded-xl bg-[#E8F5F3] border border-[#B7DCD6] text-[#134E4A] text-xs font-semibold flex items-center gap-2.5 animate-fadeIn">
          <RefreshCw className="w-4 h-4 animate-spin text-[#0F766E] shrink-0" />
          <span>Parsing your CV without hallucination and syncing profile draft...</span>
        </div>
      )}
      {/* Unified Step 1 Header & Primary Action */}
      <div className="bg-white rounded-2xl border border-[#D5E9E6] p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#0F766E]" />
              <span>Step 1: CV &amp; Profile</span>
            </h2>
            {selectedResume && (
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 border ${
                  needsVerification
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-[#E8F5F3] text-[#0F766E] border-[#B7DCD6]'
                }`}
              >
                {needsVerification ? (
                  <ShieldCheck className="w-3 h-3 text-amber-600" />
                ) : (
                  <CheckCircle2 className="w-3 h-3 text-[#0F766E]" />
                )}
                <span className="truncate max-w-[200px] sm:max-w-none">
                  {selectedResume.file_name} • {needsVerification ? 'Review & Save to Verify' : 'Verified'}
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Upload your CV, verify extracted skills and experience, then click Save &amp; Verify before searching jobs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <input
            id="cv-file-upload"
            type="file"
            ref={fileInputRef}
            onChange={handleUploadCV}
            accept=".pdf,.docx,.doc,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/plain"
            className="sr-only"
            disabled={uploadingResume}
          />
          <label
            htmlFor="cv-file-upload"
            aria-disabled={uploadingResume}
            className={`w-full md:w-auto px-4 py-2.5 sm:py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all border border-[#D5E9E6] ${
              uploadingResume ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-slate-600" />
            <span>{uploadingResume ? 'Parsing CV...' : selectedResume ? 'Replace CV' : 'Upload CV'}</span>
          </label>
        </div>
      </div>

      {/* Responsive Horizontal Pill Nav (Mobile) + Two-Column Layout (Desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="md:col-span-4 lg:col-span-3">
          <div className="bg-white rounded-2xl border border-[#D5E9E6] p-2 shadow-sm flex md:flex-col overflow-x-auto no-scrollbar gap-1 md:space-y-1 md:gap-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isSelected = profileSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setProfileSection(item.id)}
                  className={`shrink-0 md:w-full text-left px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#E8F5F3] text-[#134E4A] border border-[#B7DCD6] shadow-2xs font-bold'
                      : 'text-slate-600 hover:bg-[#F3F9F8] hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#0F766E]' : 'text-slate-400'}`} />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        isSelected
                          ? 'bg-[#0F766E] text-white'
                          : item.badge === 'Empty' || item.badge === 'Required'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {setActiveTab && (
              <div className="hidden md:block pt-2 mt-2 border-t border-slate-100 px-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('agent')}
                  className="w-full px-3 py-2 rounded-xl bg-[#F3F9F8] hover:bg-[#E8F5F3] text-slate-700 hover:text-[#134E4A] border border-[#D5E9E6] hover:border-[#B7DCD6] text-[11px] font-semibold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span>Next: Step 2 Rules</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-8 lg:col-span-9">
          {profileSection === 'cv_sync' && (
            <CvSyncSection
              resumes={resumes}
              selectedResume={selectedResume}
              setSelectedResume={setSelectedResume}
              fileInputRef={fileInputRef}
              uploadingResume={uploadingResume}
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

          {profileSection === 'security' && (
            <SecuritySection
              user={user}
              onChangePassword={handleChangePassword}
              onEmailVerified={onEmailVerified}
              showToast={showToast}
            />
          )}
        </div>
      </div>

      {/* Bottom Save & Next Step Footer */}
      <div className="bg-white rounded-2xl border border-[#D5E9E6] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {needsVerification
            ? 'Review your extracted CV details above, then click Save & Verify to confirm.'
            : 'Save any profile or skill updates before continuing to Search Setup.'}
        </p>

        <div className="grid grid-cols-1 sm:flex items-center gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleSaveProfile}
            disabled={savingProfile}
            className={`px-5 py-2.5 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer ${
              needsVerification
                ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20'
                : 'bg-[#0F766E] hover:bg-teal-800 text-white shadow-teal-900/15'
            }`}
          >
            {savingProfile ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>
              {savingProfile
                ? 'Saving...'
                : needsVerification
                ? 'Save & Verify Profile'
                : 'Save Changes'}
            </span>
          </button>

          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('agent')}
              className="px-4 py-2.5 bg-[#134E4A] hover:bg-teal-900 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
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
