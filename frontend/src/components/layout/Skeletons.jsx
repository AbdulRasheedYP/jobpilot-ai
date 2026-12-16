import React from 'react';

function Bar({ className = '' }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      {/* KPI Skeleton Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white p-5 rounded-2xl border border-[#D6D5E3] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <Bar className="h-3 w-24" />
              <Bar className="h-4 w-4 rounded-md" />
            </div>
            <div className="flex items-baseline justify-between">
              <Bar className="h-8 w-14" />
              <Bar className="h-5 w-20 rounded-md" />
            </div>
          </div>
        ))}
      </div>

      {/* Matches Grid Skeleton */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="space-y-2">
            <Bar className="h-5 w-44" />
            <Bar className="h-3 w-64" />
          </div>
          <div className="flex gap-2">
            <Bar className="h-8 w-24 rounded-lg" />
            <Bar className="h-8 w-24 rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="p-4 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7]/40 space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div className="space-y-2 flex-1">
                  <Bar className="h-4 w-3/4" />
                  <Bar className="h-3 w-1/2" />
                </div>
                <Bar className="h-8 w-10 rounded-lg" />
              </div>
              <Bar className="h-5 w-28 rounded-full" />
              <div className="flex gap-1.5">
                <Bar className="h-5 w-14" />
                <Bar className="h-5 w-16" />
                <Bar className="h-5 w-12" />
              </div>
              <div className="pt-2.5 border-t border-slate-100 flex justify-between items-center">
                <Bar className="h-3 w-20" />
                <Bar className="h-7 w-16 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function JobsListSkeleton({ count = 4 }) {
  return (
    <div className="space-y-4 animate-fadeIn">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="p-5 rounded-xl border border-[#D6D5E3] bg-white space-y-3">
          <div className="flex flex-col md:flex-row justify-between gap-4">
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2">
                <Bar className="h-5 w-60" />
                <Bar className="h-5 w-24 rounded-full" />
              </div>
              <Bar className="h-3 w-72" />
              <div className="flex flex-wrap gap-1.5 pt-1">
                <Bar className="h-6 w-28 rounded-lg" />
                <Bar className="h-6 w-28 rounded-lg" />
                <Bar className="h-6 w-28 rounded-lg" />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <Bar className="h-5 w-16" />
                <Bar className="h-5 w-20" />
                <Bar className="h-5 w-14" />
              </div>
            </div>
            <div className="flex md:flex-col items-end justify-between gap-3 shrink-0">
              <div className="space-y-1 text-right">
                <Bar className="h-7 w-12 ml-auto" />
                <Bar className="h-3 w-20" />
              </div>
              <div className="flex flex-col gap-2 w-40">
                <Bar className="h-8 w-full rounded-lg" />
                <Bar className="h-8 w-full rounded-lg" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 4 }) {
  return (
    <div className="divide-y divide-slate-100 animate-fadeIn">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="py-4 px-4 flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <Bar className="h-4 w-56" />
            <Bar className="h-3 w-40" />
          </div>
          <Bar className="h-7 w-24 rounded-lg" />
          <Bar className="h-6 w-28 rounded-full hidden sm:block" />
          <Bar className="h-4 w-20 hidden md:block" />
          <div className="flex gap-2">
            <Bar className="h-7 w-16 rounded-lg" />
            <Bar className="h-7 w-16 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Bar className="h-5 w-64" />
          <Bar className="h-3 w-80" />
        </div>
        <div className="flex gap-2.5">
          <Bar className="h-9 w-28 rounded-xl" />
          <Bar className="h-9 w-44 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#D6D5E3] p-6 space-y-5">
          <Bar className="h-4 w-32" />
          <Bar className="h-12 w-full rounded-xl" />
          <Bar className="h-9 w-full rounded-lg" />
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Bar key={i} className="h-7 w-24 rounded-lg" />
            ))}
          </div>
        </div>
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#D6D5E3] p-6 space-y-5">
          <Bar className="h-4 w-44" />
          <div className="grid grid-cols-3 gap-2">
            <Bar className="h-10 rounded-xl" />
            <Bar className="h-10 rounded-xl" />
            <Bar className="h-10 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Bar className="h-10 rounded-xl" />
            <Bar className="h-10 rounded-xl" />
          </div>
          <Bar className="h-8 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Bar className="h-5 w-48" />
          <Bar className="h-3 w-72" />
        </div>
        <div className="flex gap-2">
          <Bar className="h-9 w-28 rounded-xl" />
          <Bar className="h-9 w-36 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-4 lg:col-span-3 bg-white rounded-2xl border border-[#D6D5E3] p-3 space-y-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Bar key={i} className="h-9 w-full rounded-xl" />
          ))}
        </div>
        <div className="md:col-span-8 lg:col-span-9 bg-white rounded-2xl border border-[#D6D5E3] p-6 space-y-4">
          <Bar className="h-5 w-52" />
          <Bar className="h-36 w-full rounded-2xl" />
          <Bar className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function ExecutionSkeleton() {
  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="bg-white rounded-2xl border border-[#D6D5E3] p-5 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <Bar className="h-4 w-44" />
            <Bar className="h-3 w-64" />
          </div>
          <div className="flex gap-2">
            <Bar className="h-8 w-24 rounded-xl" />
            <Bar className="h-8 w-24 rounded-xl" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Bar key={i} className="h-6 w-16 rounded-full" />
          ))}
        </div>
        <Bar className="h-1.5 w-full rounded-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#D6D5E3] p-5 space-y-3">
          <Bar className="h-4 w-32" />
          {[1, 2, 3, 4].map((i) => (
            <Bar key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#D6D5E3] p-5 space-y-3">
          <Bar className="h-4 w-28" />
          {[1, 2, 3].map((i) => (
            <Bar key={i} className="h-11 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
