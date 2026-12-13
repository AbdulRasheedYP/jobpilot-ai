import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export default function Toast({ toast }) {
  if (!toast?.message) return null;

  const renderMessage = () => {
    const msg = toast.message;
    if (typeof msg === 'string') return msg;
    if (typeof msg === 'object' && msg !== null) {
      if (typeof msg.message === 'string') return msg.message;
      if (msg.error && typeof msg.error.message === 'string') return msg.error.message;
      if (typeof msg.detail === 'string') return msg.detail;
      return JSON.stringify(msg);
    }
    return String(msg);
  };

  const variants = {
    success: {
      container: 'bg-emerald-950 text-white border-emerald-700',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
    error: {
      container: 'bg-rose-950 text-white border-rose-700',
      icon: <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />,
    },
    warning: {
      container: 'bg-amber-950 text-white border-amber-700',
      icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
    },
    info: {
      container: 'bg-slate-900 text-white border-slate-700',
      icon: <Info className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
  };

  const active = variants[toast.type] || variants.info;

  return (
    <div
      className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl shadow-2xl flex items-start gap-2.5 border animate-fadeIn ${active.container}`}
    >
      <div className="mt-0.5">{active.icon}</div>
      <span className="text-xs sm:text-sm font-medium leading-snug">{renderMessage()}</span>
    </div>
  );
}
