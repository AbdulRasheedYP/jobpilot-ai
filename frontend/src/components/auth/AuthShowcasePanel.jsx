import React, { useState, useEffect } from 'react';
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  FileText,
  Filter,
  Radar,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const FLOW_STEPS = [
  {
    id: 'cv',
    step: '01',
    title: 'Zero-Hallucination CV Parsing',
    subtitle: 'Extracts only verified skills & experience directly from your resume.',
    icon: FileText,
    badge: 'Profile Verified',
    previewTitle: 'Extracted Candidate Facts',
    tags: ['Python', 'FastAPI', 'PostgreSQL', 'React'],
    metricLabel: 'Fact Check',
    metricValue: '100% Grounded',
  },
  {
    id: 'plan',
    step: '02',
    title: 'Wave-Budgeted Live Discovery',
    subtitle: 'Builds targeted API queries from your exact role, location & freshness rules.',
    icon: Radar,
    badge: 'Wave 1 & 2 Active',
    previewTitle: 'Targeted Live Feed Plan',
    tags: ['JSearch API', 'Adzuna', 'Remotive', 'Fresh <= 7d'],
    metricLabel: 'Early-Stop Cap',
    metricValue: 'Max 25 Matches',
  },
  {
    id: 'gate',
    step: '03',
    title: 'Pre-DB Eligibility Gate',
    subtitle: 'Drops wrong seniority, expired links, and city mismatches before saving.',
    icon: Filter,
    badge: '3-Step Gate',
    previewTitle: 'Live Validation Filter',
    tags: ['URL Verified', 'Level Fit', 'Location Fit', 'No Spam'],
    metricLabel: 'Noise Dropped',
    metricValue: 'Zero Fake Posts',
  },
  {
    id: 'match',
    step: '04',
    title: '3-Layer Scoring & Direct Apply',
    subtitle: 'Ranks matched roles against your CV and takes you straight to official apply links.',
    icon: Sparkles,
    badge: 'Ready to Apply',
    previewTitle: 'Top Matched Opening',
    tags: ['92% CV Fit', 'Remote / India', 'Official Career Link'],
    metricLabel: 'Apply Action',
    metricValue: 'Direct Link Ready',
  },
];

export default function AuthShowcasePanel() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % FLOW_STEPS.length);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  const current = FLOW_STEPS[activeIndex];
  const ActiveIcon = current.icon;

  return (
    <div className="lg:col-span-5 bg-slate-950 text-white p-8 sm:p-11 lg:p-14 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle Ambient Backdrop */}
      <div className="absolute -top-36 -right-32 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -left-24 w-80 h-80 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-md space-y-8">
        {/* Brand Header */}
        <div className="flex items-center gap-3.5">
          <div className="bg-emerald-500 text-white p-2.5 rounded-xl shadow-lg shadow-emerald-500/25">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">JobPilot AI</h1>
            <p className="text-[11px] text-emerald-400 font-semibold tracking-wide uppercase">
              Verified Career Automation
            </p>
          </div>
        </div>

        {/* Hero Statement */}
        <div className="space-y-3">
          <h2 className="text-2xl sm:text-3xl font-extrabold leading-[1.18] tracking-tight text-white">
            Real openings validated against your CV.
          </h2>
          <p className="text-[13px] text-slate-300/90 leading-relaxed">
            No scraped junk or hallucinated skills. Every listing passes strict multi-layer validation before reaching your dashboard.
          </p>
        </div>

        {/* Live Animated Pipeline Preview Card */}
        <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 backdrop-blur-sm p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Pipeline Flow · Step {current.step}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {current.badge}
            </span>
          </div>

          {/* Animated Step Stage Card */}
          <div key={current.id} className="animate-slideUpFade space-y-3 pt-1">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 shrink-0">
                <ActiveIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white leading-snug">{current.title}</p>
                <p className="text-xs text-slate-400 leading-relaxed mt-0.5">{current.subtitle}</p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">{current.previewTitle}</span>
                <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                  {current.metricValue}
                  {current.id === 'match' && <ExternalLink className="w-3 h-3" />}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {current.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700/80 text-[11px] font-medium text-slate-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Step Dots + Smooth Progress */}
          <div className="space-y-2 pt-1">
            <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
              <div key={activeIndex} className="h-full bg-emerald-500 rounded-full animate-progressFill" />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {FLOW_STEPS.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold transition-all cursor-pointer text-left truncate ${
                      isActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        : 'bg-slate-800/50 text-slate-400 border border-transparent hover:text-slate-200'
                    }`}
                  >
                    {item.step} · {item.id === 'cv' ? 'CV' : item.id === 'plan' ? 'Plan' : item.id === 'gate' ? 'Gate' : 'Apply'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Trust Bar */}
      <div className="relative z-10 mt-10 pt-5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Email OTP · Google OAuth · Encrypted JWT</span>
        </div>
        <div className="flex items-center gap-1.5 text-emerald-400/90 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Isolated SaaS Workspace</span>
        </div>
      </div>
    </div>
  );
}
