import React, { useState } from 'react';
import {
  Activity,
  Bot,
  RefreshCw,
  ShieldCheck,
  LayoutDashboard,
  Briefcase,
  CheckCircle2,
  UserCheck,
  Sliders,
  LogOut,
  Check,
  Menu,
  X,
  Sparkles,
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', desc: 'Workspace Overview & Quick Stats', icon: LayoutDashboard },
  { id: 'profile', label: '1. CV & Profile', shortLabel: 'CV', desc: 'Upload CV & Verify Candidate Facts', icon: UserCheck, stepKey: 'hasProfile' },
  { id: 'agent', label: '2. Search & Rules', shortLabel: 'Search', desc: 'Roles, Locations & Precision Thresholds', icon: Sliders, stepKey: 'hasSearch' },
  { id: 'execution', label: '3. Agent Execution', shortLabel: 'Agent', desc: 'Live Wave Pipeline & Execution History', icon: Activity, runItem: true, stepKey: 'hasJobs' },
  { id: 'jobs', label: '4. Validated Jobs', shortLabel: 'Jobs', desc: 'Pre-Screened Real Jobs With Official Links', icon: Briefcase, countKey: 'jobsCount' },
  { id: 'applications', label: '5. Applications', shortLabel: 'Apps', desc: 'Submitted & Self-Tracked Applications', icon: CheckCircle2, countKey: 'appsCount' },
];

