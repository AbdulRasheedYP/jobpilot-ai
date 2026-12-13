import React, { useState, useEffect } from 'react';
import {
  Bot,
  UploadCloud,
  Globe,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Check,
} from 'lucide-react';

const USER_FLOW = [
  {
    step: '01',
    title: 'Upload Your CV',
    desc: 'Drop your resume and verify your real skills.',
    icon: UploadCloud,
  },
  {
    step: '02',
    title: 'Set Roles & Locations',
    desc: 'Choose job titles, remote or global cities.',
    icon: Globe,
  },
  {
    step: '03',
    title: 'Find & Match Worldwide',
    desc: 'Live job feeds filtered accurately to your CV.',
    icon: Sparkles,
  },
  {
    step: '04',
    title: 'Apply Direct & Track',
    desc: 'Open verified employer links and track replies.',
    icon: ExternalLink,
  },
];

export default function AuthShowcasePanel() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % USER_FLOW.length);
    }, 2400);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="order-2 lg:order-1 lg:col-span-5 bg-slate-950 text-white px-6 py-8 sm:px-12 sm:py-12 lg:px-14 lg:py-14 flex flex-col justify-between relative overflow-hidden">
      <div className="absolute -top-32 -right-32 w-80 h-80 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-md space-y-6 sm:space-y-10">
        {/* Brand (Desktop — mobile brand badge sits above form) */}
        <div className="hidden lg:flex items-center gap-3">
          <div className="bg-emerald-500 text-white p-2.5 rounded-xl shadow-lg shadow-emerald-500/25">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">JobPilot AI</h1>
            <p className="text-[11px] text-emerald-400 font-semibold tracking-wide uppercase">
              Worldwide Job Search SaaS
            </p>
          </div>
        </div>

        {/* Simple Headline */}
        <div className="space-y-2.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight text-white">
            Find &amp; apply to verified jobs worldwide.
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Four simple steps from uploading your CV to landing real employer interviews.
          </p>
        </div>

        {/* Clean Animated Vertical User Flow */}
        <div className="relative space-y-2">
          {USER_FLOW.map((item, idx) => {
            const Icon = item.icon;
            const isActive = idx === activeIndex;
            const isDone = idx < activeIndex;
            const isLast = idx === USER_FLOW.length - 1;

            return (
              <div key={item.step} className="relative flex items-start gap-4">
                {/* Connecting vertical line */}
                {!isLast && (
                  <div className="absolute left-5 top-10 bottom-[-8px] w-px bg-slate-800 overflow-hidden">
                    <div
                      className={`w-full transition-all duration-700 bg-emerald-500 ${
                        isDone ? 'h-full' : isActive ? 'h-1/2' : 'h-0'
                      }`}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-full flex items-center gap-4 p-3 rounded-2xl border text-left transition-all duration-500 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900/90 border-emerald-500/40 shadow-lg shadow-emerald-950/30 translate-x-1'
                      : 'bg-transparent border-transparent hover:bg-slate-900/40'
                  }`}
                >
                  <div
                    className={`relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-all duration-500 ${
                      isActive
                        ? 'bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/30 scale-105'
                        : isDone
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-bold transition-colors ${
                          isActive ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {item.step}
                      </span>
                      <p
                        className={`text-sm font-bold transition-colors ${
                          isActive ? 'text-white' : 'text-slate-300'
                        }`}
                      >
                        {item.title}
                      </p>
                    </div>
                    <p
                      className={`text-xs mt-0.5 transition-colors ${
                        isActive ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.desc}
                    </p>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="relative z-10 mt-10 pt-5 border-t border-slate-800/80 flex items-center gap-2.5 text-xs text-slate-400">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Email OTP · Google Sign-In · Encrypted JWT</span>
      </div>
    </div>
  );
}
