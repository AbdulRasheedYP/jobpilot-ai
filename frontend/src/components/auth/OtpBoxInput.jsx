import React, { useRef, useEffect } from 'react';

export default function OtpBoxInput({ value = '', onChange, disabled = false, autoFocus = true }) {
  const inputsRef = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  useEffect(() => {
    if (autoFocus && !value && inputsRef.current[0]) {
      inputsRef.current[0].focus();
    }
  }, [autoFocus, value]);

  const updateAt = (index, char) => {
    const next = [...digits];
    next[index] = char;
    onChange(next.join(''));
  };

  const handleChange = (index, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) {
      updateAt(index, '');
      return;
    }

    // Handle multi-character paste or autofill inside a single input
    if (raw.length > 1) {
      const merged = raw.slice(0, 6);
      onChange(merged);
      const targetIdx = Math.min(merged.length, 5);
      inputsRef.current[targetIdx]?.focus();
      return;
    }

    updateAt(index, raw);
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault();
        updateAt(index, '');
      } else if (index > 0) {
        e.preventDefault();
        updateAt(index - 1, '');
        inputsRef.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, 5);
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5" onPaste={handlePaste}>
      {digits.map((digit, idx) => {
        const filled = Boolean(digit);
        return (
          <input
            key={idx}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            disabled={disabled}
            aria-label={`OTP digit ${idx + 1}`}
            value={digit}
            onChange={(e) => handleChange(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onFocus={(e) => e.target.select()}
            className={`h-10 sm:h-12 w-full rounded-xl border text-center font-mono text-base sm:text-lg font-bold transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
              filled
                ? 'border-emerald-500 bg-emerald-50/40 text-emerald-950 shadow-2xs'
                : 'border-slate-200 bg-slate-50/80 text-slate-900 hover:border-slate-300 focus:border-emerald-500 focus:bg-white'
            } disabled:opacity-50`}
          />
        );
      })}
    </div>
  );
}
