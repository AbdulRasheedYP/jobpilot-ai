import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OtpBoxInput from '../components/auth/OtpBoxInput';
import AuthPage from '../components/auth/AuthPage';
import { extractErrorMessage, extractFieldErrors } from '../api/client';
import * as apiClient from '../api/client';

describe('API Error Extractors', () => {
  it('extracts clean message from Pydantic 422 arrays and structured errors', () => {
    expect(
      extractErrorMessage({
        detail: [{ msg: 'Value error, Passwords do not match.' }],
      })
    ).toBe('Passwords do not match.');

    expect(
      extractErrorMessage({
        detail: { error: { code: 'UNAUTHORIZED', message: 'Incorrect email or password' } },
      })
    ).toBe('Incorrect email or password');

    expect(
      extractFieldErrors({
        detail: { message: 'Missing roles', fields: { target_roles: 'Add a role' } },
      })
    ).toEqual({ target_roles: 'Add a role' });
  });
});

describe('OtpBoxInput', () => {
  it('renders 6 digit boxes and fills all boxes on 6-digit paste', () => {
    function Wrapper() {
      const [code, setCode] = useState('');
      return <OtpBoxInput value={code} onChange={setCode} />;
    }

    render(<Wrapper />);
    const boxes = screen.getAllByRole('textbox');
    expect(boxes).toHaveLength(6);

    fireEvent.paste(boxes[0], {
      clipboardData: {
        getData: () => '482915',
      },
    });

    expect(boxes.map((b) => b.value).join('')).toBe('482915');
  });
});

describe('AuthPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, 'fetchAuthConfig').mockResolvedValue({
      google_enabled: false,
      google_client_id: null,
      email_otp_enabled: true,
      otp_resend_cooldown_seconds: 60,
    });
  });

  it('toggles Create Account, displays Confirm Password mismatch hint, and transitions to OTP screen', async () => {
    const registerSpy = vi.spyOn(apiClient, 'registerUser').mockResolvedValue({
      requires_verification: true,
      access_token: null,
      message: 'Code sent.',
    });

    render(<AuthPage onAuthSuccess={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    const nameInput = screen.getByPlaceholderText('Arjun Nair');
    const emailInput = screen.getByPlaceholderText('name@example.com');
    const pwInputs = screen.getAllByPlaceholderText('••••••••');

    expect(pwInputs).toHaveLength(2);

    fireEvent.change(nameInput, { target: { value: 'Arjun Nair' } });
    fireEvent.change(emailInput, { target: { value: 'arjun@gmail.com' } });
    fireEvent.change(pwInputs[0], { target: { value: 'StrongPass123!' } });
    fireEvent.change(pwInputs[1], { target: { value: 'WrongPass123!' } });

    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();

    fireEvent.change(pwInputs[1], { target: { value: 'StrongPass123!' } });
    expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith(
        'Arjun Nair',
        'arjun@gmail.com',
        'StrongPass123!',
        'StrongPass123!'
      );
      expect(screen.getByText('Check your email')).toBeInTheDocument();
      expect(screen.getAllByRole('textbox')).toHaveLength(6);
    });
  });
});
