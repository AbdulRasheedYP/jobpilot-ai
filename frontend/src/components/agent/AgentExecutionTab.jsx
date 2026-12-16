import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Filter,
  Play,
  Radar,
  RefreshCw,
  Sparkles,
  Square,
  Terminal,
} from 'lucide-react';
import { ExecutionSkeleton } from '../layout/Skeletons';

const PIPELINE_STAGES = [
  { id: 'PLANNING', label: 'Plan', Icon: Compass },
  { id: 'DISCOVERY', label: 'Execute', Icon: Radar },
  { id: 'VALIDATION', label: 'Validate', Icon: Filter },
  { id: 'DECISION', label: 'Decide', Icon: Sparkles },
  { id: 'COMPLETED', label: 'Ready', Icon: Check },
];

const BREAKDOWN_LABELS = [
  { key: 'experience_mismatch', label: 'Experience Level', dot: 'bg-[#24195D]' },
  { key: 'location_or_work_mode', label: 'Location / Work Mode', dot: 'bg-indigo-400' },
  { key: 'role_mismatch', label: 'Role Mismatch', dot: 'bg-rose-400' },
  { key: 'below_min_score', label: 'Below Min Score', dot: 'bg-slate-500' },
  { key: 'duplicate_or_seen', label: 'Already Seen / Dupes', dot: 'bg-slate-400' },
  { key: 'expired_date', label: 'Date Window', dot: 'bg-amber-500' },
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
    finalMatched: Number(finalMatched || 0),
    strongMatches,
    topPick,
    completedCalls: Number(completedCalls || 0),
    totalCalls: Number(totalCalls || 0),
    decisionEvent,
  };
}

