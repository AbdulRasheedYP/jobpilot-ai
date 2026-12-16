import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Compass,
  Database,
  Filter,
  Layers,
  Play,
  Radar,
  RefreshCw,
  Sparkles,
  Square,
  TrendingUp,
} from 'lucide-react';
import { ExecutionSkeleton } from '../layout/Skeletons';

const PIPELINE_STAGES = [
  { id: 'PLANNING', label: 'Plan', sublabel: 'Queries & Rules', Icon: Compass },
  { id: 'DISCOVERY', label: 'Execute', sublabel: 'Scan Portals', Icon: Radar },
  { id: 'VALIDATION', label: 'Validate', sublabel: 'Filter Mismatches', Icon: Filter },
  { id: 'DECISION', label: 'Decide', sublabel: 'Rank Top Fit', Icon: Sparkles },
  { id: 'COMPLETED', label: 'Ready', sublabel: 'Matches Ready', Icon: Check },
];

const BREAKDOWN_LABELS = [
  { key: 'experience_mismatch', label: 'Experience Level', dot: 'bg-[#24195D]' },
  { key: 'location_or_work_mode', label: 'Location / Work Mode', dot: 'bg-indigo-400' },
  { key: 'below_min_score', label: 'Below Min Score', dot: 'bg-slate-500' },
  { key: 'duplicate_or_seen', label: 'Already Seen / Dupes', dot: 'bg-slate-400' },
  { key: 'expired_date', label: 'Date Window', dot: 'bg-amber-500' },
  { key: 'role_mismatch', label: 'Role Mismatch', dot: 'bg-rose-400' },
  { key: 'trimmed_overflow', label: 'Overflow Trimmed', dot: 'bg-[#362882]' },
  { key: 'other_gate', label: 'Other Rules', dot: 'bg-slate-400' },
];

