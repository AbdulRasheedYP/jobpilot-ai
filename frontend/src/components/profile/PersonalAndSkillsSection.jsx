import React from 'react';
import { UserCheck, Zap, X, Search, Plus } from 'lucide-react';

export function PersonalDetailsSection({ profileForm, setProfileForm }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-emerald-600" />
          <span>Personal &amp; Contact Information</span>
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          Contact details auto-extracted from your CV. Fill any missing fields or edit them as needed.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block text-slate-500 font-semibold mb-1">Full Name</label>
          <input
            type="text"
            value={profileForm.full_name}
            onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
            placeholder="e.g. Arjun Nair"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-xs"
          />
        </div>

        <div>
          <label className="block text-slate-500 font-semibold mb-1">Email Address</label>
          <input
            type="email"
            value={profileForm.email}
            onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
            placeholder="e.g. candidate@example.com"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-xs"
          />
        </div>

        <div>
          <label className="block text-slate-500 font-semibold mb-1">Phone Number</label>
          <input
            type="text"
            value={profileForm.phone}
            onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            placeholder="e.g. +91 9876543210"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-xs"
          />
        </div>

        <div>
          <label className="block text-slate-500 font-semibold mb-1">Current Base Location</label>
          <input
            type="text"
            value={profileForm.current_location}
            onChange={(e) => setProfileForm({ ...profileForm, current_location: e.target.value })}
            placeholder="e.g. Kochi, Kerala, India"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-xs"
          />
        </div>

        <div>
          <label className="block text-slate-500 font-semibold mb-1">Notice Period (Days)</label>
          <input
            type="number"
            min="0"
            value={profileForm.notice_period_days}
            onChange={(e) => setProfileForm({ ...profileForm, notice_period_days: e.target.value })}
            placeholder="0 (Immediate)"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-xs"
          />
        </div>

        <div className="flex items-center gap-2 pt-5">
          <input
            type="checkbox"
            id="sponsorshipReq"
            checked={profileForm.sponsorship_required}
            onChange={(e) => setProfileForm({ ...profileForm, sponsorship_required: e.target.checked })}
            className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
          />
          <label htmlFor="sponsorshipReq" className="text-xs text-slate-700 font-medium cursor-pointer">
            Visa Sponsorship Required
          </label>
        </div>
      </div>
    </div>
  );
}

export function TechnicalSkillsSection({
  metaOptions,
  profileForm,
  handleAddSkill,
  handleRemoveSkill,
  handleSelectSkillOption,
  newSkillInput,
  setNewSkillInput,
}) {
  const skills = profileForm?.skills || [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Zap className="w-5 h-5 text-emerald-600" />
            <span>Confirmed Technical Skills ({skills.length})</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Skills account for 40% of the match scoring weight.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 min-h-[50px] p-3 bg-slate-50 rounded-xl border border-slate-200">
        {skills.length > 0 ? (
          skills.map((rawSkill, sIdx) => {
            const skill =
              typeof rawSkill === 'string'
                ? rawSkill
                : rawSkill?.name || rawSkill?.skill || String(rawSkill || '');
            return (
              <span
                key={`${skill}-${sIdx}`}
                className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold px-2.5 py-1 rounded-lg text-xs flex items-center gap-1.5 shadow-2xs"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skill)}
                  className="text-emerald-500 hover:text-rose-600 cursor-pointer"
                  title="Remove skill"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })
        ) : (
          <span className="text-slate-400 text-xs italic">
            No skills listed yet. Add skills below or upload your CV to auto-extract.
          </span>
        )}
      </div>

      <form onSubmit={handleAddSkill} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={newSkillInput}
            onChange={(e) => setNewSkillInput(e.target.value)}
            placeholder="Type keyword to filter IT skills (e.g. FastAPI, Docker, React, PostgreSQL)..."
            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>
        <button
          type="submit"
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1 cursor-pointer shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Skill</span>
        </button>
      </form>

      <div className="pt-1 space-y-1.5">
        <span className="text-[11px] text-slate-500 font-semibold block">
          {newSkillInput.trim() ? `Matching Skills for "${newSkillInput}":` : 'Popular IT Skills (Click to add):'}
        </span>
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
          {(metaOptions?.skills || [])
            .filter((skill) => {
              const matchSearch = newSkillInput.trim()
                ? String(skill).toLowerCase().includes(newSkillInput.toLowerCase().trim())
                : true;
              const notAdded = !skills.some((s) => {
                const sStr = typeof s === 'string' ? s : s?.name || s?.skill || String(s || '');
                return sStr.toLowerCase() === String(skill).toLowerCase();
              });
              return matchSearch && notAdded;
            })
            .slice(0, newSkillInput.trim() ? 20 : 12)
            .map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => handleSelectSkillOption(skill)}
                className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 text-slate-700 text-[11px] font-medium rounded-lg border border-slate-200 transition-all cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3 h-3 text-slate-400" />
                <span>{skill}</span>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}
