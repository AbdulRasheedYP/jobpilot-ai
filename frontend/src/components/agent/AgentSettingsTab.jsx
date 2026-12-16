import React, { useState } from 'react';
import { Sliders, RefreshCw, Save, Play, AlertCircle, Clock } from 'lucide-react';
import RoleSelectorSection from './RoleSelectorSection';
import LocationSelectorSection from './LocationSelectorSection';
import { SettingsSkeleton } from '../layout/Skeletons';

const WORK_MODE_OPTIONS = [
  { id: 'all', label: 'All (Remote & On-site)', modes: ['remote', 'onsite'] },
  { id: 'remote', label: 'Remote Only', modes: ['remote'] },
  { id: 'onsite', label: 'On-site (In-City)', modes: ['onsite'] },
];

const EXPERIENCE_LEVEL_OPTIONS = [
  { id: 'fresher', label: 'Fresher / Intern' },
  { id: 'junior', label: 'Junior (0–2 yrs)' },
  { id: 'mid', label: 'Mid (2–5 yrs)' },
  { id: 'senior', label: 'Senior (5+ yrs)' },
];

const DEFAULT_DATE_FRESHNESS = [
  { days: 1, label: '24 Hours' },
  { days: 3, label: '3 Days' },
  { days: 7, label: '7 Days' },
  { days: 30, label: '30 Days' },
];