function formatDuration(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getStageTextClass(stage) {
  const key = String(stage || '').toUpperCase();
  if (key === 'COMPLETED' || key === 'DECISION') return 'text-[#24195D] bg-[#E7E6ED] border-[#C4C7D8]';
  if (key === 'ERROR' || key === 'FAILED') return 'text-rose-700 bg-rose-50 border-rose-200';
  if (key === 'VALIDATION' || key === 'MATCHING') return 'text-[#1F1952] bg-[#F2F3F7] border-[#D6D5E3]';
  if (key === 'DISCOVERY') return 'text-amber-800 bg-amber-50/70 border-amber-200/70';
  return 'text-slate-600 bg-slate-100 border-slate-200';
}

function computePipelineState(isRunning, activeRun, agentLogs) {
  const logs = Array.isArray(agentLogs) ? agentLogs : [];
  const runStatus = String(activeRun?.status || '').toUpperCase();
  const seenStages = new Set(logs.map((l) => String(l.stage || '').toUpperCase()));
  const seenEvents = new Set(logs.map((l) => String(l.event_type || '').toUpperCase()));

  if (!isRunning && runStatus === 'COMPLETED') {
    return { activeIndex: 5, progressPct: 100, failedIndex: -1 };
  }

  if (!isRunning && runStatus === 'FAILED') {
    let failedAt = 0;
    if (seenStages.has('DECISION')) failedAt = 3;
    else if (seenStages.has('VALIDATION') || seenStages.has('MATCHING')) failedAt = 2;
    else if (seenStages.has('DISCOVERY')) failedAt = 1;
    return { activeIndex: failedAt, progressPct: 100, failedIndex: failedAt };
  }

  if (isRunning) {
    if (
      seenEvents.has('DECISION_MADE') ||
      seenStages.has('PREPARATION') ||
      seenStages.has('AUTO_APPLY') ||
      seenStages.has('COMPLETED')
    ) {
      return { activeIndex: 4, progressPct: 94, failedIndex: -1 };
    }
    if (seenStages.has('DECISION') || seenEvents.has('MATCHING_COMPLETED')) {
      return { activeIndex: 3, progressPct: 80, failedIndex: -1 };
    }
    if (seenStages.has('VALIDATION') || seenStages.has('MATCHING')) {
      return { activeIndex: 2, progressPct: 62, failedIndex: -1 };
    }
    if (seenStages.has('DISCOVERY') || seenEvents.has('PLAN_CREATED') || seenStages.has('PLANNING')) {
      return { activeIndex: 1, progressPct: 38, failedIndex: -1 };
    }
    return { activeIndex: 0, progressPct: 14, failedIndex: -1 };
  }

  return { activeIndex: -1, progressPct: 0, failedIndex: -1 };
}

function deriveFunnelTelemetry(agentLogs, activeRun, jobsCount) {
  const logs = Array.isArray(agentLogs) ? agentLogs : [];
  let planPayload = null;
  let latestSourceEvent = null;
  let latestWaveEvent = null;
  let validationEvent = null;
  let matchingEvent = null;
  let decisionEvent = null;
  const sourceStats = {};

  for (const ev of logs) {
    const type = String(ev.event_type || '').toUpperCase();
    const stage = String(ev.stage || '').toUpperCase();
    const payload = ev.payload && typeof ev.payload === 'object' ? ev.payload : {};

    if (type === 'PLAN_CREATED') planPayload = payload;
    if (type === 'SOURCE_FETCHED') {
      latestSourceEvent = ev;
      const src = String(payload.source || '').toUpperCase();
      if (src) {
        sourceStats[src] = (sourceStats[src] || 0) + Number(payload.batch_fetched || 0);
      }
    }
    if (type === 'WAVE_PROGRESS') latestWaveEvent = ev;
    if (type === 'PRE_DB_VALIDATION_COMPLETED' || (stage === 'VALIDATION' && payload.total_fetched !== undefined)) {
      validationEvent = ev;
    }
    if (type === 'MATCHING_COMPLETED') matchingEvent = ev;
    if (stage === 'DECISION' || type === 'DECISION_MADE') decisionEvent = ev;
  }

  const valPayload = validationEvent?.payload || {};
  const livePayload = latestSourceEvent?.payload || {};
  const wavePayload = latestWaveEvent?.payload || {};
  const matchPayload = matchingEvent?.payload || {};
  const decPayload = decisionEvent?.payload || {};

  const totalFetched =
    valPayload.total_fetched ??
    livePayload.total_fetched ??
    (wavePayload.wave_fetched !== undefined ? wavePayload.wave_fetched : undefined) ??
    activeRun?.jobs_discovered ??
    0;

  const rejectedCount =
    valPayload.rejected_in_memory ??
    livePayload.rejected_in_memory ??
    undefined;

  const duplicatesSkipped =
    valPayload.duplicates_skipped ??
    livePayload.duplicates_skipped ??
    0;

  const breakdown =
    valPayload.rejection_breakdown ||
    livePayload.rejection_breakdown ||
    {};

  const passedPreDb =
    valPayload.qualified_count ??
    livePayload.qualified_so_far ??
    wavePayload.qualified_so_far ??
    activeRun?.jobs_matched ??
    jobsCount ??
    0;

  const finalMatched =
    activeRun?.jobs_matched ??
    decPayload.selected_count ??
    matchPayload.eligible ??
    passedPreDb;

  const strongMatches =
    decPayload.priority_apply_count ??
    matchPayload.strong ??
    null;

  const topPick = decPayload.top_pick || null;

  const completedCalls = livePayload.completed_calls ?? (validationEvent ? planPayload?.max_api_calls ?? 0 : 0);
  const totalCalls = livePayload.total_calls ?? planPayload?.max_api_calls ?? 0;

  return {
    planPayload,
    sourceStats,
    totalFetched: Number(totalFetched || 0),
    rejectedCount: rejectedCount !== undefined ? Number(rejectedCount) : undefined,
    duplicatesSkipped: Number(duplicatesSkipped || 0),
    breakdown,
    passedPreDb: Number(passedPreDb || 0),
    finalMatched: Number(finalMatched || 0),
    strongMatches,
    topPick,
    completedCalls: Number(completedCalls || 0),
    totalCalls: Number(totalCalls || 0),
    decisionEvent,
    validationEvent,
  };
}

export default function AgentExecutionTab({
  isRunning,
  initialLoading,
  activeRun,
  runHistory = [],
  agentLogs = [],
  jobsCount = 0,
  hasEverRun,
  handleTriggerAgent,
  handleStopAgentRun,
  fetchRunsAndLogs,
  selectAgentRun,
  setActiveTab,
}) {
  const [nowMs, setNowMs] = useState(Date.now());
  const logContainerRef = useRef(null);

  useEffect(() => {
    if (!isRunning) return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (isRunning && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [agentLogs.length, isRunning]);

  const { activeIndex, progressPct, failedIndex } = computePipelineState(isRunning, activeRun, agentLogs);

  const funnel = useMemo(
    () => deriveFunnelTelemetry(agentLogs, activeRun, jobsCount),
    [agentLogs, activeRun, jobsCount]
  );

  const startedMs = activeRun?.started_at ? new Date(activeRun.started_at).getTime() : 0;
  const finishedMs = activeRun?.finished_at ? new Date(activeRun.finished_at).getTime() : 0;
  const durationSeconds = isRunning
    ? startedMs
      ? Math.max(0, (nowMs - startedMs) / 1000)
      : 0
    : startedMs && finishedMs
    ? Math.max(0, (finishedMs - startedMs) / 1000)
    : 0;

  const latestLog = agentLogs.length > 0 ? agentLogs[agentLogs.length - 1] : null;
  const runStatus = isRunning ? 'RUNNING' : String(activeRun?.status || 'IDLE').toUpperCase();
  const activeStageMeta = PIPELINE_STAGES[Math.min(Math.max(activeIndex, 0), PIPELINE_STAGES.length - 1)];

  const breakdownItems = BREAKDOWN_LABELS.map((item) => ({
    ...item,
    count: Number(funnel.breakdown?.[item.key] || 0),
  })).filter((item) => item.count > 0);

  const sourceEntries = Object.entries(funnel.sourceStats || {});
  const totalForRatio = Math.max(1, funnel.totalFetched || funnel.finalMatched || 1);
  const keptPct = Math.min(100, Math.round((funnel.finalMatched / totalForRatio) * 100));
  const dupePct = Math.min(100 - keptPct, Math.round((funnel.duplicatesSkipped / totalForRatio) * 100));
  const filteredPct = Math.max(0, 100 - keptPct - dupePct);

  if (initialLoading) {
    return <ExecutionSkeleton />;
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* 1. Animated Pipeline Hero Card */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden">
        {/* Top Status Bar */}
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-[#E7E6ED] text-[#24195D] shrink-0">
              {isRunning ? (
                <>
                  <span className="absolute inset-0 rounded-xl bg-[#24195D]/20 animate-ping" />
                  <RefreshCw className="w-4 h-4 animate-spin relative z-10" />
                </>
              ) : runStatus === 'COMPLETED' ? (
                <Check className="w-4 h-4 stroke-[2.5]" />
              ) : runStatus === 'FAILED' ? (
                <AlertCircle className="w-4 h-4 text-rose-600" />
              ) : (
                <Compass className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {isRunning
                    ? `${activeStageMeta?.label || 'Executing'}: ${activeStageMeta?.sublabel || 'Scanning...'}`
                    : runStatus === 'COMPLETED'
                    ? 'Validation & Ranking Complete'
                    : runStatus === 'STOPPED'
                    ? 'Validation Stopped'
                    : runStatus === 'FAILED'
                    ? 'Validation Failed'
                    : 'Live Discovery Pipeline'}
                </h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-slate-600">
                  {formatDuration(durationSeconds)}
                </span>
                {isRunning && funnel.totalCalls > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E7E6ED] text-[#24195D]">
                    API {funnel.completedCalls}/{funnel.totalCalls}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 line-clamp-2 sm:truncate mt-0.5">
                {isRunning
                  ? latestLog?.message || 'Planning targeted queries & scanning real job APIs...'
                  : runStatus === 'STOPPED'
                  ? 'Execution stopped cleanly by user request.'
                  : runStatus === 'FAILED'
                  ? activeRun?.error_summary || 'Execution stopped due to an error.'
                  : runStatus === 'COMPLETED'
                  ? `${funnel.finalMatched} qualified matches selected from ${funnel.totalFetched} raw openings scanned.`
                  : 'Launch an agent cycle to scan real portals, filter mismatches, and rank your top matches.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isRunning && activeRun?.id && activeRun.id !== 'pending' && handleStopAgentRun && (
              <button
                type="button"
                onClick={handleStopAgentRun}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Stop active agent run"
              >
                <Square className="w-3 h-3 fill-rose-600" />
                <span>Stop</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTriggerAgent}
              disabled={isRunning}
              className="px-4 py-2 bg-[#24195D] hover:bg-[#1F1952] disabled:opacity-60 text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-sm shadow-[#24195D]/15 transition-all cursor-pointer"
            >
              {isRunning ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Running</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>{hasEverRun ? 'Re-Run' : 'Run Agent'}</span>
                </>
              )}
            </button>

            {!isRunning && (hasEverRun || jobsCount > 0) && (
              <button
                type="button"
                onClick={() => setActiveTab('jobs')}
                className="px-3.5 py-2 bg-[#E7E6ED] hover:bg-[#DBD9E6] text-[#1F1952] font-semibold text-xs rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Jobs ({jobsCount})</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 5-Stage Connected Flow Stepper */}
        <div className="px-5 py-4 space-y-3.5">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2 items-center">
            {PIPELINE_STAGES.map((stage, idx) => {
              const IconComp = stage.Icon;
              const isFailed = failedIndex === idx;
              const isDone =
                runStatus === 'COMPLETED' ||
                (!isFailed && activeIndex > idx) ||
                (runStatus === 'FAILED' && failedIndex > idx);
              const isActive = isRunning && activeIndex === idx;

              return (
                <div key={stage.id} className="relative flex flex-col items-center text-center">
                  {idx < PIPELINE_STAGES.length - 1 && (
                    <div className="hidden sm:block absolute top-4 left-[58%] right-[-42%] h-0.5 bg-slate-200 overflow-hidden rounded-full z-0">
                      <div
                        className={`h-full transition-all duration-500 ${
                          isDone ? 'w-full bg-[#24195D]' : isActive ? 'w-1/2 bg-[#24195D]/70' : 'w-0'
                        }`}
                      />
                      {isActive && (
                        <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/90 to-transparent animate-flowBeam" />
                      )}
                    </div>
                  )}

                  <div
                    className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
                      isFailed
                        ? 'bg-rose-600 text-white shadow-sm'
                        : isActive
                        ? 'bg-[#24195D] text-white ring-4 ring-[#24195D]/20 scale-110 shadow-md shadow-[#24195D]/25'
                        : isDone
                        ? 'bg-[#24195D] text-white'
                        : 'bg-slate-100 text-slate-400 border border-slate-200'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute inset-0 rounded-full border-2 border-[#24195D]/40 animate-ping" />
                    )}
                    {isActive ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin relative z-10" />
                    ) : isDone ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : isFailed ? (
                      <AlertCircle className="w-3.5 h-3.5" />
                    ) : (
                      <IconComp className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <span
                    className={`mt-1.5 text-[11px] sm:text-xs font-bold leading-tight ${
                      isFailed
                        ? 'text-rose-700'
                        : isActive || isDone
                        ? 'text-[#1F1952]'
                        : 'text-slate-400'
                    }`}
                  >
                    {stage.label}
                  </span>
                  <span className="hidden md:block text-[10px] text-slate-400 leading-tight mt-0.5">
                    {stage.sublabel}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="relative w-full h-1.5 bg-[#F2F3F7] rounded-full overflow-hidden">
            <div
              className={`relative h-full rounded-full transition-all duration-500 overflow-hidden ${
                runStatus === 'FAILED' ? 'bg-rose-500' : 'bg-[#24195D]'
              }`}
              style={{ width: `${progressPct}%` }}
            >
              {isRunning && (
                <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-flowBeam" />
              )}
            </div>
          </div>

          {funnel.planPayload && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
              <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px] mr-1">
                Active Rules
              </span>
              {(funnel.planPayload.locations || []).map((loc) => (
                <span
                  key={loc}
                  className="px-2.5 py-0.5 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-slate-700 font-medium"
                >
                  {loc}
                </span>
              ))}
              {(funnel.planPayload.experience_levels || []).length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#E7E6ED] text-[#1F1952] font-semibold capitalize">
                  {funnel.planPayload.experience_levels.join(', ')}
                </span>
              )}
              {funnel.planPayload.posted_within_days && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-slate-600">
                  ≤ {funnel.planPayload.posted_within_days}d fresh
                </span>
              )}
              {funnel.planPayload.min_match_score !== undefined && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-slate-600">
                  Score ≥ {funnel.planPayload.min_match_score}%
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Polished Live Data Filtering Funnel (70-20-10 Imperial Indigo Hierarchy) */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F2F3F7] border border-[#D6D5E3] flex items-center justify-center text-[#24195D] shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#1F1952]">
                Live Data Filtering Funnel
              </h4>
              <p className="text-[11px] text-slate-500">
                Unfiltered API listings collected vs. rules applied step-by-step down to your top ranked jobs.
              </p>
            </div>
          </div>

          {sourceEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {sourceEntries.map(([src, count]) => (
                <span
                  key={src}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-[11px] font-semibold text-slate-700"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#24195D]" />
                  <span>{`${src}: ${count}`}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 3 Clean Funnel Columns (Light -> Soft Neutral -> Accent) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
          {/* Column 1: Raw API Intake */}
          <div className="md:col-span-3 rounded-xl border border-[#D6D5E3] bg-[#F2F3F7] p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                01 · Raw API Scan
              </span>
              {isRunning && activeIndex <= 1 ? (
                <span className="w-2 h-2 rounded-full bg-[#24195D] animate-ping" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-slate-400" />
              )}
            </div>
            <div className="my-3">
              <div className="flex items-baseline gap-2">
                <strong className="text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {funnel.totalFetched}
                </strong>
                <span className="text-xs font-medium text-slate-500">raw jobs</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Total received from job APIs before any filtering.
              </p>
            </div>
            <div className="w-full h-1 rounded-full bg-[#D6D5E3] overflow-hidden">
              <div className="h-full w-full bg-slate-400/70 rounded-full" />
            </div>
          </div>

          {/* Column 2: Rule & Dedup Filter */}
          <div className="md:col-span-5 rounded-xl border border-[#D6D5E3] bg-white p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                02 · Filtered by Rules
              </span>
              <Filter className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <strong className="text-3xl font-extrabold tracking-tight text-slate-800 tabular-nums">
                {funnel.rejectedCount !== undefined ? funnel.rejectedCount : 0}
              </strong>
              <span className="text-xs text-slate-500">
                rule mismatches{funnel.duplicatesSkipped > 0 ? ` · ${funnel.duplicatesSkipped} dupes skipped` : ''}
              </span>
            </div>
            {breakdownItems.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {breakdownItems.map((b) => (
                  <span
                    key={b.key}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[#F2F3F7] border border-[#D6D5E3] text-[10px] font-semibold text-slate-700"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${b.dot}`} />
                    <span>{`${b.label}: ${b.count}`}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-3">
                Location, Work Mode, Experience, Date Window & Min Score gates.
              </p>
            )}
          </div>

          {/* Column 3: Final Selected Matches (10% Accent Spotlight) */}
          <div className="md:col-span-4 rounded-xl bg-[#24195D] text-white p-4 flex flex-col justify-between shadow-sm shadow-[#24195D]/15">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                03 · Top Matches Kept
              </span>
              <TrendingUp className="w-4 h-4 text-white/80" />
            </div>
            <div className="my-3">
              <div className="flex items-baseline gap-2">
                <strong className="text-3xl font-extrabold tracking-tight text-white tabular-nums">
                  {funnel.finalMatched}
                </strong>
                <span className="text-xs font-medium text-white/80">
                  unique jobs{funnel.strongMatches !== null ? ` (${funnel.strongMatches} ≥80%)` : ''}
                </span>
              </div>
              <p className="text-[11px] text-white/75 mt-1">
                Highest CV match first, zero duplicates across runs.
              </p>
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold text-white/80 pt-1 border-t border-white/15">
              <span>Pass Rate</span>
              <span className="font-mono">{keptPct}%</span>
            </div>
          </div>
        </div>

        {/* Calm 70-20-10 Conversion Proportion Bar */}
        {funnel.totalFetched > 0 && (
          <div className="space-y-1.5">
            <div className="w-full h-2 rounded-full bg-[#F2F3F7] overflow-hidden flex border border-[#D6D5E3]/60">
              {keptPct > 0 && (
                <div
                  className="bg-[#24195D] transition-all duration-500"
                  style={{ width: `${keptPct}%` }}
                  title={`Kept: ${funnel.finalMatched}`}
                />
              )}
              {dupePct > 0 && (
                <div
                  className="bg-[#9E9BB8] transition-all duration-500"
                  style={{ width: `${dupePct}%` }}
                  title={`Duplicates skipped: ${funnel.duplicatesSkipped}`}
                />
              )}
              {filteredPct > 0 && (
                <div
                  className="bg-[#D6D5E3] transition-all duration-500"
                  style={{ width: `${filteredPct}%` }}
                  title={`Rule filtered: ${funnel.rejectedCount ?? 0}`}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[10px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#24195D]" />
                Kept ({keptPct}%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D6D5E3]" />
                Filtered by Rules ({filteredPct}%)
              </span>
              {funnel.duplicatesSkipped > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#9E9BB8]" />
                  Duplicates Removed ({dupePct}%)
                </span>
              )}
            </div>
          </div>
        )}

        {/* Decision Summary Card */}
        {funnel.decisionEvent && (
          <div className="rounded-xl bg-[#F2F3F7] border border-[#D6D5E3] border-l-4 border-l-[#24195D] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-slideUpFade">
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-[#24195D] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#24195D]">
                  Decision Summary
                </span>
                <p className="text-xs text-[#1F1952] font-medium leading-relaxed mt-0.5 break-words">
                  {funnel.decisionEvent.message}
                </p>
              </div>
            </div>
            {funnel.topPick?.score && (
              <span className="px-2.5 py-1 rounded-lg bg-[#E7E6ED] border border-[#C4C7D8] text-[11px] font-bold text-[#1F1952] shrink-0 self-start sm:self-center">
                Top Fit {funnel.topPick.score}%
              </span>
            )}
          </div>
        )}
      </div>

      {/* 3. Live Execution Feed & Recent Runs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800">Live Execution Feed</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#F2F3F7] text-[10px] font-mono font-semibold text-slate-500">
                {agentLogs.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchRunsAndLogs()}
              className="text-[11px] font-semibold text-slate-500 hover:text-[#24195D] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${isRunning ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div ref={logContainerRef} className="divide-y divide-slate-100 h-80 overflow-y-auto">
            {isRunning && agentLogs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-2">
                <RefreshCw className="w-5 h-5 text-[#24195D] animate-spin" />
                <p className="text-xs text-slate-600">Connecting to live job feeds & building search plan...</p>
              </div>
            ) : agentLogs.length === 0 ? (
              <div className="h-full flex items-center justify-center p-8 text-center text-xs text-slate-400">
                No logs recorded yet. Click &quot;Run Agent&quot; to begin.
              </div>
            ) : (
              agentLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-2.5 text-xs flex items-start justify-between gap-3 hover:bg-[#F2F3F7]/70 transition-colors animate-fadeIn"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md border font-mono font-semibold uppercase text-[10px] shrink-0 ${getStageTextClass(
                        log.stage
                      )}`}
                    >
                      {log.stage}
                    </span>
                    <span className="text-slate-700 leading-relaxed break-words">{log.message}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap shrink-0 pt-0.5">
                    {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Recent Runs</span>
            <span className="px-1.5 py-0.5 rounded-md bg-[#F2F3F7] text-[10px] font-mono font-semibold text-slate-500">
              {runHistory.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100 h-80 overflow-y-auto">
            {runHistory.length === 0 ? (
              <div className="h-full flex items-center justify-center p-6 text-center text-xs text-slate-400">
                No history yet.
              </div>
            ) : (
              runHistory.slice(0, 8).map((run) => {
                const isSelected = activeRun?.id === run.id;
                const statusUpper = String(run.status || '').toUpperCase();
                return (
                  <button
                    key={run.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => selectAgentRun && selectAgentRun(run)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed border-l-2 ${
                      isSelected
                        ? 'bg-[#E7E6ED]/60 border-l-[#24195D]'
                        : 'border-l-transparent hover:bg-[#F2F3F7]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          statusUpper === 'COMPLETED'
                            ? 'bg-[#24195D]'
                            : statusUpper === 'FAILED'
                            ? 'bg-rose-500'
                            : 'bg-amber-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800">
                          {run.jobs_matched ?? 0} matched
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {run.started_at ? new Date(run.started_at).toLocaleString() : ''}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-[#F2F3F7] text-[10px] font-mono font-semibold text-slate-600 shrink-0">
                      +{run.jobs_discovered ?? 0}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
