import React, { useState, useEffect } from 'react';
import { Check, Crown, RefreshCw, Sparkles, X, Zap } from 'lucide-react';
import { authFetch, extractErrorMessage } from '../../api/client';

export default function UpgradeModal({
  isOpen,
  onClose,
  planStatus,
  reason,
  onUpgradeSuccess,
  showToast,
}) {
  const [busyPlanId, setBusyPlanId] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const plans = planStatus?.plans || [];
  const currentTier = planStatus?.plan_tier || 'free';

  const handleSelectPlan = async (plan) => {
    if (plan.id === 'free' || busyPlanId) return;

    if (!planStatus?.razorpay_enabled) {
      showToast?.(
        'Payment checkout will go live once Razorpay API keys are connected on the backend.',
        'info'
      );
      return;
    }

    setBusyPlanId(plan.id);
    try {
      const orderRes = await authFetch('/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ plan_id: plan.id }),
      });
      const orderData = await orderRes?.json().catch(() => ({}));
      if (!orderRes || !orderRes.ok) {
        showToast?.(extractErrorMessage(orderData, 'Could not start checkout.'), 'error');
        setBusyPlanId(null);
        return;
      }

      if (!window.Razorpay) {
        showToast?.('Razorpay script is still loading. Please try again in a moment.', 'warning');
        setBusyPlanId(null);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.key_id,
        amount: orderData.amount_paise,
        currency: orderData.currency || 'INR',
        name: 'JobPilot AI',
        description: orderData.plan_name,
        order_id: orderData.order_id,
        prefill: {
          name: orderData.user_name || '',
          email: orderData.user_email || '',
        },
        theme: { color: '#24195D' },
        modal: {
          ondismiss: () => setBusyPlanId(null),
        },
        handler: async (paymentResp) => {
          try {
            const verifyRes = await authFetch('/billing/verify', {
              method: 'POST',
              body: JSON.stringify({
                plan_id: plan.id,
                razorpay_order_id: paymentResp.razorpay_order_id,
                razorpay_payment_id: paymentResp.razorpay_payment_id,
                razorpay_signature: paymentResp.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes?.json().catch(() => ({}));
            if (verifyRes && verifyRes.ok) {
              showToast?.(`${plan.name} activated! All unlocked features are ready.`, 'success');
              await onUpgradeSuccess?.(verifyData);
              onClose();
            } else {
              showToast?.(extractErrorMessage(verifyData, 'Payment verification failed.'), 'error');
            }
          } finally {
            setBusyPlanId(null);
          }
        },
      });
      rzp.open();
    } catch (err) {
      showToast?.(err?.message || 'Checkout failed.', 'error');
      setBusyPlanId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#F2F3F7] rounded-t-2xl sm:rounded-2xl border border-[#D6D5E3] shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="p-4 sm:p-6 bg-white border-b border-[#D6D5E3] flex items-start justify-between gap-3 sticky top-0 z-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E7E6ED] text-[#24195D] border border-[#C4C7D8] mb-1.5">
              <Sparkles className="w-3 h-3" />
              <span>Fair &amp; Simple Plans</span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#1F1952] tracking-tight">
              Unlock more daily runs &amp; full matches
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Your Free plan already includes 2 CVs and 1 daily run (Top 10 matches). Upgrade only when you need more speed.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-[#E7E6ED] cursor-pointer"
            aria-label="Close plans"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {reason && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
              {reason}
            </div>
          )}

          {/* Current Usage Summary Strip */}
          {planStatus && (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 text-xs">
              <div className="bg-white rounded-xl border border-[#D6D5E3] p-3">
                <span className="text-[11px] text-slate-500 block">Daily Runs Used</span>
                <span className="text-sm sm:text-base font-bold text-[#1F1952]">
                  {planStatus.daily_runs_used} / {planStatus.daily_runs_limit}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-[#D6D5E3] p-3">
                <span className="text-[11px] text-slate-500 block">Extra Credits</span>
                <span className="text-sm sm:text-base font-bold text-[#24195D]">
                  {planStatus.extra_run_credits} runs
                </span>
              </div>
              <div className="bg-white rounded-xl border border-[#D6D5E3] p-3">
                <span className="text-[11px] text-slate-500 block">CV Slots Used</span>
                <span className="text-sm sm:text-base font-bold text-[#1F1952]">
                  {planStatus.cv_used} / {planStatus.cv_limit}
                </span>
              </div>
            </div>
          )}

          {/* 3-Plan Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const isCurrent = currentTier === plan.id;
              const isHighlighted = plan.highlighted;
              const isBusy = busyPlanId === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-5 flex flex-col justify-between transition-all border ${
                    isHighlighted
                      ? 'bg-white border-[#24195D] ring-2 ring-[#24195D]/15 shadow-md'
                      : 'bg-white border-[#D6D5E3] shadow-2xs'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1F1952] flex items-center gap-1.5">
                        {plan.id === 'pro' ? (
                          <Crown className="w-4 h-4 text-[#24195D]" />
                        ) : plan.id === 'sprint' ? (
                          <Zap className="w-4 h-4 text-[#24195D]" />
                        ) : null}
                        <span>{plan.name}</span>
                      </span>
                      {isHighlighted && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E7E6ED] text-[#24195D] border border-[#C4C7D8]">
                          Popular · UPI
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-extrabold text-slate-900">
                          {plan.price_inr === 0 ? '₹0' : `₹${plan.price_inr}`}
                        </span>
                        <span className="text-xs text-slate-500">
                          {plan.billing_type === 'one_time'
                            ? 'one-time pack'
                            : plan.billing_type === 'monthly'
                            ? '/ month'
                            : 'forever'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{plan.tagline}</p>
                    </div>

                    <ul className="space-y-2 text-xs text-slate-700 pt-2 border-t border-slate-100">
                      {(plan.features || []).map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#24195D] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 pt-3">
                    {plan.id === 'free' ? (
                      <div className="w-full py-2.5 text-center text-xs font-semibold rounded-xl bg-[#F2F3F7] text-[#1F1952]/70 border border-[#D6D5E3]">
                        {isCurrent ? 'Current Plan' : 'Included Free'}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(busyPlanId) || (plan.id === 'pro' && isCurrent)}
                        onClick={() => handleSelectPlan(plan)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                          isHighlighted
                            ? 'bg-[#24195D] hover:bg-[#1F1952] text-white shadow-sm'
                            : 'bg-[#1F1952] hover:bg-[#181344] text-white'
                        }`}
                      >
                        {isBusy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {isBusy
                            ? 'Opening Checkout...'
                            : plan.id === 'pro' && isCurrent
                            ? 'Active Pro Plan'
                            : plan.id === 'sprint'
                            ? 'Buy 10 Extra Runs (₹149)'
                            : 'Upgrade to Pro (₹299/mo)'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
