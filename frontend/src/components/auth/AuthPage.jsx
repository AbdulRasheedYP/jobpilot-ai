import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Lock,
  Mail,
  User,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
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
        google_enabled: Boolean(cfg.google_enabled && (cfg.google_client_id || import.meta.env.VITE_GOOGLE_CLIENT_ID)),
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
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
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
      setInfoMsg(data?.message || `A fresh 6-digit OTP was sent to ${email}.`);
    } catch (err) {
      if (err?.data?.detail?.error?.retry_after_seconds) {
        setCooldown(err.data.detail.error.retry_after_seconds);
      }
      setError(err?.message || 'Could not resend OTP.');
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
            setInfoMsg(loginErr?.message || `Please verify your email (${email}) using the 6-digit OTP.`);
            setOtp('');
            setMode('verify_email');
            return;
          }
          throw loginErr;
        }
      }

      if (mode === 'register') {
        const resData = await registerUser(fullName, email, password);
        if (resData?.requires_verification || !resData?.access_token) {
          setCooldown(authConfig.otp_resend_cooldown_seconds || 60);
          setInfoMsg(resData?.message || `Verification code sent to ${email.trim().toLowerCase()}.`);
          setOtp('');
          setMode('verify_email');
          return;
        }
        onAuthSuccess();
        return;
      }

      if (mode === 'verify_email') {
        await verifyEmailOTP(email, otp);
        onAuthSuccess();
        return;
      }

      if (mode === 'forgot') {
        const resData = await forgotPasswordOTP(email);
        setCooldown(resData?.cooldown_seconds || authConfig.otp_resend_cooldown_seconds || 60);
        setInfoMsg(resData?.message || 'If an account exists, a 6-digit OTP has been sent.');
        setPassword('');
        setConfirmPassword('');
        setOtp('');
        setMode('reset');
        return;
      }

      if (mode === 'reset') {
        if (password !== confirmPassword) {
          throw new Error('New password and confirmation do not match.');
        }
        const resData = await resetPasswordWithOTP(email, otp, password);
        setMode('login');
        setOtp('');
        setPassword('');
        setConfirmPassword('');
        setInfoMsg(resData?.message || 'Password reset successfully. Sign in with your new password.');
      }
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const pwChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /[0-9]/.test(password),
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white animate-fadeIn">
      {/* Left Full-Height Feature Panel */}
      <div className="lg:col-span-5 bg-slate-900 text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-80 h-80 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-24 w-72 h-72 rounded-full bg-emerald-600/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-md">
          <div className="flex items-center space-x-3.5 mb-10">
            <div className="bg-emerald-500 text-white p-3 rounded-2xl shadow-lg shadow-emerald-500/30">
              <Bot className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">JobPilot AI</h1>
              <p className="text-xs text-emerald-400 font-semibold">SaaS Job Validation Platform</p>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight mb-4">
            Verified Real Jobs. Zero Fake Listings.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed mb-8">
            Upload your CV, confirm extracted skills, configure your target rules, and get only real openings validated step-by-step with direct employer apply links.
          </p>

          <div className="space-y-4 text-sm">
            {[
              '1. Zero-Hallucination CV Fact Extraction',
              '2. Budgeted Wave Queries & Search Rules',
              '3. Live Agent Execution & In-Memory Gate',
              '4. 3-Layer Scoring & Application Tracker',
            ].map((item) => (
              <div key={item} className="flex items-start gap-3 text-slate-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 mt-12 pt-6 border-t border-slate-800 flex items-center gap-2.5 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Isolated per-user workspace, OTP verification &amp; encrypted JWT auth</span>
        </div>
      </div>

      {/* Right Full-Height Auth Form Area */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-slate-50/40">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-7 sm:p-9 shadow-sm">
          {(mode === 'login' || mode === 'register') && (
            <div className="flex bg-slate-100 p-1 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {(mode === 'forgot' || mode === 'reset' || mode === 'verify_email') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          )}

          <div className="mb-6">
            <h3 className="text-xl font-bold text-slate-900">
              {mode === 'login' && 'Welcome back'}
              {mode === 'register' && 'Create your candidate account'}
              {mode === 'verify_email' && 'Verify your email'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Enter OTP & new password'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {mode === 'login' && 'Enter your credentials to access your saved CV and job pipeline.'}
              {mode === 'register' && 'Start matching your CV against real live openings with strong account security.'}
              {mode === 'verify_email' && `Enter the 6-digit code sent to ${email || 'your email address'}.`}
              {mode === 'forgot' && 'Enter your registered email and we will send a 6-digit password reset OTP.'}
              {mode === 'reset' && `Enter the 6-digit OTP sent to ${email} and choose a strong new password.`}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Arjun Nair"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:bg-white transition-all"
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:bg-white transition-all"
                  />
                </div>
              </div>
            )}

            {(mode === 'verify_email' || mode === 'reset') && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">6-Digit Email OTP</label>
                  <button
                    type="button"
                    disabled={cooldown > 0 || resending}
                    onClick={() => handleResend(mode === 'verify_email' ? 'verify_email' : 'password_reset')}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {resending
                      ? 'Sending...'
                      : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : 'Resend OTP'}
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm tracking-[0.35em] font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:bg-white transition-all"
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {mode === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'login'
                        ? 'Enter your password'
                        : 'Min 8 chars (A-Z, a-z, 0-9)'
                    }
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:bg-white transition-all"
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

                {(mode === 'register' || mode === 'reset') && (
                  <div className="mt-2 grid grid-cols-2 gap-1 text-[10px]">
                    {[
                      { ok: pwChecks.length, label: '8+ characters' },
                      { ok: pwChecks.upper, label: '1 uppercase (A-Z)' },
                      { ok: pwChecks.lower, label: '1 lowercase (a-z)' },
                      { ok: pwChecks.digit, label: '1 number (0-9)' },
                    ].map((req) => (
                      <div
                        key={req.label}
                        className={`flex items-center gap-1 font-medium ${
                          req.ok ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>{req.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:bg-white transition-all"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Please wait...</span>
                </>
              ) : (
                <>
                  <span>
                    {mode === 'login' && 'Sign In to Workspace'}
                    {mode === 'register' && 'Create Free Account'}
                    {mode === 'verify_email' && 'Verify Email & Continue'}
                    {mode === 'forgot' && 'Send 6-Digit Reset OTP'}
                    {mode === 'reset' && 'Reset Password'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {(mode === 'login' || mode === 'register') && authConfig.google_enabled && (
            <div className="mt-5">
              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or continue with
                </span>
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
