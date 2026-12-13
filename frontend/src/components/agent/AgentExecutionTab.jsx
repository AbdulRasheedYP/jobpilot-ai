import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  Filter,
  History,
  Play,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
} from 'lucide-react';

const PIPELINE_STAGES = [
  {
    id: 'PLANNING',
    label: 'Query Planning',
    desc: 'Combines verified CV skills & rules',
    icon: Sparkles,
  },
  {
    id: 'DISCOVERY',
    label: 'Live Feed Fetch',
    desc: 'Queries real job portals in waves',
    icon: Search,
  },
  {
    id: 'VALIDATION',
    label: 'In-Memory Gate',
    desc: 'Drops wrong city, mode & level fits',
    icon: Filter,
  },
  {
    id: 'MATCHING',
    label: '3-Layer Scoring',
    desc: 'Ranks verified jobs against your CV',
    icon: Activity,
  },
  {
    id: 'COMPLETED',
    label: 'Ready for Review',
    desc: 'Publishes verified job links',
    icon: CheckCircle2,
  },
];

function formatDuration(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getStageBadgeClass(stage) {
  const key = String(stage || '').toUpperCase();
  if (key === 'COMPLETED') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (key === 'ERROR' || key === 'FAILED') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (key === 'VALIDATION' || key === 'MATCHING') return 'bg-blue-100 text-blue-800 border-blue-200';
  if (key === 'DISCOVERY') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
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
    if (seenStages.has('MATCHING')) failedAt = 3;
    else if (seenStages.has('VALIDATION')) failedAt = 2;
    else if (seenStages.has('DISCOVERY')) failedAt = 1;
    return { activeIndex: failedAt, progressPct: 100, failedIndex: failedAt };
  }

  if (isRunning) {
    if (
      seenEvents.has('MATCHING_COMPLETED') ||
      seenStages.has('PREPARATION') ||
      seenStages.has('AUTO_APPLY') ||
      seenStages.has('COMPLETED')
    ) {
      return { activeIndex: 4, progressPct: 92, failedIndex: -1 };
    }
    if (seenStages.has('MATCHING') || seenEvents.has('PRE_DB_VALIDATION_COMPLETED')) {
      return { activeIndex: 3, progressPct: 76, failedIndex: -1 };
    }
    if (seenStages.has('VALIDATION')) {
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
  activeRun,
  runHistory = [],
  agentLogs = [],
  jobsCount = 0,
  hasEverRun,
  handleTriggerAgent,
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

  const validationEvent = (agentLogs || []).find(
    (ev) => String(ev.stage || '').toUpperCase() === 'VALIDATION' && ev.payload
  );
  const fetchedCount = validationEvent?.payload?.total_fetched;
  const rejectedCount = validationEvent?.payload?.rejected_in_memory;
  const latestLog = agentLogs.length > 0 ? agentLogs[agentLogs.length - 1] : null;
  const runStatus = isRunning ? 'RUNNING' : String(activeRun?.status || 'IDLE').toUpperCase();

  return (
    <div className="space-y-6">
      {/* Header & Quick Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600" />
            <span>Step 3: Agent Execution &amp; Live Validation</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Monitor live query planning, wave-budgeted API discovery, 3-layer filtering, and run history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('agent')}
            disabled={isRunning}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Edit Search Rules</span>
          </button>

          <button
            type="button"
            onClick={handleTriggerAgent}
            disabled={isRunning}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
          >
            {isRunning ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Executing Pipeline ({formatDuration(durationSeconds)})</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>{hasEverRun ? 'Re-Run Agent Cycle' : 'Launch Agent Cycle'}</span>
              </>
            )}
          </button>

          {!isRunning && (hasEverRun || jobsCount > 0) && (
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>View Validated Jobs ({jobsCount})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Pipeline Stepper & Loading Progress Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {isRunning ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <RefreshCw className="w-3 h-3 animate-spin" />
                Live Cycle Running
              </span>
            ) : runStatus === 'COMPLETED' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Cycle Completed
              </span>
            ) : runStatus === 'FAILED' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-bold">
                <AlertCircle className="w-3.5 h-3.5" />
                Cycle Failed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                <Clock className="w-3.5 h-3.5" />
                Ready to Launch
              </span>
            )}
            <span className="text-xs font-medium text-slate-600 truncate">
              {isRunning
                ? latestLog?.message || 'Initializing agent worker and connecting to live job APIs...'
                : runStatus === 'FAILED'
                ? activeRun?.error_summary || 'Execution stopped with an error.'
                : runStatus === 'COMPLETED'
                ? `${activeRun?.jobs_matched ?? jobsCount} qualified real jobs validated and ready.`
                : 'Click "Launch Agent Cycle" or start from Step 2 to scan real job portals.'}
            </span>
          </div>

          <span className="text-xs font-bold text-slate-700 shrink-0">
            {progressPct}%
          </span>
        </div>

        {/* Animated Progress Bar */}
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              runStatus === 'FAILED'
                ? 'bg-rose-500'
                : isRunning
                ? 'bg-emerald-500 animate-pulse'
                : 'bg-emerald-600'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 5-Stage Pipeline Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PIPELINE_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isFailed = failedIndex === idx;
            const isDone =
              runStatus === 'COMPLETED' ||
              (!isFailed && activeIndex > idx) ||
              (runStatus === 'FAILED' && failedIndex > idx);
            const isActive = isRunning && activeIndex === idx;

            return (
              <div
                key={stage.id}
                className={`p-3.5 rounded-xl border transition-all ${
                  isFailed
                    ? 'bg-rose-50/70 border-rose-300'
                    : isActive
                    ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/15 shadow-xs'
                    : isDone
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      isFailed
                        ? 'bg-rose-600 text-white'
                        : isActive
                        ? 'bg-emerald-600 text-white'
                        : isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-400'
                    }`}
                  >
                    {isActive ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : isFailed ? (
                      <AlertCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Icon className="w-3.5 h-3.5" />
                    )}
                  </span>

                  <span
                    className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      isFailed
                        ? 'bg-rose-100 text-rose-700'
                        : isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : isDone
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200/70 text-slate-500'
                    }`}
                  >
                    {isFailed ? 'Failed' : isActive ? 'Running' : isDone ? 'Done' : `Step ${idx + 1}`}
                  </span>
                </div>

                <p className="text-xs font-bold text-slate-900">{stage.label}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{stage.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Completion Action Banner */}
        {!isRunning && runStatus === 'COMPLETED' && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="text-xs text-emerald-950">
                <strong className="block">Validation Cycle Finished</strong>
                <span className="text-emerald-800">
                  Live APIs were queried with your CV skills &amp; filters and verified through all 3 gates.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <span>Go to Validated Jobs ({jobsCount})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Run Telemetry Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Run Status</span>
          <div className="text-xl font-bold text-slate-900 mt-1">{runStatus}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {activeRun?.started_at ? new Date(activeRun.started_at).toLocaleString() : 'No cycle started'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Fetched / Filtered</span>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {fetchedCount !== undefined ? fetchedCount : activeRun?.jobs_discovered ?? 0}
            {rejectedCount !== undefined && (
              <span className="text-xs font-semibold text-rose-600 ml-2">(-{rejectedCount} dropped)</span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">In-memory pre-DB validator</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Validated Matches</span>
          <div className="text-xl font-bold text-emerald-700 mt-1">
            {activeRun?.jobs_matched ?? 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">Passed all 3 eligibility gates</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {isRunning ? 'Elapsed Time' : 'Cycle Duration'}
          </span>
          <div className="text-xl font-bold text-slate-900 font-mono mt-1">
            {formatDuration(durationSeconds)}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">Live pipeline execution time</p>
        </div>
      </div>

      {/* Bottom Split: Live Audit Stream + Recent Runs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Execution Event Stream */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Live Execution Log
              </span>
              {isRunning && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  Polling
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => fetchRunsAndLogs()}
              className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {isRunning && agentLogs.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  Planning targeted queries &amp; fetching live job feeds...
                </p>
                <p className="text-[11px] text-slate-400">
                  Stage logs appear automatically as each step completes.
                </p>
              </div>
            ) : agentLogs.length === 0 ? (
              <div className="p-8 text-center space-y-2 text-slate-500">
                <Activity className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-xs font-medium">
                  No execution logs yet. Start an agent cycle to watch real-time validation events.
                </p>
              </div>
            ) : (
              agentLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 text-xs flex items-start justify-between gap-3 font-mono hover:bg-slate-50"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded border font-bold uppercase text-[10px] shrink-0 ${getStageBadgeClass(
                        log.stage
                      )}`}
                    >
                      {log.stage}
                    </span>
                    <span className="text-slate-700 leading-relaxed break-words">{log.message}</span>
                  </div>
                  <span className="text-slate-400 text-[11px] whitespace-nowrap shrink-0">
                    {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Run History */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Recent Runs ({runHistory.length})
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {runHistory.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No past runs recorded yet.
              </div>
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
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          statusUpper === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : statusUpper === 'FAILED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {statusUpper}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {run.started_at ? new Date(run.started_at).toLocaleTimeString() : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-700 font-medium">
                      <span>{run.jobs_matched ?? 0} matched</span>
                      <span className="text-[11px] text-slate-500">+{run.jobs_discovered ?? 0} new</span>
                    </div>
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
