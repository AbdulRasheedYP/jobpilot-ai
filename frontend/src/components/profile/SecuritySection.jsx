import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { resendEmailOTP, sendEmailOTP, verifyEmailOTP } from '../../api/client';

export default function SecuritySection({ user, onChangePassword, onEmailVerified, showToast }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  // Email verification OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleSubmitPassword = async (e) => {
    e.preventDefault();
    if (!onChangePassword) return;
    if (newPassword !== confirmPassword) {
      if (showToast) showToast('New password and confirmation do not match.', 'error');
      return;
    }

    setSaving(true);
    const ok = await onChangePassword(currentPassword, newPassword);
    setSaving(false);
    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const handleSendVerificationOtp = async (isResend = false) => {
    if (!user?.email || sendingOtp || cooldown > 0) return;
    setSendingOtp(true);
    try {
      const data = isResend
        ? await resendEmailOTP(user.email, 'verify_email')
        : await sendEmailOTP(user.email, 'verify_email');
      setOtpSent(true);
      setCooldown(data?.cooldown_seconds || 60);
      if (showToast) showToast(data?.message || `OTP sent to ${user.email}`, 'success');
    } catch (err) {
      if (err?.data?.detail?.error?.retry_after_seconds) {
        setCooldown(err.data.detail.error.retry_after_seconds);
      }
      if (showToast) showToast(err?.message || 'Failed to send verification OTP.', 'error');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!user?.email || otpCode.length !== 6 || verifyingOtp) return;
    setVerifyingOtp(true);
    try {
      const data = await verifyEmailOTP(user.email, otpCode);
      setOtpCode('');
      setOtpSent(false);
      if (showToast) showToast(data?.message || 'Email verified successfully!', 'success');
      if (onEmailVerified) await onEmailVerified();
    } catch (err) {
      if (showToast) showToast(err?.message || 'OTP verification failed.', 'error');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const emailVerified = Boolean(user?.email_verified);
  const authProvider = user?.auth_provider || 'email';

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Email Verification Status Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-5 h-5 text-emerald-600" />
              <span>Email Verification &amp; Sign-In Method</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in via <span className="font-semibold capitalize text-slate-700">{authProvider}</span> ({user?.email || 'Not loaded'})
            </p>
          </div>

          {emailVerified ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Email Verified</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              <span>Unverified Email</span>
            </span>
          )}
        </div>

        {!emailVerified && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600">
              Verify your email address with a 6-digit OTP so password resets and critical alerts reach you securely.
            </p>

            {!otpSent ? (
              <button
                type="button"
                disabled={sendingOtp || !user?.email}
                onClick={() => handleSendVerificationOtp(false)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl inline-flex items-center gap-2 transition-all cursor-pointer"
              >
                {sendingOtp ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                <span>{sendingOtp ? 'Sending OTP...' : 'Send Verification OTP'}</span>
              </button>
            ) : (
              <form onSubmit={handleVerifyOtp} className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit OTP"
                    className="pl-8 pr-3 py-2 w-40 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifyingOtp || otpCode.length !== 6}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {verifyingOtp ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  <span>Verify Code</span>
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || sendingOtp}
                  onClick={() => handleSendVerificationOtp(true)}
                  className="px-3 py-2 text-slate-600 hover:text-slate-900 disabled:text-slate-400 font-semibold cursor-pointer disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Password Update Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-5 h-5 text-emerald-600" />
              <span>Change Password</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Update your account password securely. Backend enforces 8+ characters with uppercase, lowercase, and numbers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowPasswords(!showPasswords)}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPasswords ? 'Hide' : 'Show'}</span>
          </button>
        </div>

        <form onSubmit={handleSubmitPassword} className="space-y-4 max-w-md text-xs">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">Current Password</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              New Password (8+ chars, A-Z, a-z, 0-9)
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new strong password"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Confirm New Password</label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-900 focus:outline-none focus:ring-1 ${
                mismatch ? 'border-rose-400 focus:ring-rose-500' : 'border-slate-200 focus:ring-emerald-500'
              } focus:bg-white`}
            />
            {mismatch && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">
                Passwords do not match.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || mismatch || !newPassword || !currentPassword}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl inline-flex items-center gap-2 transition-all cursor-pointer"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>{saving ? 'Updating...' : 'Update Password'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