export default function Navbar({
  activeTab,
  setActiveTab,
  isRunning,
  initialLoading,
  user,
  onLogout,
  stepStatus = {},
  counts = {},
  planStatus = null,
  onOpenUpgrade,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const completedSteps = [
    Boolean(stepStatus.hasCv),
    Boolean(stepStatus.hasProfile),
    Boolean(stepStatus.hasSearch),
    Boolean(stepStatus.hasJobs),
  ].filter(Boolean).length;

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMobileOpen(false);
  };

  const activeItem = MENU_ITEMS.find((m) => m.id === activeTab) || MENU_ITEMS[0];
  const userInitial = (user?.full_name || user?.email || 'U').trim().charAt(0).toUpperCase();

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between bg-[#F7FBFA] border-r border-[#D5E9E6] w-64">
      <div className="p-4 space-y-6 overflow-y-auto">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="bg-[#0F766E] text-white p-2 rounded-xl shadow-sm shadow-teal-900/15">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#134E4A] tracking-tight leading-none">
                JobPilot AI
              </h1>
              <span className="text-[10px] font-semibold text-[#0F766E]">
                Verified Job Copilot
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-[#E8F5F3] cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Compact Progress Indicator */}
        <div className="px-3 py-2.5 rounded-xl bg-[#E8F5F3]/75 border border-[#D5E9E6] space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#134E4A]/75">Setup Progress</span>
            <span className="font-bold text-[#0F766E]">{completedSteps}/4</span>
          </div>
          <div className="w-full h-1.5 bg-[#D5E9E6] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0F766E] rounded-full transition-all duration-300"
              style={{ width: `${(completedSteps / 4) * 100}%` }}
            />
          </div>
        </div>

        <nav className="space-y-1">
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#134E4A]/45">
            Workflow
          </p>
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const count = item.countKey ? counts[item.countKey] : null;
            const isStepDone = item.stepKey ? Boolean(stepStatus[item.stepKey]) : false;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0F766E] text-white shadow-sm shadow-teal-900/15 font-bold'
                    : 'text-[#134E4A]/75 hover:bg-[#E8F5F3]/80 hover:text-[#134E4A]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#0F766E]/65'}`} />
                  <span className="truncate">{item.label}</span>
                </span>

                {item.runItem && isRunning ? (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E8F5F3] text-[#0F766E]'
                    }`}
                  >
                    <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                    <span>Live</span>
                  </span>
                ) : count !== null && count !== undefined ? (
                  initialLoading ? (
                    <span className="w-6 h-4 rounded-full bg-[#D5E9E6] animate-pulse" />
                  ) : (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E8F5F3] text-[#134E4A]'
                      }`}
                    >
                      {count}
                    </span>
                  )
                ) : isStepDone ? (
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E8F5F3] text-[#0F766E]'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {user ? (
        <div className="p-4 border-t border-[#D5E9E6] bg-[#EFF7F6]/80 space-y-2.5">
          {planStatus && (
            <div className="p-2.5 rounded-xl bg-white border border-[#D5E9E6] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#134E4A] truncate">{planStatus.plan_name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenUpgrade?.('');
                  }}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#E8F5F3] hover:bg-teal-100 text-[#0F766E] cursor-pointer"
                >
                  {planStatus.plan_tier === 'pro' ? 'Pro' : 'Upgrade'}
                </button>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>
                  Runs: {planStatus.daily_runs_used}/{planStatus.daily_runs_limit}
                  {planStatus.extra_run_credits > 0 ? ` (+${planStatus.extra_run_credits})` : ''}
                </span>
                <span>
                  CVs: {planStatus.cv_used}/{planStatus.cv_limit}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#E8F5F3] text-[#0F766E] font-bold text-xs flex items-center justify-center shrink-0 border border-[#B7DCD6]">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#134E4A] truncate">{user.full_name}</p>
              <p className="text-[10px] text-[#134E4A]/65 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-[#D5E9E6]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      ) : initialLoading ? (
        <div className="p-4 border-t border-[#D5E9E6] bg-[#EFF7F6]/80 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#D5E9E6] animate-pulse shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-24 rounded bg-[#D5E9E6] animate-pulse" />
              <div className="h-2.5 w-32 rounded bg-[#D5E9E6] animate-pulse" />
            </div>
          </div>
          <div className="h-8 w-full rounded-xl bg-[#D5E9E6]/80 animate-pulse" />
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3F9F8] text-slate-800 font-sans">
      <aside className="hidden md:block sticky top-0 h-screen shrink-0 z-30">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">
            <SidebarContent />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white/85 backdrop-blur-md border-b border-[#D5E9E6] sticky top-0 z-20 h-14 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 -ml-1.5 rounded-lg text-[#134E4A] hover:bg-[#E8F5F3] cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#134E4A] truncate leading-tight">
                {activeItem.label}
              </h2>
              {activeItem.desc && (
                <p className="hidden sm:block text-[11px] text-[#134E4A]/60 truncate">
                  {activeItem.desc}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={() => handleSelectTab('execution')}
                className="flex items-center gap-1.5 text-xs px-2.5 sm:px-3 py-1 rounded-full border bg-[#E8F5F3] hover:bg-teal-100 border-[#B7DCD6] text-[#0F766E] cursor-pointer transition-colors"
                title="Open live agent execution progress"
              >
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                <span className="font-semibold sm:hidden">Live</span>
                <span className="font-semibold hidden sm:inline">Validating Live Jobs...</span>
              </button>
            ) : initialLoading ? (
              <div className="flex items-center gap-1.5 text-xs px-2.5 sm:px-3 py-1 rounded-full border bg-[#F3F9F8] border-[#D5E9E6] text-[#134E4A]/70">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                <span className="font-semibold sm:hidden">Sync</span>
                <span className="font-semibold hidden sm:inline">Syncing Workspace...</span>
              </div>
            ) : null}
            <div className="flex items-center gap-1.5 text-[11px] text-[#0F766E] bg-[#E8F5F3] border border-[#B7DCD6] px-2 sm:px-2.5 py-1 rounded-full font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
              <span className="hidden sm:inline">Verified Real Feeds</span>
            </div>
            {planStatus && onOpenUpgrade && (
              <button
                type="button"
                onClick={() => onOpenUpgrade('')}
                className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#0F766E] hover:bg-teal-800 text-white cursor-pointer transition-colors"
                title="View plan limits & upgrade options"
              >
                <Sparkles className="w-3 h-3" />
                <span>{planStatus.plan_tier === 'pro' ? 'Pro' : 'Plans'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-5 sm:gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