export default function AgentSettingsTab({
  metaOptions,
  prefForm,
  setPrefForm,
  handleSavePreferences,
  handleSaveAndTriggerAgent,
  savingProfile,
  initialLoading,
  isRunning,
  handleAddRole,
  handleRemoveRole,
  handleSelectRoleOption,
  newRoleInput,
  setNewRoleInput,
  handleAddLocation,
  handleRemoveLocation,
  handleSelectLocationOption,
  newLocationInput,
  setNewLocationInput,
  prefErrors,
  setPrefErrors,
}) {
  const validationErrors = prefErrors || {};
  const [selectedCategory, setSelectedCategory] = useState('All');

  const clearError = (field) => {
    if (setPrefErrors) {
      setPrefErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const dateOptions = metaOptions?.date_freshness?.length
    ? metaOptions.date_freshness.filter((opt) => [1, 3, 7, 30].includes(opt.days))
    : DEFAULT_DATE_FRESHNESS;

  if (initialLoading) {
    return <SettingsSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Clean Step 2 Header */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-[#24195D]" />
            <span>Step 2: Search Criteria &amp; Validation Rules</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select your target roles, global locations, and filters below — then save or launch live job validation at the bottom.
          </p>
        </div>
        <div className="text-[11px] font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-600">
          {(prefForm.target_roles || []).length} Roles • {(prefForm.target_countries || []).length} Locations
        </div>
      </div>

      {/* Balanced 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left Column: Roles & Locations Pickers */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-6 shadow-sm space-y-6">
          <RoleSelectorSection
            metaOptions={metaOptions}
            targetRoles={prefForm.target_roles}
            newRoleInput={newRoleInput}
            setNewRoleInput={setNewRoleInput}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            onAddRole={(e) => {
              handleAddRole(e);
              clearError('target_roles');
            }}
            onRemoveRole={handleRemoveRole}
            onSelectRoleOption={(role) => {
              handleSelectRoleOption(role);
              clearError('target_roles');
            }}
            error={validationErrors.target_roles}
            onClearError={() => clearError('target_roles')}
          />

          <LocationSelectorSection
            metaOptions={metaOptions}
            targetCountries={prefForm.target_countries}
            newLocationInput={newLocationInput}
            setNewLocationInput={setNewLocationInput}
            onAddLocation={(e) => {
              handleAddLocation(e);
              clearError('target_countries');
            }}
            onRemoveLocation={handleRemoveLocation}
            onSelectLocationOption={(loc) => {
              handleSelectLocationOption(loc);
              clearError('target_countries');
            }}
            error={validationErrors.target_countries}
            onClearError={() => clearError('target_countries')}
          />
        </div>

        {/* Right Column: Precision Rules, Threshold & Budget Controls */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#D6D5E3] p-6 shadow-sm space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">Eligibility &amp; Budget Controls</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Sent straight to live job APIs &amp; Pre-DB Validator.
            </p>
          </div>

          {/* Work Mode */}
          <div className="space-y-2 text-xs">
            <label className="font-bold text-slate-800 block">Work Mode</label>
            <div
              className={`grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2 p-1 rounded-xl border transition-all ${
                validationErrors.work_modes ? 'border-rose-400 bg-rose-50/20' : 'border-transparent'
              }`}
            >
              {WORK_MODE_OPTIONS.map((opt) => {
                const curr = prefForm.work_modes || [];
                const active =
                  opt.modes.length === 2
                    ? curr.includes('remote') && curr.includes('onsite')
                    : curr.length === 1 && curr[0] === opt.modes[0];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPrefForm({ ...prefForm, work_modes: opt.modes });
                      clearError('work_modes');
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left cursor-pointer transition-all ${
                      active
                        ? 'bg-[#E7E6ED] border-[#A8A4C6] text-[#1F1952] shadow-2xs font-bold'
                        : 'bg-[#F2F3F7] border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {validationErrors.work_modes && (
              <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{validationErrors.work_modes}</span>
              </p>
            )}
          </div>

          {/* Experience Level */}
          <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
            <label className="font-bold text-slate-800 block">Experience Level</label>
            <div
              className={`grid grid-cols-2 gap-2 p-1 rounded-xl border transition-all ${
                validationErrors.experience_levels ? 'border-rose-400 bg-rose-50/20' : 'border-transparent'
              }`}
            >
              {EXPERIENCE_LEVEL_OPTIONS.map((lvl) => {
                const selected = (prefForm.experience_levels || []).includes(lvl.id);
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      const curr = prefForm.experience_levels || [];
                      const next = selected ? curr.filter((x) => x !== lvl.id) : [...curr, lvl.id];
                      setPrefForm({ ...prefForm, experience_levels: next });
                      clearError('experience_levels');
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                      selected
                        ? 'bg-[#E7E6ED] border-[#A8A4C6] text-[#1F1952] shadow-2xs font-bold'
                        : 'bg-[#F2F3F7] border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>
            {validationErrors.experience_levels && (
              <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{validationErrors.experience_levels}</span>
              </p>
            )}
          </div>

          {/* Date Posted */}
          <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
            <label className="font-bold text-slate-800 block">Date Posted Window</label>
            <div
              className={`grid grid-cols-2 gap-2 p-1 rounded-xl border transition-all ${
                validationErrors.posted_within_days ? 'border-rose-400 bg-rose-50/20' : 'border-transparent'
              }`}
            >
              {dateOptions.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => {
                    setPrefForm({ ...prefForm, posted_within_days: opt.days });
                    clearError('posted_within_days');
                  }}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    prefForm.posted_within_days === opt.days
                      ? 'bg-[#E7E6ED] border-[#A8A4C6] text-[#1F1952] shadow-2xs font-bold'
                      : 'bg-[#F2F3F7] border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
            {validationErrors.posted_within_days && (
              <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{validationErrors.posted_within_days}</span>
              </p>
            )}
          </div>

          {/* Minimum CV Match Score */}
          <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800">Minimum CV Match Score</label>
              <span className="font-black text-[#24195D] text-sm">{prefForm.min_match_score}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="90"
              value={prefForm.min_match_score}
              onChange={(e) => setPrefForm({ ...prefForm, min_match_score: Number(e.target.value) })}
              className="w-full accent-[#24195D] cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              {[
                { val: 50, label: '50% Broad' },
                { val: 65, label: '65% Balanced' },
                { val: 75, label: '75% Strong' },
                { val: 85, label: '85% Strict' },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => setPrefForm({ ...prefForm, min_match_score: preset.val })}
                  className={`py-1 px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer transition-colors ${
                    Number(prefForm.min_match_score) === preset.val
                      ? 'bg-[#E7E6ED] border-[#A8A4C6] text-[#1F1952]'
                      : 'bg-[#F2F3F7] border-[#D6D5E3] text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Max Validated Jobs per Run */}
          <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800">Max Validated Jobs / Run</label>
              <span className="text-[11px] text-slate-400">Free: Top 10 • Pro: Top 15</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[5, 10, 15].map((cap) => {
                const active = (Number(prefForm.max_results) || 10) === cap;
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => setPrefForm({ ...prefForm, max_results: cap })}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                      active
                        ? 'bg-[#E7E6ED] border-[#A8A4C6] text-[#1F1952] shadow-2xs font-bold'
                        : 'bg-[#F2F3F7] border-[#D6D5E3] text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Top {cap}{cap === 15 ? ' (Pro)' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Save & Launch Action Bar */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Ready? Save your search rules or run live validation across job portals now.
        </p>

        <div className="grid grid-cols-1 sm:flex items-center gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => handleSavePreferences()}
            disabled={savingProfile || isRunning}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-[#D6D5E3]"
          >
            {savingProfile ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Filters</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveAndTriggerAgent()}
            disabled={isRunning}
            className="px-5 py-2.5 bg-[#24195D] hover:bg-[#1F1952] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-md shadow-[#24195D]/15 transition-all cursor-pointer"
          >
            {isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
            <span>{isRunning ? 'Scanning & Validating...' : 'Find & Validate Real Jobs'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