function FlowDot({ stepNum, isActive, isDone, isFailed }) {
  return (
    <div
      className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-all duration-300 ${
        isFailed
          ? 'bg-rose-600 text-white'
          : isActive
          ? 'bg-[#24195D] text-white animate-softBreathing scale-105'
          : isDone
          ? 'bg-[#24195D] text-white'
          : 'bg-[#F2F3F7] border border-[#D6D5E3] text-slate-400'
      }`}
    >
      {isActive ? (
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
      ) : isDone ? (
        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
      ) : isFailed ? (
        <AlertCircle className="w-3.5 h-3.5" />
      ) : (
        stepNum
      )}
    </div>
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
  const [showLogs, setShowLogs] = useState(false);
  const logContainerRef = useRef(null);

  useEffect(() => {
    if (!isRunning) return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (isRunning && showLogs && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [agentLogs.length, isRunning, showLogs]);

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

  const breakdownItems = BREAKDOWN_LABELS.map((item) => ({
    ...item,
    count: Number(funnel.breakdown?.[item.key] || 0),
  })).filter((item) => item.count > 0);

  const sourceEntries = Object.entries(funnel.sourceStats || {});
  const totalForRatio = Math.max(1, funnel.totalFetched || funnel.finalMatched || 1);
  const keptPct = Math.min(100, Math.round((funnel.finalMatched / totalForRatio) * 100));
  const dupePct = Math.min(100 - keptPct, Math.round((funnel.duplicatesSkipped / totalForRatio) * 100));
  const filteredPct = Math.max(0, 100 - keptPct - dupePct);

  const isStageDone = (idx) =>
    runStatus === 'COMPLETED' || (!isRunning && runStatus === 'FAILED' && failedIndex > idx) || activeIndex > idx;
  const isStageActive = (idx) => isRunning && activeIndex === idx;
  const isStageFailed = (idx) => failedIndex === idx;

  if (initialLoading) {
    return <ExecutionSkeleton />;
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Main Minimal Workflow Card */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden">
        {/* Header Bar */}
        <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isRunning
                  ? 'bg-[#24195D] animate-ping'
                  : runStatus === 'COMPLETED'
                  ? 'bg-[#24195D]'
                  : runStatus === 'FAILED'
                  ? 'bg-rose-500'
                  : 'bg-slate-300'
              }`}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {isRunning
                    ? 'Agent Workflow Running...'
                    : runStatus === 'COMPLETED'
                    ? 'Live Data Filtering Funnel'
                    : runStatus === 'STOPPED'
                    ? 'Execution Stopped'
                    : runStatus === 'FAILED'
                    ? 'Execution Failed'
                    : 'Live Data Filtering Funnel'}
                </h3>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {formatDuration(durationSeconds)}
                </span>
                {isRunning && funnel.totalCalls > 0 && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E7E6ED] text-[#24195D]">
                    {funnel.completedCalls}/{funnel.totalCalls} feeds
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {isRunning
                  ? latestLog?.message || 'Preparing search plan and scanning live portals...'
                  : runStatus === 'FAILED'
                  ? activeRun?.error_summary || 'Execution stopped due to an error.'
                  : runStatus === 'COMPLETED'
                  ? `Filtered ${funnel.totalFetched} raw openings down to ${funnel.finalMatched} best CV matches.`
                  : 'Run the agent to watch each step from search planning to final match ranking.'}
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

        {/* Minimal Horizontal Flow Progress Rail */}
        <div className="px-6 py-4 bg-[#F2F3F7]/45 border-b border-slate-100 space-y-3">
          <div className="grid grid-cols-5 gap-2 items-center">
            {PIPELINE_STAGES.map((stage, idx) => {
              const IconComp = stage.Icon;
              const isFailed = isStageFailed(idx);
              const isDone = isStageDone(idx);
              const isActive = isStageActive(idx);

              return (
                <div key={stage.id} className="relative flex flex-col items-center text-center">
                  {idx < PIPELINE_STAGES.length - 1 && (
                    <div className="hidden sm:block absolute top-3.5 left-[58%] right-[-42%] h-0.5 bg-slate-200 rounded-full overflow-hidden z-0">
                      <div
                        className={`h-full transition-all duration-500 ${
                          isDone ? 'w-full bg-[#24195D]' : isActive ? 'w-1/2 bg-[#24195D]/70' : 'w-0'
                        }`}
                      />
                      {isActive && (
                        <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/95 to-transparent animate-flowBeam" />
                      )}
                    </div>
                  )}

                  <div
                    className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-300 ${
                      isFailed
                        ? 'bg-rose-600 text-white'
                        : isActive
                        ? 'bg-[#24195D] text-white animate-softBreathing scale-110'
                        : isDone
                        ? 'bg-[#24195D] text-white'
                        : 'bg-white border border-[#D6D5E3] text-slate-400'
                    }`}
                  >
                    {isActive ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : isDone ? (
                      <Check className="w-3 h-3 stroke-[2.5]" />
                    ) : isFailed ? (
                      <AlertCircle className="w-3 h-3" />
                    ) : (
                      <IconComp className="w-3 h-3" />
                    )}
                  </div>

                  <span
                    className={`mt-1.5 text-[11px] font-semibold ${
                      isFailed ? 'text-rose-700' : isActive || isDone ? 'text-[#1F1952]' : 'text-slate-400'
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="relative w-full h-1 bg-[#E7E6ED] rounded-full overflow-hidden">
            <div
              className={`relative h-full rounded-full transition-all duration-500 overflow-hidden ${
                runStatus === 'FAILED' ? 'bg-rose-500' : 'bg-[#24195D]'
              }`}
              style={{ width: `${progressPct}%` }}
            >
              {isRunning && (
                <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-flowBeam" />
              )}
            </div>
          </div>
        </div>

        {/* Clean Behind-the-Scenes Vertical Flow Timeline */}
        <div className="p-6 space-y-0">
          {/* Step 1: Query & Rule Plan */}
          <div className="relative flex gap-4 pb-6 animate-slideUpFade">
            <div className="relative flex flex-col items-center">
              <FlowDot
                stepNum="1"
                isActive={isStageActive(0)}
                isDone={isStageDone(0)}
                isFailed={isStageFailed(0)}
              />
              <div className="w-0.5 flex-1 mt-1.5 bg-[#E7E6ED] relative overflow-hidden rounded-full">
                {(isStageActive(0) || isStageActive(1)) && (
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-transparent via-[#24195D] to-transparent animate-flowPulseY" />
                )}
                {isStageDone(0) && <div className="w-full h-full bg-[#24195D]/30" />}
              </div>
            </div>

            <div className="flex-1 min-w-0 pt-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[#1F1952]">Search Strategy Planned</h4>
                <span className="text-[11px] text-slate-400">CV skills & search preferences</span>
              </div>

              {funnel.planPayload ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(funnel.planPayload.queries || []).map((q) => (
                    <span
                      key={q}
                      className="px-2.5 py-1 rounded-lg bg-[#F2F3F7] border border-[#D6D5E3] text-[11px] font-semibold text-slate-700"
                    >
                      &ldquo;{q}&rdquo;
                    </span>
                  ))}
                  {(funnel.planPayload.locations || []).map((loc) => (
                    <span key={loc} className="px-2 py-0.5 rounded-full bg-[#E7E6ED] text-[#1F1952] text-[10px] font-semibold">
                      {loc}
                    </span>
                  ))}
                  {(funnel.planPayload.experience_levels || []).length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F2F3F7] text-slate-600 text-[10px] capitalize">
                      {funnel.planPayload.experience_levels.join(', ')}
                    </span>
                  )}
                  {funnel.planPayload.posted_within_days && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F2F3F7] text-slate-600 text-[10px]">
                      ≤ {funnel.planPayload.posted_within_days}d
                    </span>
                  )}
                  {funnel.planPayload.min_match_score !== undefined && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F2F3F7] text-slate-600 text-[10px]">
                      ≥ {funnel.planPayload.min_match_score}%
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 mt-1">
                  {isRunning ? 'Building tailored search queries...' : 'Queries & target rules will appear here.'}
                </p>
              )}
            </div>
          </div>

          {/* Step 2: Live API Scan */}
          <div className="relative flex gap-4 pb-6 animate-slideUpFade" style={{ animationDelay: '60ms' }}>
            <div className="relative flex flex-col items-center">
              <FlowDot
                stepNum="2"
                isActive={isStageActive(1)}
                isDone={isStageDone(1)}
                isFailed={isStageFailed(1)}
              />
              <div className="w-0.5 flex-1 mt-1.5 bg-[#E7E6ED] relative overflow-hidden rounded-full">
                {(isStageActive(1) || isStageActive(2)) && (
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-transparent via-[#24195D] to-transparent animate-flowPulseY" />
                )}
                {isStageDone(1) && <div className="w-full h-full bg-[#24195D]/30" />}
              </div>
            </div>

            <div className="flex-1 min-w-0 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-[#1F1952]">Raw Jobs Scanned From Live APIs</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">All unfiltered openings retrieved before applying gates</p>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <strong className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {funnel.totalFetched}
                  </strong>
                  <span className="text-xs text-slate-500">raw</span>
                </div>
              </div>

              {sourceEntries.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {sourceEntries.map(([src, count]) => (
                    <span
                      key={src}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F2F3F7] border border-[#D6D5E3] text-[11px] font-semibold text-slate-700"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full bg-[#24195D] ${isRunning ? 'animate-ping' : ''}`} />
                      <span>{`${src}: ${count}`}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Rule Filtering Funnel */}
          <div className="relative flex gap-4 pb-6 animate-slideUpFade" style={{ animationDelay: '120ms' }}>
            <div className="relative flex flex-col items-center">
              <FlowDot
                stepNum="3"
                isActive={isStageActive(2)}
                isDone={isStageDone(2)}
                isFailed={isStageFailed(2)}
              />
              <div className="w-0.5 flex-1 mt-1.5 bg-[#E7E6ED] relative overflow-hidden rounded-full">
                {(isStageActive(2) || isStageActive(3)) && (
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-transparent via-[#24195D] to-transparent animate-flowPulseY" />
                )}
                {isStageDone(2) && <div className="w-full h-full bg-[#24195D]/30" />}
              </div>
            </div>

            <div className="flex-1 min-w-0 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-[#1F1952]">Filtered Out by Validation Rules</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Mismatches & duplicates eliminated automatically
                  </p>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <strong className="text-2xl font-extrabold text-slate-800 tabular-nums">
                    {funnel.rejectedCount !== undefined ? funnel.rejectedCount : 0}
                  </strong>
                  <span className="text-xs text-slate-500">
                    filtered{funnel.duplicatesSkipped > 0 ? ` · ${funnel.duplicatesSkipped} dupes` : ''}
                  </span>
                </div>
              </div>

              {breakdownItems.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {breakdownItems.map((b) => (
                    <span
                      key={b.key}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F2F3F7] border border-[#D6D5E3] text-[11px] font-medium text-slate-700"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${b.dot}`} />
                      <span>{`${b.label}: ${b.count}`}</span>
                    </span>
                  ))}
                </div>
              )}

              {funnel.totalFetched > 0 && (
                <div className="mt-3 space-y-1">
                  <div className="w-full h-1.5 rounded-full bg-[#F2F3F7] overflow-hidden flex">
                    {keptPct > 0 && (
                      <div className="bg-[#24195D] transition-all duration-500" style={{ width: `${keptPct}%` }} />
                    )}
                    {dupePct > 0 && (
                      <div className="bg-[#9E9BB8] transition-all duration-500" style={{ width: `${dupePct}%` }} />
                    )}
                    {filteredPct > 0 && (
                      <div className="bg-[#D6D5E3] transition-all duration-500" style={{ width: `${filteredPct}%` }} />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-400">
                    <span>Kept {keptPct}%</span>
                    <span>Rule Filtered {filteredPct}%</span>
                    {funnel.duplicatesSkipped > 0 && <span>Duplicates {dupePct}%</span>}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Step 4: Final Decision & Ranked Top Matches */}
          <div className="relative flex gap-4 animate-slideUpFade" style={{ animationDelay: '180ms' }}>
            <div className="relative flex flex-col items-center">
              <FlowDot
                stepNum="4"
                isActive={isStageActive(3) || isStageActive(4)}
                isDone={isStageDone(3) && runStatus === 'COMPLETED'}
                isFailed={isStageFailed(3)}
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="rounded-xl bg-[#24195D] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm shadow-[#24195D]/15">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                      Top Qualified Matches Selected
                    </span>
                    {funnel.topPick?.score && (
                      <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold">
                        Best Fit {funnel.topPick.score}%
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-white/95 leading-relaxed break-words">
                    {funnel.decisionEvent?.message ||
                      (isRunning
                        ? 'Scoring qualified jobs against your CV & ranking top fits...'
                        : 'Your ranked top matches & best fit recommendation appear here.')}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-white tabular-nums leading-none">
                      {funnel.finalMatched}
                    </div>
                    <span className="text-[10px] text-white/75">selected</span>
                  </div>
                  {!isRunning && (hasEverRun || jobsCount > 0) && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('jobs')}
                      className="px-3.5 py-2 bg-white hover:bg-[#F2F3F7] text-[#1F1952] font-bold text-xs rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>View Jobs</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Bottom Strip: Recent Runs + Optional Technical Log */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3] shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">Recent Runs</span>
            <span className="text-[11px] font-mono text-slate-400">({runHistory.length})</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchRunsAndLogs()}
              className="text-[11px] font-semibold text-slate-500 hover:text-[#24195D] inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isRunning ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLogs((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-[#F2F3F7] hover:bg-[#E7E6ED] border border-[#D6D5E3] text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Terminal className="w-3 h-3 text-[#24195D]" />
              <span>Logs ({agentLogs.length})</span>
              {showLogs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        </div>

        <div className="p-3.5 flex flex-wrap gap-2">
          {runHistory.length === 0 ? (
            <span className="text-xs text-slate-400 px-2 py-1">No previous runs yet.</span>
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
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-[#E7E6ED]/80 border-[#24195D]'
                      : 'bg-[#F2F3F7]/70 border-[#D6D5E3] hover:bg-[#F2F3F7]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      statusUpper === 'COMPLETED'
                        ? 'bg-[#24195D]'
                        : statusUpper === 'FAILED'
                        ? 'bg-rose-500'
                        : 'bg-amber-500'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-800">{run.jobs_matched ?? 0} matched</div>
                    <div className="text-[10px] text-slate-400">
                      {run.started_at ? new Date(run.started_at).toLocaleString() : ''}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {showLogs && (
          <div ref={logContainerRef} className="border-t border-slate-100 divide-y divide-slate-100 max-h-60 overflow-y-auto bg-[#F2F3F7]/40">
            {agentLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No logs recorded yet.</div>
            ) : (
              agentLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-2 text-xs flex items-start justify-between gap-3 hover:bg-white/80"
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
