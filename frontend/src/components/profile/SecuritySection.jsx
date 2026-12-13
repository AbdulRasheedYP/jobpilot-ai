import React, { useState } from 'react';
import { Eye, EyeOff, Lock, RefreshCw, ShieldCheck } from 'lucide-react';

export default function SecuritySection({ onChangePassword }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!onChangePassword) return;
    if (newPassword.length < 6) return;
    if (newPassword !== confirmPassword) return;

    setSaving(true);
    const ok = await onChangePassword(currentPassword, newPassword);
    setSaving(false);
    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 animate-fadeIn">
      <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-600" />
            <span>Account Security</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Update your account password securely. Your current password is verified before applying changes.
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

      <form onSubmit={handleSubmit} className="space-y-4 max-w-md text-xs">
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
          <label className="block text-slate-600 font-semibold mb-1">New Password (min 6 characters)</label>
          <input
            type={showPasswords ? 'text' : 'password'}
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
          />
        </div>

        <div>
          <label className="block text-slate-600 font-semibold mb-1">Confirm New Password</label>
          <input
            type={showPasswords ? 'text' : 'password'}
            required
            minLength={6}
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
          disabled={saving || mismatch || newPassword.length < 6 || !currentPassword}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
          <span>{saving ? 'Updating...' : 'Update Password'}</span>
        </button>
      </form>
    </div>
  );
}
