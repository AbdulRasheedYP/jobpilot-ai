import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Play,
  RefreshCw,
  Square,
} from 'lucide-react';
import { ExecutionSkeleton } from '../layout/Skeletons';

const PIPELINE_STAGES = [
  { id: 'PLANNING', label: 'Plan' },
  { id: 'DISCOVERY', label: 'Execute' },
  { id: 'VALIDATION', label: 'Validate' },
  { id: 'DECISION', label: 'Decide' },
  { id: 'COMPLETED', label: 'Ready' },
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
      return { activeIndex: 4, progressPct: 92, failedIndex: -1 };
    }
    if (seenStages.has('DECISION') || seenEvents.has('MATCHING_COMPLETED')) {
      return { activeIndex: 3, progressPct: 78, failedIndex: -1 };
    }
    if (seenStages.has('VALIDATION') || seenStages.has('MATCHING')) {
      return { activeIndex: 2, progressPct: 58, failedIndex: -1 };
    }
    if (seenStages.has('DISCOVERY') || seenEvents.has('PLAN_CREATED') || seenStages.has('PLANNING')) {
      return { activeIndex: 1, progressPct: 35, failedIndex: -1 };
    }
    return { activeIndex: 0, progressPct: 14, failedIndex: -1 };
  }

  return { activeIndex: -1, progressPct: 0, failedIndex: -1 };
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

  useEffect(() => {
    if (!isRunning) return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  const { activeIndex, progressPct, failedIndex } = computePipelineState(isRunning, activeRun, agentLogs);

  const startedMs = activeRun?.started_at ? new Date(activeRun.started_at).getTime() : 0;
  const finishedMs = activeRun?.finished_at ? new Date(activeRun.finished_at).getTime() : 0;
  const durationSeconds = isRunning
    ? startedMs
      ? Math.max(0, (nowMs - startedMs) / 1000)
      : 0
    : startedMs && finishedMs
    ? Math.max(0, (finishedMs - startedMs) / 1000)
    : 0;

  const validationEvent =
    (agentLogs || []).find((ev) => String(ev.event_type || '').toUpperCase() === 'PRE_DB_VALIDATION_COMPLETED') ||
    (agentLogs || []).find((ev) => String(ev.stage || '').toUpperCase() === 'VALIDATION' && ev.payload);
  const decisionEvent = (agentLogs || []).find(
    (ev) => String(ev.stage || '').toUpperCase() === 'DECISION' || String(ev.event_type || '').toUpperCase() === 'DECISION_MADE'
  );
  const fetchedCount = validationEvent?.payload?.total_fetched;
  const rejectedCount = validationEvent?.payload?.rejected_in_memory;
  const latestLog = agentLogs.length > 0 ? agentLogs[agentLogs.length - 1] : null;
  const runStatus = isRunning ? 'RUNNING' : String(activeRun?.status || 'IDLE').toUpperCase();

  if (initialLoading) {
    return <ExecutionSkeleton />;
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Unified Minimal Pipeline Card */}
      <div className="bg-white rounded-2xl border border-[#D6D5E3]/90 shadow-xs overflow-hidden">
        {/* Top Row: Live Status + Primary Actions */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 sm:mt-0 ${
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
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {isRunning
                    ? 'Running Live Validation...'
                    : runStatus === 'COMPLETED'
                    ? 'Validation Complete'
                    : runStatus === 'STOPPED'
                    ? 'Validation Stopped'
                    : runStatus === 'FAILED'
                    ? 'Validation Failed'
                    : 'Ready to Execute'}
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {formatDuration(durationSeconds)}
                </span>
              </div>
              <p className="text-xs text-slate-500 line-clamp-2 sm:truncate mt-0.5">
                {isRunning
                  ? latestLog?.message || 'Planning targeted queries & scanning real job APIs...'
                  : runStatus === 'STOPPED'
                  ? 'Execution stopped cleanly by user request.'
                  : runStatus === 'FAILED'
                  ? activeRun?.error_summary || 'Execution stopped due to an error.'
                  : runStatus === 'COMPLETED'
                  ? `${activeRun?.jobs_matched ?? jobsCount} qualified matches ready from ${
                      fetchedCount ?? activeRun?.jobs_discovered ?? 0
                    } scanned.`
                  : 'Launch an agent cycle to scan real portals with your CV & rules.'}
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
              className="px-3.5 py-2 bg-[#24195D] hover:bg-[#1F1952] disabled:opacity-60 text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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

        {/* Sleek Horizontal Stepper + Progress Bar */}
        <div className="px-5 py-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isFailed = failedIndex === idx;
              const isDone =
                runStatus === 'COMPLETED' ||
                (!isFailed && activeIndex > idx) ||
                (runStatus === 'FAILED' && failedIndex > idx);
              const isActive = isRunning && activeIndex === idx;

              return (
                <React.Fragment key={stage.id}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-all ${
                        isFailed
                          ? 'bg-rose-600 text-white'
                          : isActive
                          ? 'bg-[#24195D] text-white ring-4 ring-[#24195D]/15'
                          : isDone
                          ? 'bg-[#24195D] text-white'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {isActive ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : isDone ? (
                        <Check className="w-3 h-3" />
                      ) : isFailed ? (
                        <AlertCircle className="w-3 h-3" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span
                      className={`text-xs font-semibold truncate hidden sm:inline ${
                        isFailed
                          ? 'text-rose-700'
                          : isActive || isDone
                          ? 'text-slate-900'
                          : 'text-slate-400'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                  {idx < PIPELINE_STAGES.length - 1 && (
                    <div
                      className={`flex-1 h-px transition-colors ${
                        isDone ? 'bg-[#362882]' : 'bg-slate-200'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                runStatus === 'FAILED'
                  ? 'bg-rose-500'
                  : isRunning
                  ? 'bg-[#24195D] animate-pulse'
                  : 'bg-[#24195D]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Decision Summary Banner (when Decision stage completes) */}
        {decisionEvent && (
          <div className="mx-5 mb-3 px-3.5 py-2.5 rounded-xl bg-[#E7E6ED]/70 border border-[#C4C7D8] text-xs text-[#1F1952] font-medium">
            {decisionEvent.message}
          </div>
        )}

        {/* Quiet Inline Telemetry Footer */}
        <div className="px-5 py-2.5 bg-[#F2F3F7]/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>
              Scanned:{' '}
              <strong className="text-slate-800">
                {fetchedCount !== undefined ? fetchedCount : activeRun?.jobs_discovered ?? 0}
              </strong>
            </span>
            {rejectedCount !== undefined && (
              <span>
                Filtered out: <strong className="text-slate-700">{rejectedCount}</strong>
              </span>
            )}
            <span>
              Matched: <strong className="text-[#24195D]">{activeRun?.jobs_matched ?? 0}</strong>
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            {activeRun?.started_at ? new Date(activeRun.started_at).toLocaleString() : 'No runs yet'}
          </span>
        </div>
      </div>

      {/* Minimal Bottom Grid: Execution Logs + Compact Run History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#D6D5E3]/90 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Execution Log</span>
            <button
              type="button"
              onClick={() => fetchRunsAndLogs()}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {isRunning && agentLogs.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <RefreshCw className="w-5 h-5 text-[#24195D] animate-spin mx-auto" />
                <p className="text-xs text-slate-600">Connecting to live job feeds...</p>
              </div>
            ) : agentLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No logs recorded yet. Click &quot;Run Agent&quot; to begin.
              </div>
            ) : (
              agentLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-2.5 text-xs flex items-start justify-between gap-3 hover:bg-[#F2F3F7]/70"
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

          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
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
