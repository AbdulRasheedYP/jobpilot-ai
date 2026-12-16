import React, { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import SecuritySection from '../profile/SecuritySection';

export default function AccountSecurityModal({
  isOpen,
  onClose,
  user,
  handleChangePassword,
  onEmailVerified,
  showToast,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-security-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-[#F3F9F8] rounded-2xl border border-[#D5E9E6] w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl animate-slideUpFade">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-5 py-4 border-b border-[#D5E9E6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#E8F5F3] text-[#0F766E] border border-[#B7DCD6] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="account-security-modal-title"
                className="text-sm sm:text-base font-bold text-[#134E4A] truncate"
              >
                Account &amp; Security
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Manage email verification and password settings for {user?.email || 'your account'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-[#E8F5F3] hover:text-[#134E4A] cursor-pointer transition-colors"
            aria-label="Close Account & Security"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5">
          <SecuritySection
            user={user}
            onChangePassword={handleChangePassword}
            onEmailVerified={onEmailVerified}
            showToast={showToast}
          />
        </div>
      </div>
    </div>
  );
}
