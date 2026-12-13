import React from 'react';
import { CheckCircle2, ChevronRight, RefreshCw } from 'lucide-react';

export default function AgentAuditLog({ isRunning, activeRun, agentLogs, fetchRunsAndLogs, setActiveTab }) {
  return (
    <>
      {!isRunning && activeRun?.status === 'COMPLETED' && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="text-xs text-emerald-900">
              <strong className="block text-slate-900">Validation Cycle Finished Successfully!</strong>
              <span>Live jobs were scanned and filtered step-by-step against your CV, Profile, and Search Criteria.</span>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('jobs')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all cursor-pointer shrink-0"
          >
            <span>Open Step 3: Validated Jobs</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Live Execution Audit Stream</span>
            {isRunning && (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                Active Run In-Progress
              </span>
            )}
          </div>
          <button
            onClick={() => fetchRunsAndLogs()}
            className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh Logs</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {agentLogs.length > 0 ? (
            agentLogs.map((log) => (
              <div key={log.id} className="p-3 text-xs flex items-center justify-between font-mono hover:bg-slate-50">
                <div className="flex items-center space-x-3">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold uppercase text-[10px]">
                    {log.stage}
                  </span>
                  <span className="text-slate-700">{log.message}</span>
                </div>
                <span className="text-slate-400 text-[11px] ml-4 whitespace-nowrap">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))
          ) : (
            <div className="text-center py-10 text-slate-400 text-xs font-mono">
              No audit events yet. Click &quot;Find &amp; Validate Real Jobs&quot; above to scan live feeds.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
