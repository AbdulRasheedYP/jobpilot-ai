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
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import CvSyncSection from './CvSyncSection';
import { PersonalDetailsSection, TechnicalSkillsSection } from './PersonalAndSkillsSection';
import { ExperienceSection, EducationSection } from './ExperienceEducationSection';

export default function ProfileTab({
  metaOptions,
  profileForm,
  setProfileForm,
  resumes,
  selectedResume,
  setSelectedResume,
  fileInputRef,
  uploadingResume,
  handleUploadCV,
  handleConfirmResume,
  confirmingResume,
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
    { id: 'cv_sync', label: 'CV File & Sync', icon: FileCheck, badge: selectedResume ? 'Active' : 'Empty' },
    { id: 'personal', label: 'Personal Details', icon: UserCheck, badge: profileForm?.full_name ? 'Filled' : 'Required' },
    { id: 'skills', label: 'Technical Skills', icon: Zap, badge: `${(profileForm?.skills || []).length}` },
    { id: 'experience', label: 'Work Experience', icon: Briefcase, badge: `${(profileForm?.experience || []).length}` },
    { id: 'education', label: 'Education Credentials', icon: GraduationCap, badge: `${(profileForm?.education || []).length}` },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600" />
            <span>Step 1: CV &amp; Profile Verification</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Upload your CV and review extracted details using the section menu below before running job validation.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleUploadCV}
            accept=".pdf,.docx,.txt"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingResume}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200"
          >
            <Upload className="w-3.5 h-3.5 text-slate-600" />
            <span>{uploadingResume ? 'Parsing CV...' : 'Import / Replace CV'}</span>
          </button>

          <button
            onClick={handleSaveProfile}
            disabled={savingProfile}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
          >
            {savingProfile ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savingProfile ? 'Saving Profile...' : 'Save Profile'}</span>
          </button>

          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('agent')}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Next: Search Setup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="text-xs text-emerald-900">
            <span className="font-bold">Active CV Source: </span>
            {selectedResume ? (
              <span>
                <strong className="text-slate-900">{selectedResume.file_name}</strong> (Auto-populated into profile draft)
              </span>
            ) : (
              <span className="text-amber-800">No CV file uploaded yet. Form is in manual entry mode.</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {selectedResume && selectedResume.parsed_facts?.status !== 'confirmed' && (
            <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full border border-amber-200">
              Pending Verification
            </span>
          )}
          <span className="text-[11px] font-semibold text-emerald-700 bg-white/70 px-2.5 py-1 rounded-full border border-emerald-200 self-start sm:self-auto">
            Zero-Hallucination Active
          </span>
        </div>
      </div>

      {selectedResume && selectedResume.parsed_facts?.status !== 'confirmed' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-900">
            <span className="font-bold block">Step 1 Verification Required: Confirm Extracted CV Facts</span>
            <span className="text-amber-800">
              Review your Skills ({(profileForm?.skills || []).length}), Experience ({(profileForm?.experience || []).length}), and Education ({(profileForm?.education || []).length}) below, edit anything inaccurate, then confirm before searching jobs.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleConfirmResume && handleConfirmResume(selectedResume.id)}
            disabled={confirmingResume}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shrink-0 shadow-sm cursor-pointer disabled:opacity-60"
          >
            {confirmingResume ? 'Confirming...' : 'Confirm & Verify CV Facts'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-4 lg:col-span-3 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-sm space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isSelected = profileSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setProfileSection(item.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 shadow-2xs font-bold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isSelected ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>How it works</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Your confirmed skills, roles, and locations directly drive the 5-factor scoring engine. Save your changes to immediately re-rank all jobs.
            </p>
          </div>
        </div>

        <div className="md:col-span-8 lg:col-span-9 space-y-6">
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

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Save confirmed skills, experience, and education before moving to Step 2.
            </span>
            <div className="flex items-center gap-2.5">
              <button
                onClick={handleSaveProfile}
                disabled={savingProfile}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
              >
                {savingProfile ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{savingProfile ? 'Saving Profile...' : 'Save Profile'}</span>
              </button>
              {setActiveTab && (
                <button
                  type="button"
                  onClick={() => setActiveTab('agent')}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>Step 2: Search Setup</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
