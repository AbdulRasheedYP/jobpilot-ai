import React, { useEffect, useRef, useState } from 'react';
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
  Sun,
  Moon,
  ChevronDown,
  Lock,
  User,
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', desc: 'Workspace Overview & Quick Stats', icon: LayoutDashboard },
  { id: 'profile', label: '1. CV & Profile', shortLabel: 'CV', desc: 'Upload CV & Review Candidate Details', icon: UserCheck, stepKey: 'hasProfile' },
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
  darkMode = false,
  onToggleDarkMode,
  onOpenSecurity,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen]);

  const completedSteps = [
    Boolean(stepStatus.hasCv),
    Boolean(stepStatus.hasProfile),
    Boolean(stepStatus.hasSearch),
    Boolean(stepStatus.hasJobs),
  ].filter(Boolean).length;

  // Highlight only the first incomplete step so new users immediately know where to click
  const nextRecommendedTab = !stepStatus.hasCv || !stepStatus.hasProfile
    ? 'profile'
    : !stepStatus.hasSearch
    ? 'agent'
    : !stepStatus.hasJobs
    ? 'execution'
    : null;

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMobileOpen(false);
    setProfileMenuOpen(false);
  };

  const activeItem = MENU_ITEMS.find((m) => m.id === activeTab) || MENU_ITEMS[0];
  const userInitial = (user?.full_name || user?.email || 'U').trim().charAt(0).toUpperCase();
  const displayName = user?.full_name || user?.email?.split('@')[0] || 'Account';

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between bg-[#F7F7FA] border-r border-[#D6D5E3] w-64">
      <div className="p-4 space-y-6 overflow-y-auto">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="bg-[#24195D] text-white p-2 rounded-xl shadow-sm shadow-[#24195D]/15">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#1F1952] tracking-tight leading-none">
                JobPilot AI
              </h1>
              <span className="text-[10px] font-semibold text-[#24195D]">
                Verified Job Copilot
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-[#E7E6ED] cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Compact Progress Indicator */}
        <div className="px-3 py-2.5 rounded-xl bg-[#E7E6ED]/75 border border-[#D6D5E3] space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#1F1952]/75">Setup Progress</span>
            <span className="font-bold text-[#24195D]">{completedSteps}/4</span>
          </div>
          <div className="w-full h-1.5 bg-[#D6D5E3] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#24195D] rounded-full transition-all duration-300"
              style={{ width: `${(completedSteps / 4) * 100}%` }}
            />
          </div>
        </div>

        <nav className="space-y-1">
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#1F1952]/45">
            Workflow
          </p>
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const count = item.countKey ? counts[item.countKey] : null;
            const isStepDone = item.stepKey ? Boolean(stepStatus[item.stepKey]) : false;
            const isNextHighlight = nextRecommendedTab === item.id && !active && !isStepDone;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#24195D] text-white shadow-sm shadow-[#24195D]/15 font-bold'
                    : isNextHighlight
                    ? 'bg-[#E7E6ED] text-[#1F1952] border border-[#A8A4C6] font-bold'
                    : 'text-[#1F1952]/75 hover:bg-[#E7E6ED]/80 hover:text-[#1F1952]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#24195D]/75'}`} />
                  <span className="truncate">{item.label}</span>
                </span>

                {item.runItem && isRunning ? (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E7E6ED] text-[#24195D]'
                    }`}
                  >
                    <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                    <span>Live</span>
                  </span>
                ) : count !== null && count !== undefined ? (
                  initialLoading ? (
                    <span className="w-6 h-4 rounded-full bg-[#D6D5E3] animate-pulse" />
                  ) : (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E7E6ED] text-[#1F1952]'
                      }`}
                    >
                      {count}
                    </span>
                  )
                ) : isStepDone ? (
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E7E6ED] text-[#24195D]'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" />
                  </span>
                ) : isNextHighlight ? (
                  <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#24195D] text-white shrink-0">
                    Start
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Clean Plan Usage Footer (Profile & Sign Out moved to Top-Right Bar) */}
      {planStatus && (
        <div className="p-3.5 border-t border-[#D6D5E3] bg-[#ECEBF2]/80">
          <div className="p-2.5 rounded-xl bg-white border border-[#D6D5E3] space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#1F1952] truncate">{planStatus.plan_name}</span>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenUpgrade?.('');
                }}
                className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#E7E6ED] hover:bg-[#DDDCE8] text-[#24195D] cursor-pointer"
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
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F2F3F7] text-slate-800 font-sans">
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
        <header className="bg-white/85 backdrop-blur-md border-b border-[#D6D5E3] sticky top-0 z-20 h-14 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 -ml-1.5 rounded-lg text-[#1F1952] hover:bg-[#E7E6ED] cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#1F1952] truncate leading-tight">
                {activeItem.label}
              </h2>
              {activeItem.desc && (
                <p className="hidden sm:block text-[11px] text-[#1F1952]/60 truncate">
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
                className="flex items-center gap-1.5 text-xs px-2.5 sm:px-3 py-1 rounded-full border bg-[#E7E6ED] hover:bg-[#DDDCE8] border-[#C4C7D8] text-[#24195D] cursor-pointer transition-colors"
                title="Open live agent execution progress"
              >
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#24195D]" />
                <span className="font-semibold sm:hidden">Live</span>
                <span className="font-semibold hidden sm:inline">Validating Live Jobs...</span>
              </button>
            ) : initialLoading ? (
              <div className="flex items-center gap-1.5 text-xs px-2.5 sm:px-3 py-1 rounded-full border bg-[#F2F3F7] border-[#D6D5E3] text-[#1F1952]/70">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#24195D]" />
                <span className="font-semibold sm:hidden">Sync</span>
                <span className="font-semibold hidden sm:inline">Syncing...</span>
              </div>
            ) : null}

            {planStatus && onOpenUpgrade && (
              <button
                type="button"
                onClick={() => onOpenUpgrade('')}
                className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full bg-[#24195D] hover:bg-[#1F1952] text-white cursor-pointer transition-colors"
                title="View plan limits & upgrade options"
              >
                <Sparkles className="w-3 h-3" />
                <span className="hidden sm:inline">{planStatus.plan_tier === 'pro' ? 'Pro' : 'Plans'}</span>
              </button>
            )}

            {/* Dark Mode Toggle */}
            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={darkMode ? 'Light mode' : 'Dark mode'}
                className="p-2 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7] hover:bg-[#E7E6ED] text-[#1F1952] cursor-pointer transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#24195D]" />}
              </button>
            )}

            {/* Top-Right User Profile & Account Security Menu */}
            {user ? (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-label="User account menu"
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#D6D5E3] bg-white hover:bg-[#F2F3F7] text-[#1F1952] cursor-pointer transition-colors shadow-2xs"
                >
                  <div className="w-7 h-7 rounded-lg bg-[#E7E6ED] text-[#24195D] font-bold text-xs flex items-center justify-center border border-[#C4C7D8] shrink-0">
                    {userInitial}
                  </div>
                  <span className="hidden sm:block text-xs font-semibold max-w-[130px] truncate">
                    {displayName}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      profileMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#D6D5E3] shadow-xl py-1.5 z-50 animate-fadeIn"
                  >
                    <div className="px-3.5 py-2.5 border-b border-slate-100">
                      <p className="text-xs font-bold text-[#1F1952] truncate">{user.full_name || displayName}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{user.email}</p>
                      <span
                        className={`mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          user.email_verified
                            ? 'bg-[#E7E6ED] text-[#24195D]'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <ShieldCheck className="w-2.5 h-2.5" />
                        <span>{user.email_verified ? 'Verified Account' : 'Email Unverified'}</span>
                      </span>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelectTab('profile')}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 hover:bg-[#E7E6ED] hover:text-[#1F1952] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <User className="w-4 h-4 text-[#24195D]" />
                        <span>Candidate Profile</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenSecurity?.();
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 hover:bg-[#E7E6ED] hover:text-[#1F1952] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Lock className="w-4 h-4 text-[#24195D]" />
                        <span>Account &amp; Security</span>
                      </button>
                    </div>

                    <div className="p-1.5 border-t border-slate-100">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout?.();
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : initialLoading ? (
              <div className="w-24 h-8 rounded-xl bg-[#E7E6ED] animate-pulse" />
            ) : null}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-5 sm:gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
