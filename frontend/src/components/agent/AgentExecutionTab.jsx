import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Database,
  Filter,
  Globe,
  Play,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Terminal,
} from 'lucide-react';
import { ExecutionSkeleton } from '../layout/Skeletons';

const PIPELINE_STAGES = [
  { id: 'PLANNING', label: 'Plan', sublabel: 'Queries & Rules', Icon: Compass },
  { id: 'DISCOVERY', label: 'Execute', sublabel: 'Scan Portals', Icon: Radar },
  { id: 'VALIDATION', label: 'Validate', sublabel: 'Gate Funnel', Icon: Filter },
  { id: 'DECISION', label: 'Decide', sublabel: 'Rank Top Fit', Icon: Sparkles },
  { id: 'COMPLETED', label: 'Ready', sublabel: 'Matches Ready', Icon: Check },
];

const BREAKDOWN_LABELS = [
  { key: 'duplicate_or_seen', label: 'Already Seen / Dupes', barColor: 'bg-slate-400', dot: 'bg-slate-400', desc: 'Already shown in earlier runs' },
  { key: 'location_or_work_mode', label: 'Location / Work Mode', barColor: 'bg-indigo-400', dot: 'bg-indigo-400', desc: 'Outside target city/region or mode' },
  { key: 'experience_mismatch', label: 'Experience Level', barColor: 'bg-[#24195D]', dot: 'bg-[#24195D]', desc: 'Requires more years than selected tier' },
  { key: 'role_mismatch', label: 'Role Mismatch', barColor: 'bg-rose-400', dot: 'bg-rose-400', desc: 'Title/domain outside target roles' },
  { key: 'expired_date', label: 'Date Window', barColor: 'bg-amber-500', dot: 'bg-amber-500', desc: 'Older than freshness window' },
  { key: 'below_min_score', label: 'Below Min Score', barColor: 'bg-slate-500', dot: 'bg-slate-500', desc: 'Below minimum CV match %' },
  { key: 'trimmed_overflow', label: 'Overflow Trimmed', barColor: 'bg-[#362882]', dot: 'bg-[#362882]', desc: 'Lower-ranked beyond Top-N cap' },
  { key: 'other_gate', label: 'Other Rules', barColor: 'bg-slate-400', dot: 'bg-slate-400', desc: 'Invalid link or incomplete metadata' },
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
  const scannedQueries = [];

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
      if (payload.query) {
        scannedQueries.push({
          source: src,
          query: payload.query,
          location: payload.location,
          count: Number(payload.batch_fetched || 0),
        });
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
    scannedQueries,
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

function FlowStepBadge({ stepNum, active, done, failed }) {
  if (failed) {
    return (
      <span className="w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center text-[11px] font-bold shrink-0">
        <AlertCircle className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (active) {
    return (
      <span className="relative w-6 h-6 rounded-full bg-[#24195D] text-white flex items-center justify-center text-[11px] font-bold shrink-0 ring-4 ring-[#24195D]/20">
        <RefreshCw className="w-3 h-3 animate-spin" />
      </span>
    );
  }
  if (done) {
    return (
      <span className="w-6 h-6 rounded-full bg-[#24195D] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
        <Check className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-slate-500 flex items-center justify-center text-[11px] font-bold shrink-0">
      {stepNum}
    </span>
  );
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
  const [showRawLogs, setShowRawLogs] = useState(false);
  const logContainerRef = useRef(null);

  useEffect(() => {
    if (!isRunning) return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (isRunning && showRawLogs && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [agentLogs.length, isRunning, showRawLogs]);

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

  // Determine step completion flags for the Visual Behind-the-Scenes Flow
  const isStageDone = (idx) =>
    runStatus === 'COMPLETED' || (!isRunning && runStatus === 'FAILED' && failedIndex > idx) || activeIndex > idx;
  const isStageActive = (idx) => isRunning && activeIndex === idx;
  const isStageFailed = (idx) => failedIndex === idx;

  if (initialLoading) {
    return <ExecutionSkeleton />;
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* 1. Top Control & Live Stepper Hero */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden">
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
                    ? `${activeStageMeta?.label || 'Executing'}: ${activeStageMeta?.sublabel || 'Working...'}`
                    : runStatus === 'COMPLETED'
                    ? 'Live Agent Workflow Complete'
                    : runStatus === 'STOPPED'
                    ? 'Execution Stopped'
                    : runStatus === 'FAILED'
                    ? 'Execution Failed'
                    : 'Behind-the-Scenes Agent Workflow'}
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
                  ? latestLog?.message || 'Planning queries & scanning live job APIs...'
                  : runStatus === 'STOPPED'
                  ? 'Execution stopped cleanly by user request.'
                  : runStatus === 'FAILED'
                  ? activeRun?.error_summary || 'Execution stopped due to an error.'
                  : runStatus === 'COMPLETED'
                  ? `${funnel.finalMatched} best matches delivered from ${funnel.totalFetched} raw openings scanned.`
                  : 'Click "Run Agent" to watch how JobPilot searches portals, filters mismatches, and picks your top fits.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isRunning && activeRun?.id && activeRun.id !== 'pending' && handleStopAgentRun && (
              <button
                type="button"
                onClick={handleStopAgentRun}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
        <div className="px-5 py-4 space-y-3">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2 items-center">
            {PIPELINE_STAGES.map((stage, idx) => {
              const IconComp = stage.Icon;
              const isFailed = isStageFailed(idx);
              const isDone = isStageDone(idx);
              const isActive = isStageActive(idx);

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
        </div>
      </div>

      {/* 2. Visual Behind-the-Scenes Flow Walkthrough (User-Friendly Step-by-Step Story) */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F2F3F7] border border-[#D6D5E3] flex items-center justify-center text-[#24195D] shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#1F1952]">
                Live Data Filtering Funnel
              </h4>
              <p className="text-[11px] text-slate-500">
                Behind-the-scenes flow: how the agent builds searches, scans live APIs, and filters down to your best fits.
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
                  <span className={`w-1.5 h-1.5 rounded-full bg-[#24195D] ${isRunning ? 'animate-ping' : ''}`} />
                  <span>{`${src}: ${count}`}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Visual Flow Step 1 & Step 2 Side-by-Side */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Flow Step 1: Planning Search Queries & Rules */}
          <div
            className={`lg:col-span-5 rounded-xl border p-4 transition-all ${
              isStageActive(0)
                ? 'border-[#24195D] bg-[#E7E6ED]/40 shadow-xs'
                : 'border-[#D6D5E3] bg-[#F2F3F7]/75'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <FlowStepBadge
                  stepNum="1"
                  active={isStageActive(0)}
                  done={isStageDone(0)}
                  failed={isStageFailed(0)}
                />
                <div>
                  <h5 className="text-xs font-bold text-[#1F1952]">Search Plan Built</h5>
                  <p className="text-[10px] text-slate-500">Generated from your CV skills & target rules</p>
                </div>
              </div>
              <Search className="w-3.5 h-3.5 text-slate-400" />
            </div>

            {funnel.planPayload ? (
              <div className="space-y-2.5">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">
                    Search Queries Sent
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(funnel.planPayload.queries || []).map((q) => (
                      <span
                        key={q}
                        className="px-2 py-0.5 rounded-md bg-white border border-[#D6D5E3] text-[11px] font-medium text-slate-700"
                      >
                        &ldquo;{q}&rdquo;
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">
                    Applied Rules
                  </span>
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    {(funnel.planPayload.locations || []).map((loc) => (
                      <span key={loc} className="px-2 py-0.5 rounded-full bg-[#E7E6ED] text-[#1F1952] font-semibold">
                        {loc}
                      </span>
                    ))}
                    {(funnel.planPayload.experience_levels || []).length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#D6D5E3] text-slate-700 capitalize">
                        {funnel.planPayload.experience_levels.join(', ')}
                      </span>
                    )}
                    {funnel.planPayload.posted_within_days && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#D6D5E3] text-slate-600">
                        ≤ {funnel.planPayload.posted_within_days}d fresh
                      </span>
                    )}
                    {funnel.planPayload.min_match_score !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#D6D5E3] text-slate-600">
                        Score ≥ {funnel.planPayload.min_match_score}%
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic py-2">
                {isRunning ? 'Building tailored search queries from your CV...' : 'Run the agent to see search queries & rules.'}
              </p>
            )}
          </div>

          {/* Flow Step 2: Live Portal Scanning */}
          <div
            className={`lg:col-span-7 rounded-xl border p-4 transition-all ${
              isStageActive(1)
                ? 'border-[#24195D] bg-[#E7E6ED]/40 shadow-xs'
                : 'border-[#D6D5E3] bg-[#F2F3F7]/75'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <FlowStepBadge
                  stepNum="2"
                  active={isStageActive(1)}
                  done={isStageDone(1)}
                  failed={isStageFailed(1)}
                />
                <div>
                  <h5 className="text-xs font-bold text-[#1F1952]">Scanning Live Job Portals</h5>
                  <p className="text-[10px] text-slate-500">Unfiltered raw listings collected directly from APIs</p>
                </div>
              </div>
              <div className="text-right">
                <div className="flex items-baseline gap-1.5 justify-end">
                  <strong className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {funnel.totalFetched}
                  </strong>
                  <span className="text-[11px] text-slate-500 font-medium">raw jobs</span>
                </div>
              </div>
            </div>

            {funnel.scannedQueries.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                {funnel.scannedQueries.map((item, idx) => (
                  <div
                    key={`${item.source}-${item.query}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-[#D6D5E3]/80 text-[11px] animate-fadeIn"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Globe className="w-3 h-3 text-[#24195D] shrink-0" />
                      <span className="font-semibold text-slate-700 truncate">{item.query}</span>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-[#24195D] bg-[#E7E6ED] px-1.5 py-0.5 rounded shrink-0">
                      +{item.count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg bg-white/80 border border-[#D6D5E3]/70 p-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {isRunning
                    ? 'Querying external job feeds (LinkedIn / Indeed / Remotive)...'
                    : 'All raw listings collected before rule filtering appear here.'}
                </span>
                {isRunning && <RefreshCw className="w-3.5 h-3.5 text-[#24195D] animate-spin shrink-0" />}
              </div>
            )}
          </div>
        </div>

        {/* Animated Flow Connector */}
        <div className="flex justify-center -my-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#F2F3F7] border border-[#D6D5E3] text-[10px] font-semibold text-slate-500">
            <ArrowDown className={`w-3 h-3 text-[#24195D] ${isRunning ? 'animate-bounce' : ''}`} />
            <span>Filtering {funnel.totalFetched} raw listings through validation gates</span>
          </div>
        </div>

        {/* Flow Step 3: Gate-by-Gate Validation Waterfall */}
        <div
          className={`rounded-xl border p-4 transition-all ${
            isStageActive(2)
              ? 'border-[#24195D] bg-[#E7E6ED]/30 shadow-xs'
              : 'border-[#D6D5E3] bg-white'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2.5">
              <FlowStepBadge
                stepNum="3"
                active={isStageActive(2)}
                done={isStageDone(2)}
                failed={isStageFailed(2)}
              />
              <div>
                <h5 className="text-xs font-bold text-[#1F1952]">Rule-by-Rule Validation Funnel</h5>
                <p className="text-[10px] text-slate-500">
                  Every mismatch removed automatically so you never waste time applying to wrong jobs
                </p>
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 self-end sm:self-center">
              <strong className="text-2xl font-extrabold text-slate-800 tabular-nums">
                {funnel.rejectedCount !== undefined ? funnel.rejectedCount : 0}
              </strong>
              <span className="text-[11px] text-slate-500">
                filtered out{funnel.duplicatesSkipped > 0 ? ` · ${funnel.duplicatesSkipped} dupes` : ''}
              </span>
            </div>
          </div>

          {breakdownItems.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {breakdownItems.map((b) => {
                const share = Math.max(4, Math.min(100, Math.round((b.count / totalForRatio) * 100)));
                return (
                  <div
                    key={b.key}
                    className="rounded-lg bg-[#F2F3F7]/80 border border-[#D6D5E3]/80 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                        <span className={`w-2 h-2 rounded-full ${b.dot}`} />
                        <span>{`${b.label}: ${b.count}`}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{share}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${b.barColor}`}
                        style={{ width: `${share}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">{b.desc}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 italic py-1">
              Deduplication, Location, Work Mode, Experience Level, Date Window & Min Score filters run here.
            </p>
          )}

          {/* Clean Conversion Ratio Bar */}
          {funnel.totalFetched > 0 && (
            <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-1.5">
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
        </div>

        {/* Animated Flow Connector */}
        <div className="flex justify-center -my-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#E7E6ED] border border-[#C4C7D8] text-[10px] font-semibold text-[#1F1952]">
            <ArrowDown className={`w-3 h-3 text-[#24195D] ${isRunning ? 'animate-bounce' : ''}`} />
            <span>3-Layer CV Scoring & Final Top-N Selection</span>
          </div>
        </div>

        {/* Flow Step 4 & 5: Decision & Final Ranked Result Card (10% Accent Spotlight) */}
        <div className="rounded-xl bg-[#24195D] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm shadow-[#24195D]/15">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                  Step 4 & 5 · Final Decision & Ranked Matches
                </span>
                {funnel.topPick?.score && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold text-white">
                    Best Fit {funnel.topPick.score}%
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-white leading-relaxed mt-1 break-words">
                {funnel.decisionEvent?.message ||
                  (isRunning
                    ? 'Scoring qualified matches against your CV skills & selecting Top ranked openings...'
                    : 'Your verified Top matches will be ranked and summarized here.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <div className="text-right">
              <div className="text-2xl font-extrabold text-white tabular-nums leading-none">
                {funnel.finalMatched}
              </div>
              <span className="text-[10px] text-white/75">top selected</span>
            </div>
            {!isRunning && (hasEverRun || jobsCount > 0) && (
              <button
                type="button"
                onClick={() => setActiveTab('jobs')}
                className="px-3.5 py-2 bg-white hover:bg-[#F2F3F7] text-[#1F1952] font-bold text-xs rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Open Jobs</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Recent Runs & Collapsible Technical Log */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">Run History</span>
            <span className="px-1.5 py-0.5 rounded-md bg-[#F2F3F7] text-[10px] font-mono font-semibold text-slate-500">
              {runHistory.length}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fetchRunsAndLogs()}
              className="text-[11px] font-semibold text-slate-500 hover:text-[#24195D] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${isRunning ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRawLogs((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-[#F2F3F7] hover:bg-[#E7E6ED] border border-[#D6D5E3] text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Terminal className="w-3 h-3 text-[#24195D]" />
              <span>Technical Feed ({agentLogs.length})</span>
              {showRawLogs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Horizontal/Grid Run History Pills */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {runHistory.length === 0 ? (
            <div className="sm:col-span-2 lg:col-span-4 py-4 text-center text-xs text-slate-400">
              No previous runs yet.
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
                  className={`text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer disabled:cursor-not-allowed flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#E7E6ED]/70 border-[#24195D] shadow-2xs'
                      : 'bg-[#F2F3F7]/60 border-[#D6D5E3] hover:bg-[#F2F3F7]'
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
                      <div className="text-xs font-bold text-slate-800">
                        {run.jobs_matched ?? 0} matched
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {run.started_at ? new Date(run.started_at).toLocaleString() : ''}
                      </div>
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-[#D6D5E3] text-[10px] font-mono font-semibold text-slate-600 shrink-0">
                    +{run.jobs_discovered ?? 0}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Collapsible Developer Execution Feed */}
        {showRawLogs && (
          <div ref={logContainerRef} className="border-t border-slate-100 divide-y divide-slate-100 max-h-64 overflow-y-auto bg-[#F2F3F7]/40">
            {agentLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No logs recorded yet.</div>
            ) : (
              agentLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-2 text-xs flex items-start justify-between gap-3 hover:bg-white/80 transition-colors"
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
        )}
      </div>
    </div>
  );
}
