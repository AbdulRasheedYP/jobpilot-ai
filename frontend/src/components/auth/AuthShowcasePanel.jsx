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
    <div
      className="order-2 lg:order-1 lg:col-span-5 px-6 py-8 sm:px-12 sm:py-12 lg:px-14 lg:py-14 flex flex-col justify-between relative overflow-hidden border-t lg:border-t-0 lg:border-r border-[#D6D5E3] text-[#1F1952]"
      style={{ background: 'linear-gradient(155deg, #E3E1EC 0%, #ECEBF2 55%, #F7F7FA 100%)' }}
    >
      <div className="absolute -top-28 -right-28 w-80 h-80 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#24195D]/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-md space-y-6 sm:space-y-10">
        {/* Brand (Desktop — mobile brand sits cleanly above form) */}
        <div className="hidden lg:flex items-center gap-3">
          <div className="bg-[#24195D] text-white p-2.5 rounded-xl shadow-md shadow-[#24195D]/15">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#1F1952]">JobPilot AI</h1>
            <p className="text-[11px] text-[#24195D] font-semibold tracking-wide uppercase">
              Verified Job Discovery
            </p>
          </div>
        </div>

        {/* Clean Headline */}
        <div className="space-y-2.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight text-[#1F1952]">
            Find &amp; apply to verified jobs worldwide.
          </h2>
          <p className="text-sm text-[#1F1952]/70 leading-relaxed">
            Four simple steps from uploading your CV to landing real employer interviews.
          </p>
        </div>

        {/* Frosted Animated Vertical User Flow */}
        <div className="relative space-y-2">
          {USER_FLOW.map((item, idx) => {
            const Icon = item.icon;
            const isActive = idx === activeIndex;
            const isDone = idx < activeIndex;
            const isLast = idx === USER_FLOW.length - 1;

            return (
              <div key={item.step} className="relative flex items-start gap-4">
                {!isLast && (
                  <div className="absolute left-5 top-10 bottom-[-8px] w-px bg-[#CBE3DF] overflow-hidden">
                    <div
                      className={`w-full transition-all duration-700 bg-[#24195D] ${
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
                      ? 'bg-white/90 border-[#C4C7D8] shadow-sm shadow-[#1F1952]/5 translate-x-1'
                      : 'bg-transparent border-transparent hover:bg-white/50'
                  }`}
                >
                  <div
                    className={`relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-all duration-500 ${
                      isActive
                        ? 'bg-[#24195D] text-white border-[#24195D] shadow-sm shadow-[#24195D]/15 scale-105'
                        : isDone
                        ? 'bg-[#E7E6ED] text-[#24195D] border-[#C4C7D8]'
                        : 'bg-white/80 text-[#1F1952]/60 border-[#D6D5E3]'
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-bold transition-colors ${
                          isActive ? 'text-[#24195D]' : 'text-[#1F1952]/45'
                        }`}
                      >
                        {item.step}
                      </span>
                      <p
                        className={`text-sm font-bold transition-colors ${
                          isActive ? 'text-[#1F1952]' : 'text-[#1F1952]/80'
                        }`}
                      >
                        {item.title}
                      </p>
                    </div>
                    <p
                      className={`text-xs mt-0.5 transition-colors ${
                        isActive ? 'text-[#1F1952]/80' : 'text-[#1F1952]/55'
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
      <div className="relative z-10 mt-10 pt-5 border-t border-[#D6D5E3] flex items-center gap-2.5 text-xs text-[#1F1952]/70">
        <ShieldCheck className="w-4 h-4 text-[#24195D] shrink-0" />
        <span>Email OTP · Google Sign-In · Encrypted JWT</span>
      </div>
    </div>
  );
}
