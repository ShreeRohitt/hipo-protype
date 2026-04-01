import React, { useRef, useState } from 'react';
import { useStore } from '../store';
import { api } from '../api';

export default function Login() {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [emailMsg, setEmailMsg] = useState('');
  const [otpMsg, setOtpMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendDisabled, setResendDisabled] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { login } = useStore();

  const startResendTimer = () => {
    setResendDisabled(true);
    let secs = 30;
    setResendTimer(secs);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      secs -= 1;
      setResendTimer(secs);
      if (secs <= 0) {
        clearInterval(timerRef.current!);
        setResendDisabled(false);
      }
    }, 1000);
  };

  const sendOtp = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setEmailMsg('Enter a valid email address.');
      return;
    }

    setLoading(true);
    setEmailMsg('');
    try {
      await api.sendOtp(normalizedEmail);
      setOtpInput('');
      setOtpMsg('');
      setStep('otp');
      startResendTimer();
    } catch (err: any) {
      setEmailMsg(err.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (otpInput.trim().length < 6) {
      setOtpMsg('Enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    setOtpMsg('');
    try {
      const res = await api.verifyOtp(email.trim().toLowerCase(), otpInput.trim());
      localStorage.setItem('hipo_token', res.token);
      login(res.user);
    } catch (err: any) {
      setOtpMsg(err.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#EEF2F8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 20,
          border: '0.5px solid rgba(0,0,0,0.07)',
          padding: '40px 32px 32px',
          width: '100%',
          maxWidth: 380,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 11,
              background: '#EEEDFE',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#534AB7"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
              <polyline points="16 7 22 7 22 13" />
            </svg>
          </div>

          <div style={{ fontSize: 19, fontWeight: 600, color: '#111' }}>
            Top Potential Identification
          </div>
        </div>
        <div style={{ paddingLeft: 44 }}>
          <div style={{ fontSize: 13, color: '#999', lineHeight: 1.55 }}>
            A structured talent review platform for identifying and calibrating
            high-potential employees across your organisation.
          </div>
        </div>

        <div style={{ height: '0.5px', background: '#f0ede8', margin: '20px 0' }} />

        {step === 'email' ? (
          <>
            <label style={{ fontSize: 12, fontWeight: 500, color: '#555', display: 'block', marginBottom: 7 }}>
              Work email address
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendOtp()}
              placeholder="you@company.com"
              style={{
                width: '100%',
                height: 43,
                border: '0.5px solid #ddd',
                borderRadius: 10,
                padding: '0 14px',
                fontSize: 14,
                color: '#111',
                background: '#fafaf8',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ fontSize: 12, color: '#bbb', marginTop: 6 }}>
              Please enter your company provided email address.
            </div>

            {emailMsg && (
              <div style={{ fontSize: 12, color: '#c0392b', marginTop: 8 }}>{emailMsg}</div>
            )}

            <button
              onClick={sendOtp}
              disabled={loading || !email.trim()}
              style={{
                width: '100%',
                height: 43,
                borderRadius: 10,
                background: loading || !email.trim() ? '#c5c2e0' : '#534AB7',
                color: '#fff',
                border: 'none',
                fontSize: 14,
                fontWeight: 500,
                cursor: loading || !email.trim() ? 'not-allowed' : 'pointer',
                marginTop: 14,
                transition: 'background 0.15s',
              }}
            >
              {loading ? 'Sending...' : 'Send OTP'}
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: 13, color: '#777', marginBottom: 14 }}>
              A 6-digit code was sent to <strong style={{ color: '#111' }}>{email}</strong>
            </div>

            <label style={{ fontSize: 12, fontWeight: 500, color: '#555', display: 'block', marginBottom: 7 }}>
              One-time password
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
              onKeyDown={e => e.key === 'Enter' && verifyOtp()}
              placeholder="000000"
              style={{
                width: '100%',
                height: 43,
                border: '0.5px solid #ddd',
                borderRadius: 10,
                padding: '0 14px',
                fontSize: 20,
                letterSpacing: '0.3em',
                color: '#111',
                background: '#fafaf8',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />

            {otpMsg && (
              <div style={{ fontSize: 12, color: '#c0392b', marginTop: 8 }}>{otpMsg}</div>
            )}

            <button
              onClick={verifyOtp}
              disabled={loading || otpInput.length < 6}
              style={{
                width: '100%',
                height: 43,
                borderRadius: 10,
                background: loading || otpInput.length < 6 ? '#c5c2e0' : '#534AB7',
                color: '#fff',
                border: 'none',
                fontSize: 14,
                fontWeight: 500,
                cursor: loading || otpInput.length < 6 ? 'not-allowed' : 'pointer',
                marginTop: 14,
                transition: 'background 0.15s',
              }}
            >
              {loading ? 'Verifying...' : 'Verify & Sign in'}
            </button>

            <button
              onClick={() => {
                setStep('email');
                setOtpInput('');
                setOtpMsg('');
              }}
              style={{
                width: '100%',
                height: 36,
                borderRadius: 10,
                background: 'transparent',
                color: '#999',
                border: 'none',
                fontSize: 13,
                cursor: 'pointer',
                marginTop: 8,
              }}
            >
              Use a different email
            </button>

            <button
              onClick={sendOtp}
              disabled={loading || resendDisabled}
              style={{
                width: '100%',
                height: 36,
                borderRadius: 10,
                background: 'transparent',
                color: '#999',
                border: 'none',
                fontSize: 13,
                cursor: loading || resendDisabled ? 'not-allowed' : 'pointer',
                marginTop: 4,
                opacity: loading || resendDisabled ? 0.5 : 1,
              }}
            >
              {resendDisabled ? `Resend OTP (${resendTimer}s)` : 'Resend OTP'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
