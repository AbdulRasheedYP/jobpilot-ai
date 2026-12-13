import React, { useState } from 'react';
import { Sliders, RefreshCw, Save, Play, AlertCircle, Clock } from 'lucide-react';
import RoleSelectorSection from './RoleSelectorSection';
import LocationSelectorSection from './LocationSelectorSection';
import AgentAuditLog from './AgentAuditLog';

const WORK_MODE_OPTIONS = [
  { id: 'all', label: 'All (Remote & On-site)', modes: ['remote', 'onsite'] },
  { id: 'remote', label: 'Remote Only', modes: ['remote'] },
  { id: 'onsite', label: 'On-site (In-City)', modes: ['onsite'] },
];

const EXPERIENCE_LEVEL_OPTIONS = [
  { id: 'fresher', label: 'Fresher / Intern' },
  { id: 'junior', label: 'Junior (0–2 yrs)' },
  { id: 'mid', label: 'Mid-Level (2–5 yrs)' },
  { id: 'senior', label: 'Senior / Lead (5+ yrs)' },
];

const DEFAULT_DATE_FRESHNESS = [
  { days: 1, label: 'Today (24 Hours)' },
  { days: 3, label: 'Past 3 Days' },
  { days: 7, label: 'Past 7 Days (Recommended)' },
  { days: 30, label: 'Past 30 Days' },
];

export default function AgentSettingsTab({
  metaOptions,
  prefForm,
  setPrefForm,
  handleSavePreferences,
  handleSaveAndTriggerAgent,
  savingProfile,
  isRunning,
  activeRun,
  agentLogs,
  fetchRunsAndLogs,
  setActiveTab,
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
}) {
  const [validationErrors, setValidationErrors] = useState({});
  const [selectedCategory, setSelectedCategory] = useState('All');

  const clearError = (field) => setValidationErrors((prev) => ({ ...prev, [field]: null }));

  const validateForm = () => {
    const errs = {};
    if (!(prefForm.target_roles || []).some((r) => r && r.trim())) {
      errs.target_roles = 'Please add at least one Target Role.';
    }
    if (!prefForm.work_modes || prefForm.work_modes.length === 0) {
      errs.work_modes = 'Please select a Work Mode (All, Remote Only, or On-site).';
    }
    if (!prefForm.experience_levels || prefForm.experience_levels.length === 0) {
      errs.experience_levels = 'Please select at least one Experience Level.';
    }
    if (!(prefForm.target_countries || []).some((l) => l && l.trim())) {
      errs.target_countries = 'Please add at least one Target Search Location.';
    }
    if (!prefForm.posted_within_days) {
      errs.posted_within_days = 'Please select a Date Posted filter.';
    }
    setValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const dateOptions = metaOptions?.date_freshness?.length
    ? metaOptions.date_freshness.filter((opt) => [1, 3, 7, 30].includes(opt.days))
    : DEFAULT_DATE_FRESHNESS;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-emerald-600" />
              <span>Step 2: Search Criteria &amp; Validation Rules</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Set target roles, locations, work modes, freshness, and minimum CV match threshold to validate real job feeds.
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => validateForm() && handleSavePreferences()}
              disabled={savingProfile || isRunning}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200"
            >
              {savingProfile ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Filters</span>
            </button>
            <button
              onClick={() => validateForm() && handleSaveAndTriggerAgent()}
              disabled={isRunning}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
            >
              {isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
              <span>{isRunning ? 'Scanning & Validating...' : 'Find & Validate Real Jobs'}</span>
            </button>
          </div>
        </div>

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

        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800">Work Mode</label>
            <span className="text-slate-400 text-[11px]">Directly filters live job search APIs</span>
          </div>
          <div
            className={`flex flex-wrap items-center gap-2 p-1.5 rounded-xl border transition-all ${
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
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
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

        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800">Experience Level</label>
            <span className="text-slate-400 text-[11px]">Used by Step 2 Profile Eligibility Gate</span>
          </div>
          <div
            className={`flex flex-wrap items-center gap-2 p-1.5 rounded-xl border transition-all ${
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
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                    selected
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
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

        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800">Date Posted Filter</label>
            <span className="text-slate-400 text-[11px]">Filters out jobs posted earlier than selected threshold</span>
          </div>
          <div
            className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-1 rounded-xl border transition-all ${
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
                className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  prefForm.posted_within_days === opt.days
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs font-bold'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{opt.label}</span>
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

        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800">Minimum CV Match Score Threshold</label>
            <span className="font-black text-emerald-600 text-sm">{prefForm.min_match_score}%</span>
          </div>
          <input
            type="range"
            min="50"
            max="90"
            value={prefForm.min_match_score}
            onChange={(e) => setPrefForm({ ...prefForm, min_match_score: Number(e.target.value) })}
            className="w-full accent-emerald-600 cursor-pointer"
          />
          <span className="text-[11px] text-slate-400 block">
            Only real jobs passing all validation steps AND scoring {prefForm.min_match_score}%+ will appear in Validated Jobs.
          </span>
        </div>

        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800">Max Validated Jobs per Run</label>
            <span className="text-slate-400 text-[11px]">Early-stops API waves once top matches are found</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[10, 20, 25, 50].map((cap) => {
              const active = (Number(prefForm.max_results) || 25) === cap;
              return (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setPrefForm({ ...prefForm, max_results: cap })}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-2xs font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Top {cap}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <AgentAuditLog
        isRunning={isRunning}
        activeRun={activeRun}
        agentLogs={agentLogs}
        fetchRunsAndLogs={fetchRunsAndLogs}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}
