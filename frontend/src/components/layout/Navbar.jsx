import React from 'react';
import {
  Bot,
  RefreshCw,
  ShieldCheck,
  Activity,
  Briefcase,
  CheckCircle2,
  UserCheck,
  Sliders,
  LogOut,
  Check,
} from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'profile', label: '1. CV & Profile', icon: UserCheck },
  { id: 'agent', label: '2. Search & Validation', icon: Sliders },
  { id: 'jobs', label: '3. Validated Jobs', icon: Briefcase },
  { id: 'applications', label: '4. Applications Tracker', icon: CheckCircle2 },
];

export default function Navbar({
  activeTab,
  setActiveTab,
  isRunning,
  user,
  onLogout,
  stepStatus = {},
}) {
  const steps = [
    { id: 'cv', label: 'CV Uploaded', done: Boolean(stepStatus.hasCv), tab: 'profile' },
    { id: 'profile', label: 'Profile Confirmed', done: Boolean(stepStatus.hasProfile), tab: 'profile' },
    { id: 'search', label: 'Search Filters Set', done: Boolean(stepStatus.hasSearch), tab: 'agent' },
    { id: 'jobs', label: 'Validated Jobs Ready', done: Boolean(stepStatus.hasJobs), tab: 'jobs' },
  ];

  return (
    <>
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shadow-md">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                JobPilot AI
              </h1>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {isRunning && (
              <div className="flex items-center space-x-2 text-xs px-3 py-1.5 rounded-full border bg-emerald-50 border-emerald-200 text-emerald-800">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                <span className="font-semibold hidden sm:inline">Validating Live Jobs...</span>
              </div>
            )}
            <div className="hidden md:flex items-center space-x-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Zero Fake Data Guard</span>
            </div>

            {user && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="text-right hidden sm:block">
                  <p className="text-xs font-bold text-slate-800 leading-tight">{user.full_name}</p>
                  <p className="text-[10px] text-slate-500 leading-tight">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-200"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Navigation Tabs Bar */}
      <div className="bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-center items-center space-x-4 sm:space-x-8 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 py-3 px-2 border-b-2 font-medium text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-emerald-600 text-emerald-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step-by-Step SaaS Progress Strip */}
      <div className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-[11px]">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveTab(s.tab)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                s.done
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                  : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  s.done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s.done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
              </span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
