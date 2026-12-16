import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, AlertCircle, Bot, CheckCircle2, Eye, EyeOff, RefreshCw } from 'lucide-react';
import AuthShowcasePanel from './AuthShowcasePanel';
import OtpBoxInput from './OtpBoxInput';
import {
  fetchAuthConfig,
  loginUser,
  registerUser,
  googleLoginUser,
  verifyEmailOTP,
  resendEmailOTP,
  forgotPasswordOTP,
  resetPasswordWithOTP,
} from '../../api/client';

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'verify_email' | 'forgot' | 'reset'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [authConfig, setAuthConfig] = useState({
    google_enabled: Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID),
    google_client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
    email_otp_enabled: false,
    otp_resend_cooldown_seconds: 60,
  });

  const googleBtnRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchAuthConfig().then((cfg) => {
      if (!active || !cfg) return;
      setAuthConfig((prev) => ({
        ...prev,
        ...cfg,
        google_client_id: cfg.google_client_id || import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
        google_enabled: Boolean(
          cfg.google_enabled && (cfg.google_client_id || import.meta.env.VITE_GOOGLE_CLIENT_ID)
        ),
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    const clientId = authConfig.google_client_id;
    if (!authConfig.google_enabled || !clientId || (mode !== 'login' && mode !== 'register')) {
      return undefined;
    }

    let cancelled = false;
    const initGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return false;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setError('');
          setLoading(true);
          try {
            await googleLoginUser(response.credential);
            onAuthSuccess();
          } catch (err) {
            setError(err?.message || 'Google sign-in failed.');
          } finally {
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      const containerWidth = googleBtnRef.current.parentElement?.clientWidth || 320;
      const btnWidth = Math.max(240, Math.min(356, containerWidth));
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: btnWidth,
        text: mode === 'register' ? 'signup_with' : 'signin_with',
        shape: 'rectangular',
      });
      return true;
    };

    if (!initGoogleButton()) {
      const interval = setInterval(() => {
        if (initGoogleButton()) clearInterval(interval);
      }, 300);
      return () => {
        cancelled = true;
        clearInterval(interval);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [authConfig.google_enabled, authConfig.google_client_id, mode, onAuthSuccess]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfoMsg('');
    setOtp('');
  };

  const handleResend = async (purpose) => {
    if (cooldown > 0 || resending) return;
    setError('');
    setInfoMsg('');
    setResending(true);
    try {
      const data = await resendEmailOTP(email, purpose);
      setCooldown(data?.cooldown_seconds || authConfig.otp_resend_cooldown_seconds || 60);
      setInfoMsg(`New code sent to ${email}.`);
    } catch (err) {
      if (err?.data?.detail?.error?.retry_after_seconds) {
        setCooldown(err.data.detail.error.retry_after_seconds);
      }
      setError(err?.message || 'Could not resend code.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);

    try {
      if (mode === 'login') {
        try {
          await loginUser(email, password);
          onAuthSuccess();
          return;
        } catch (loginErr) {
          if (loginErr?.data?.detail?.error?.code === 'EMAIL_NOT_VERIFIED') {
            setCooldown(authConfig.otp_resend_cooldown_seconds || 60);
            setInfoMsg(`Verification code sent to ${email}.`);
            setOtp('');
            setMode('verify_email');
            return;
          }
          throw loginErr;
        }
      }

      if (mode === 'register') {
        const resData = await registerUser(fullName, email, password, confirmPassword);
        if (resData?.requires_verification || !resData?.access_token) {
          setCooldown(authConfig.otp_resend_cooldown_seconds || 60);
          setInfoMsg(`Code sent to ${email.trim().toLowerCase()}.`);
          setOtp('');
          setMode('verify_email');
          return;
        }
        onAuthSuccess();
        return;
      }

      if (mode === 'verify_email') {
        if (otp.length !== 6) {
          throw new Error('Enter the 6-digit verification code.');
        }
        await verifyEmailOTP(email, otp);
        onAuthSuccess();
        return;
      }

      if (mode === 'forgot') {
        const resData = await forgotPasswordOTP(email);
        setCooldown(resData?.cooldown_seconds || authConfig.otp_resend_cooldown_seconds || 60);
        setInfoMsg('If this email is registered, a 6-digit code was sent.');
        setPassword('');
        setConfirmPassword('');
        setOtp('');
        setMode('reset');
        return;
      }

      if (mode === 'reset') {
        if (otp.length !== 6) {
          throw new Error('Enter the 6-digit reset code.');
        }
        await resetPasswordWithOTP(email, otp, password, confirmPassword);
        setMode('login');
        setOtp('');
        setPassword('');
        setConfirmPassword('');
        setInfoMsg('Password updated. Sign in below.');
      }
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const passwordValidCount = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /[0-9]/.test(password),
  ].filter(Boolean).length;

  const inputCls =
    'w-full px-3.5 py-2.5 bg-white border border-[#D6D5E3] rounded-xl text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#24195D]/20 focus:border-[#24195D] transition-all';

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[#F2F3F7] animate-fadeIn">
      <AuthShowcasePanel />

      <div className="order-1 lg:order-2 lg:col-span-7 flex flex-col items-center justify-center px-4 py-7 sm:p-10 lg:p-12 bg-[#F2F3F7]">
        {/* Compact Mobile Brand Header (visible < lg) */}
        <div className="lg:hidden flex items-center gap-2.5 mb-5">
          <div className="bg-[#24195D] text-white p-2 rounded-xl shadow-md shadow-[#24195D]/15">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight text-[#1F1952]">JobPilot AI</span>
            <p className="text-[10px] font-semibold text-[#24195D] uppercase tracking-wider">
              Verified Job Discovery
            </p>
          </div>
        </div>

        <div className="w-full max-w-[390px] bg-white/95 rounded-2xl border border-[#D6D5E3] p-5 sm:p-8 shadow-sm shadow-[#1F1952]/5 animate-slideUpFade">
          {(mode === 'login' || mode === 'register') && (
            <div className="grid grid-cols-2 bg-[#E7E6ED] p-1 rounded-xl mb-6 border border-[#D6D5E3]/80">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 text-xs rounded-lg transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#1F1952] font-semibold shadow-2xs'
                    : 'text-[#1F1952]/70 font-medium hover:text-[#1F1952]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 text-xs rounded-lg transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#1F1952] font-semibold shadow-2xs'
                    : 'text-[#1F1952]/70 font-medium hover:text-[#1F1952]'
                }`}
              >
                Create account
              </button>
            </div>
          )}

          {(mode === 'forgot' || mode === 'reset' || mode === 'verify_email') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}

          <div className="mb-6">
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">
              {mode === 'login' && 'Sign in'}
              {mode === 'register' && 'Create your account'}
              {mode === 'verify_email' && 'Check your email'}
              {mode === 'forgot' && 'Forgot password'}
              {mode === 'reset' && 'Reset password'}
            </h3>
            <p className="text-[13px] text-slate-500 mt-1">
              {mode === 'login' && 'Welcome back. Enter your details.'}
              {mode === 'register' && 'Enter your details to get started.'}
              {mode === 'verify_email' && `Enter the 6-digit code sent to ${email}.`}
              {mode === 'forgot' && "We'll email you a 6-digit code."}
              {mode === 'reset' && `Code sent to ${email}.`}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs flex items-start gap-2 animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3 rounded-xl bg-[#E7E6ED] border border-[#C4C7D8] text-[#1F1952] text-xs flex items-start gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#24195D]" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Full name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Arjun Nair"
                  className={inputCls}
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={inputCls}
                />
              </div>
            )}

            {(mode === 'verify_email' || mode === 'reset') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">6-digit code</label>
                  <button
                    type="button"
                    disabled={cooldown > 0 || resending}
                    onClick={() => handleResend(mode === 'verify_email' ? 'verify_email' : 'password_reset')}
                    className="text-xs font-medium text-[#24195D] hover:text-[#1F1952] disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {resending ? 'Sending...' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend'}
                  </button>
                </div>
                <OtpBoxInput value={otp} onChange={setOtp} disabled={loading} autoFocus />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    {mode === 'reset' ? 'New password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer transition-colors"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`${inputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {(mode === 'register' || mode === 'reset') && password.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1 rounded-full transition-colors ${
                            passwordValidCount >= bar
                              ? passwordValidCount === 4
                                ? 'bg-[#24195D]'
                                : 'bg-amber-400'
                              : 'bg-[#D6D5E3]'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      8+ characters with uppercase, lowercase &amp; number
                    </p>
                  </div>
                )}
              </div>
            )}

            {(mode === 'register' || mode === 'reset') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Confirm password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputCls} ${
                    confirmPassword && password !== confirmPassword
                      ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                      : ''
                  }`}
                />
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-[11px] text-rose-600 mt-1">Passwords do not match</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-[#24195D] hover:bg-[#1F1952] active:scale-[0.99] disabled:opacity-60 text-white text-[13px] font-semibold rounded-xl shadow-xs shadow-[#24195D]/15 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign in'
                  : mode === 'register'
                  ? 'Continue'
                  : mode === 'verify_email'
                  ? 'Verify email'
                  : mode === 'forgot'
                  ? 'Send code'
                  : 'Update password'}
              </span>
            </button>
          </form>

          {(mode === 'login' || mode === 'register') && authConfig.google_enabled && (
            <div className="mt-5">
              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] text-slate-400">or</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>
              <div className="mt-2 flex justify-center">
                <div ref={googleBtnRef} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
