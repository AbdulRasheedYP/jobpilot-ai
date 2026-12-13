import React, { useState } from 'react';
import {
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
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: '1. CV & Profile', icon: UserCheck, stepKey: 'hasProfile' },
  { id: 'agent', label: '2. Search & Validation', icon: Sliders, stepKey: 'hasSearch' },
  { id: 'jobs', label: '3. Validated Jobs', icon: Briefcase, countKey: 'jobsCount' },
  { id: 'applications', label: '4. Applications Tracker', icon: CheckCircle2, countKey: 'appsCount' },
];

export default function Navbar({
  activeTab,
  setActiveTab,
  isRunning,
  user,
  onLogout,
  stepStatus = {},
  counts = {},
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const steps = [
    { id: 'cv', label: 'CV Uploaded', done: Boolean(stepStatus.hasCv), tab: 'profile' },
    { id: 'profile', label: 'Profile Confirmed', done: Boolean(stepStatus.hasProfile), tab: 'profile' },
    { id: 'search', label: 'Search Criteria Set', done: Boolean(stepStatus.hasSearch), tab: 'agent' },
    { id: 'jobs', label: 'Validated Jobs Ready', done: Boolean(stepStatus.hasJobs), tab: 'jobs' },
  ];

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMobileOpen(false);
  };

  const activeItem = MENU_ITEMS.find((m) => m.id === activeTab) || MENU_ITEMS[0];
  const userInitial = (user?.full_name || user?.email || 'U').trim().charAt(0).toUpperCase();

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between bg-white border-r border-slate-200 w-64">
      {/* Top Brand + Menu */}
      <div className="p-4 space-y-6 overflow-y-auto">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shadow-md">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 tracking-tight leading-none">
                JobPilot AI
              </h1>
              <span className="text-[10px] font-semibold text-emerald-600">
                Validated Job SaaS
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Vertical Navigation Menu */}
        <nav className="space-y-1">
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Workspace Menu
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
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>

                {count !== null && count !== undefined ? (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                ) : isStepDone ? (
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      active ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Step-by-Step Checklist */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Validation Flow
          </p>
          <div className="space-y-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectTab(s.tab)}
                className="w-full flex items-center gap-2 text-left text-[11px] py-1 px-1.5 rounded-lg hover:bg-white transition-colors cursor-pointer"
              >
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                    s.done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {s.done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                </span>
                <span className={s.done ? 'text-slate-800 font-semibold' : 'text-slate-500'}>
                  {s.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom User Card & Sign Out */}
      {user && (
        <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0 border border-emerald-200">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 truncate">{user.full_name}</p>
              <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-slate-200"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-800 font-sans">
      {/* Desktop Sticky Left Sidebar */}
      <aside className="hidden md:block sticky top-0 h-screen shrink-0 z-30">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Bar */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20 h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {activeItem.label}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            {isRunning && (
              <div className="flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border bg-emerald-50 border-emerald-200 text-emerald-800">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                <span className="font-semibold hidden sm:inline">Validating Live Jobs...</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="hidden sm:inline">Zero Fake Data Guard</span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
