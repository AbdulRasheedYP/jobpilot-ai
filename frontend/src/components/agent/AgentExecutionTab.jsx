import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronRight,
  Compass,
  Database,
  Filter,
  Play,
  Radar,
  RefreshCw,
  Sparkles,
  Square,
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
  { key: 'location_or_work_mode', label: 'Location / Work Mode', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  { key: 'experience_mismatch', label: 'Experience Level', tone: 'bg-orange-50 text-orange-800 border-orange-200' },
  { key: 'expired_date', label: 'Date Window', tone: 'bg-slate-100 text-slate-700 border-slate-200' },
  { key: 'role_mismatch', label: 'Role Mismatch', tone: 'bg-rose-50 text-rose-800 border-rose-200' },
  { key: 'below_min_score', label: 'Below Min Score', tone: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { key: 'duplicate_or_seen', label: 'Already Seen / Dupes', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
  { key: 'trimmed_overflow', label: 'Overflow Trimmed', tone: 'bg-[#E7E6ED] text-[#1F1952] border-[#C4C7D8]' },
  { key: 'other_gate', label: 'Other Rules', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
];

function formatDuration(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getStageTextClass(stage) {
  const key = String(stage || '').toUpperCase();
  if (key === 'COMPLETED' || key === 'DECISION') return 'text-[#24195D] bg-[#E7E6ED]';
  if (key === 'ERROR' || key === 'FAILED') return 'text-rose-700 bg-rose-50';
  if (key === 'VALIDATION' || key === 'MATCHING') return 'text-blue-700 bg-blue-50';
  if (key === 'DISCOVERY') return 'text-amber-700 bg-amber-50';
  return 'text-slate-600 bg-slate-100';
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
      {/* 1. Animated Pipeline Hero & Workflow Visualizer */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3]/90 shadow-xs overflow-hidden">
        {/* Top Control Header */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-[#E7E6ED] text-[#24195D] shrink-0">
              {isRunning ? (
                <>
                  <span className="absolute inset-0 rounded-xl bg-[#24195D]/20 animate-ping" />
                  <RefreshCw className="w-4 h-4 animate-spin relative z-10" />
                </>
              ) : runStatus === 'COMPLETED' ? (
                <Check className="w-4 h-4" />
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
                  ? `${funnel.finalMatched} qualified matches ready from ${funnel.totalFetched} raw openings scanned.`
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
                className="px-3.5 py-2 bg-[#1F1952] hover:bg-[#181344] text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Jobs ({jobsCount})</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Animated 5-Stage Interactive Stepper */}
        <div className="px-5 py-4 space-y-4">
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
                <div key={stage.id} className="relative flex flex-col items-center text-center group">
                  {/* Connector Beam to Next Node */}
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

                  {/* Stage Node */}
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

          {/* Shimmering Progress Track */}
          <div className="relative w-full h-2 bg-[#F2F3F7] rounded-full overflow-hidden border border-[#D6D5E3]/60">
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

          {/* Search Plan Pills (when PLAN_CREATED telemetry exists) */}
          {funnel.planPayload && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
              <span className="font-semibold text-slate-500 mr-1">Plan:</span>
              {(funnel.planPayload.locations || []).map((loc) => (
                <span key={loc} className="px-2 py-0.5 rounded-md bg-[#F2F3F7] border border-[#D6D5E3] text-slate-700 font-medium">
                  {loc}
                </span>
              ))}
              {(funnel.planPayload.experience_levels || []).length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#E7E6ED] text-[#1F1952] font-medium capitalize">
                  {funnel.planPayload.experience_levels.join(', ')}
                </span>
              )}
              {funnel.planPayload.posted_within_days && (
                <span className="px-2 py-0.5 rounded-md bg-[#F2F3F7] border border-[#D6D5E3] text-slate-600">
                  ≤ {funnel.planPayload.posted_within_days}d fresh
                </span>
              )}
              {funnel.planPayload.min_match_score !== undefined && (
                <span className="px-2 py-0.5 rounded-md bg-[#F2F3F7] border border-[#D6D5E3] text-slate-600">
                  Score ≥ {funnel.planPayload.min_match_score}%
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Live Data Discovery & Filtering Funnel */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3]/90 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#24195D] flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" />
              <span>Live Data Filtering Funnel</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Shows every raw job fetched from live portals and how rules filter them down to your top matches.
            </p>
          </div>
          {sourceEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {sourceEntries.map(([src, count]) => (
                <span
                  key={src}
                  className="px-2 py-0.5 rounded-lg bg-[#F2F3F7] border border-[#D6D5E3] text-[11px] font-semibold text-slate-700"
                >
                  {src}: {count}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 3-Step Visual Funnel Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
          {/* Funnel Step 1: Total Raw Fetched */}
          <div className="relative rounded-xl border border-[#D6D5E3] bg-[#F2F3F7]/70 p-4 flex flex-col justify-between transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                1. Total Raw Fetched
              </span>
              {isRunning && activeIndex <= 1 && (
                <span className="w-2 h-2 rounded-full bg-[#24195D] animate-ping" />
              )}
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <strong className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {funnel.totalFetched}
              </strong>
              <span className="text-xs text-slate-500">live listings</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Collected across configured job feeds & search queries.
            </p>
            <ArrowRight className="hidden md:block w-4 h-4 text-[#24195D]/50 absolute -right-2.5 top-1/2 -translate-y-1/2 bg-white rounded-full z-10" />
          </div>

          {/* Funnel Step 2: Filtered Out by Rules */}
          <div className="relative rounded-xl border border-[#D6D5E3] bg-white p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                2. Filtered Out by Rules
              </span>
              <Filter className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <strong className="text-2xl font-extrabold text-slate-800 tabular-nums">
                {funnel.rejectedCount !== undefined ? funnel.rejectedCount : 0}
              </strong>
              <span className="text-xs text-slate-500">
                mismatches{funnel.duplicatesSkipped > 0 ? ` + ${funnel.duplicatesSkipped} dupes` : ''}
              </span>
            </div>
            {breakdownItems.length > 0 ? (
              <div className="flex flex-wrap gap-1 mt-2.5">
                {breakdownItems.map((b) => (
                  <span
                    key={b.key}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${b.tone}`}
                  >
                    {b.label}: {b.count}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-2">
                Location, Work Mode, Experience, Freshness & Score checks.
              </p>
            )}
            <ArrowRight className="hidden md:block w-4 h-4 text-[#24195D]/50 absolute -right-2.5 top-1/2 -translate-y-1/2 bg-white rounded-full z-10" />
          </div>

          {/* Funnel Step 3: Top Ranked Matches Selected */}
          <div className="rounded-xl border border-[#C4C7D8] bg-[#E7E6ED]/60 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#24195D]">
                3. Top Matches Kept
              </span>
              <Sparkles className="w-3.5 h-3.5 text-[#24195D]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <strong className="text-2xl font-extrabold text-[#1F1952] tabular-nums">
                {funnel.finalMatched}
              </strong>
              <span className="text-xs text-[#24195D]/80 font-medium">
                unique jobs{funnel.strongMatches !== null ? ` (${funnel.strongMatches} strong ≥80%)` : ''}
              </span>
            </div>
            <p className="text-[11px] text-[#1F1952]/75 mt-2">
              Ranked highest-to-lowest CV match & deduplicated across runs.
            </p>
          </div>
        </div>

        {/* Visual Conversion Ratio Bar */}
        {funnel.totalFetched > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
              {keptPct > 0 && (
                <div
                  className="bg-[#24195D] transition-all duration-500"
                  style={{ width: `${keptPct}%` }}
                  title={`Kept: ${funnel.finalMatched}`}
                />
              )}
              {dupePct > 0 && (
                <div
                  className="bg-slate-400 transition-all duration-500"
                  style={{ width: `${dupePct}%` }}
                  title={`Duplicates skipped: ${funnel.duplicatesSkipped}`}
                />
              )}
              {filteredPct > 0 && (
                <div
                  className="bg-amber-300/80 transition-all duration-500"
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
                <span className="w-2 h-2 rounded-full bg-amber-300" />
                Filtered by Rules ({filteredPct}%)
              </span>
              {funnel.duplicatesSkipped > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  Duplicates Removed ({dupePct}%)
                </span>
              )}
            </div>
          </div>
        )}

        {/* Decision Summary Banner */}
        {funnel.decisionEvent && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#E7E6ED]/75 border border-[#C4C7D8] text-xs text-[#1F1952] font-medium animate-slideUpFade">
            {funnel.decisionEvent.message}
          </div>
        )}
      </div>

      {/* 3. Live Execution Stream & Recent Runs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#D6D5E3]/90 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800">Live Execution Feed</span>
              <span className="text-[11px] font-mono text-slate-400">({agentLogs.length})</span>
            </div>
            <button
              type="button"
              onClick={() => fetchRunsAndLogs()}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isRunning ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div ref={logContainerRef} className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {isRunning && agentLogs.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <RefreshCw className="w-5 h-5 text-[#24195D] animate-spin mx-auto" />
                <p className="text-xs text-slate-600">Connecting to live job feeds & building search plan...</p>
              </div>
            ) : agentLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No logs recorded yet. Click &quot;Run Agent&quot; to begin.
              </div>
            ) : (
              agentLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-2.5 text-xs flex items-start justify-between gap-3 hover:bg-[#F2F3F7]/70 animate-fadeIn"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono font-semibold uppercase text-[10px] shrink-0 ${getStageTextClass(
                        log.stage
                      )}`}
                    >
                      {log.stage}
                    </span>
                    <span className="text-slate-700 leading-relaxed break-words">{log.message}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                    {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#D6D5E3]/90 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Recent Runs</span>
            <span className="text-[11px] text-slate-400">{runHistory.length}</span>
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {runHistory.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No history yet.</div>
            ) : (
              runHistory.slice(0, 6).map((run) => {
                const isSelected = activeRun?.id === run.id;
                const statusUpper = String(run.status || '').toUpperCase();
                return (
                  <button
                    key={run.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => selectAgentRun && selectAgentRun(run)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      isSelected ? 'bg-[#E7E6ED]/60' : 'hover:bg-[#F2F3F7]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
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
                        <div className="text-xs font-semibold text-slate-800">
                          {run.jobs_matched ?? 0} matched
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {run.started_at ? new Date(run.started_at).toLocaleString() : ''}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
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
