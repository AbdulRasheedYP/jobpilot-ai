import React, { useState, useEffect } from 'react';
import { Bot } from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Upload CV',
    desc: 'Extract and verify your real skills.',
  },
  {
    num: '02',
    title: 'Set preferences',
    desc: 'Pick target roles and global locations.',
  },
  {
    num: '03',
    title: 'Find jobs worldwide',
    desc: 'Live openings matched to your profile.',
  },
  {
    num: '04',
    title: 'Apply direct',
    desc: 'Submit on official employer pages.',
  },
];

export default function AuthShowcasePanel() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActive((prev) => (prev + 1) % STEPS.length);
    }, 2400);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="lg:col-span-5 bg-slate-950 text-white px-8 py-10 sm:px-12 sm:py-12 lg:px-14 lg:py-14 flex flex-col justify-between relative overflow-hidden">
      <div className="absolute -top-40 -right-32 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-sm space-y-12">
        {/* Minimal Brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-white">
            <Bot className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-white">JobPilot AI</span>
        </div>

        {/* Minimal Headline */}
        <div className="space-y-3">
          <h2 className="text-2xl sm:text-[28px] font-bold leading-snug tracking-tight text-white">
            Find your next role, anywhere in the world.
          </h2>
          <p className="text-[13px] text-slate-400 leading-relaxed">
            Simple workflow from CV to direct application.
          </p>
        </div>

        {/* Minimal Animated Flow */}
        <div className="relative pl-4 space-y-6">
          {/* Continuous subtle vertical track */}
          <div className="absolute left-[19px] top-2 bottom-2 w-px bg-slate-800" />

          {STEPS.map((item, idx) => {
            const isActive = idx === active;
            const isDone = idx < active;

            return (
              <button
                key={item.num}
                type="button"
                onClick={() => setActive(idx)}
                className="relative w-full flex items-start gap-4 text-left group cursor-pointer focus:outline-none"
              >
                {/* Node dot */}
                <div className="relative z-10 mt-1 flex items-center justify-center">
                  <span
                    className={`w-2.5 h-2.5 rounded-full transition-all duration-500 ${
                      isActive
                        ? 'bg-emerald-400 ring-4 ring-emerald-400/20 scale-110'
                        : isDone
                        ? 'bg-emerald-500/70'
                        : 'bg-slate-700 group-hover:bg-slate-500'
                    }`}
                  />
                </div>

                {/* Step Text */}
                <div className="transition-all duration-500">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-mono transition-colors ${
                        isActive ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    >
                      {item.num}
                    </span>
                    <span
                      className={`text-[13px] font-semibold transition-colors ${
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-0.5 transition-colors duration-300 ${
                      isActive ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Minimal Footer */}
      <p className="relative z-10 mt-12 text-[11px] text-slate-500">
        JobPilot AI · Verified job discovery
      </p>
    </div>
  );
}
