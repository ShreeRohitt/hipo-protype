import React, { useRef, useState } from 'react';
import { useStore } from '../store';
import { api } from '../api';

export default function Login() {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [emailMsg, setEmailMsg] = useState<{ text: string; type: string } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpMsg, setOtpMsg] = useState<{ text: string; type: string } | null>(null);
  const [resendDisabled, setResendDisabled] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { login } = useStore();

  const sendOTP = async () => {
    setEmailMsg(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setEmailMsg({ text: 'Enter a valid email address.', type: 'err' });
      return;
    }

    try {
      await api.sendOtp(normalizedEmail);
      setOtpInput('');
      setOtpMsg(null);
      setStep('otp');
      startResendTimer();
    } catch (err: any) {
      setEmailMsg({ text: `Unable to send OTP: ${err.message}`, type: 'err' });
    }
  };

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

  const verifyOTP = async () => {
    setOtpMsg(null);
    if (otpInput.trim().length < 6) {
      setOtpMsg({ text: 'Enter the 6-digit OTP.', type: 'err' });
      return;
    }

    try {
      const res = await api.verifyOtp(email.trim().toLowerCase(), otpInput.trim());
      localStorage.setItem('hipo_token', res.token);
      login(res.user);
    } catch (err: any) {
      setOtpMsg({ text: `Verification failed: ${err.message}`, type: 'err' });
    }
  };

  const alertClasses: Record<string, string> = {
    err: 'bg-[var(--red-l)] text-[var(--red-t)] border border-[rgba(194,65,65,0.18)]',
    info: 'bg-[var(--blue-l)] text-[var(--blue-t)] border border-[rgba(37,99,235,0.14)]',
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-[460px] rounded-[24px] border border-[var(--border)] bg-white shadow-modal overflow-hidden">
        <div className="px-8 py-7 border-b border-[var(--border)] bg-[linear-gradient(180deg,#ffffff_0%,#f7fbff_100%)]">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-[14px] bg-[linear-gradient(135deg,#f8fbff_0%,#eef8f4_100%)] border border-[rgba(37,99,235,0.12)] shadow-[0_12px_24px_rgba(37,99,235,0.14)] grid place-items-center">
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
                <path d="M3.5 16L8.4 11.1L11.2 13.9L17.8 7.3" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M14.3 7.3H17.8V10.8" stroke="#0F6E56" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <h1 className="text-[19px] font-semibold tracking-[-0.02em] text-[var(--text)]">Top Potential Identification System</h1>
              <p className="text-[12px] text-[var(--text3)]">Minimal access flow for role-based sign-in.</p>
            </div>
          </div>

          <div className={`px-4 py-3 rounded-[16px] text-[13px] leading-relaxed ${alertClasses.info}`}>
            Enter the work email registered in the access configuration. Admin uploads stay available after sign-in from the Data Uploads page.
          </div>
        </div>

        <div className="px-8 py-7">
          {step === 'email' && (
            <div>
              <div className="mb-4">
                <label className="block text-[12px] font-medium text-[var(--text2)] mb-2">Work Email Address</label>
                <input
                  type="text"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendOTP()}
                  placeholder="you@company.com"
                  className="w-full px-4 py-[11px] border border-[var(--border2)] rounded-[14px] text-[14px] bg-white text-[var(--text)]"
                />
              </div>

              {emailMsg && (
                <div className={`px-4 py-3 rounded-[14px] text-[13px] mb-3 ${alertClasses[emailMsg.type] || ''}`}>
                  {emailMsg.text}
                </div>
              )}

              <button
                onClick={sendOTP}
                className="w-full inline-flex items-center justify-center py-[11px] px-5 rounded-[14px] text-[13px] font-medium bg-[var(--blue)] text-white hover:bg-[var(--blue-t)] transition-all border-none cursor-pointer"
              >
                Send OTP
              </button>
            </div>
          )}

          {step === 'otp' && (
            <div>
              <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-[16px] p-4 mb-4 text-center">
                <p className="text-[12px] text-[var(--blue-t)]">A one-time password has been generated.</p>
                <p className="text-[12px] text-[var(--text3)] mt-1">Check the terminal if mail delivery is disabled in local development.</p>
              </div>

              <p className="text-[13px] text-[var(--text2)] mb-3">
                Enter the OTP sent for <strong className="text-[var(--text)]">{email}</strong>.
              </p>

              <div className="mb-4">
                <label className="block text-[12px] font-medium text-[var(--text2)] mb-2">One-Time Password</label>
                <input
                  type="text"
                  value={otpInput}
                  onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && verifyOTP()}
                  autoFocus
                  placeholder="000000"
                  maxLength={6}
                  className="w-full px-4 py-[11px] border border-[var(--border2)] rounded-[14px] text-[22px] font-semibold text-center tracking-[0.42em] bg-white text-[var(--text)]"
                />
              </div>

              {otpMsg && (
                <div className={`px-4 py-3 rounded-[14px] text-[13px] mb-3 ${alertClasses[otpMsg.type] || ''}`}>
                  {otpMsg.text}
                </div>
              )}

              <button
                onClick={verifyOTP}
                className="w-full inline-flex items-center justify-center py-[11px] px-5 rounded-[14px] text-[13px] font-medium bg-[var(--blue)] text-white hover:bg-[var(--blue-t)] transition-all border-none cursor-pointer"
              >
                Verify and Sign In
              </button>

              <div className="flex justify-between mt-3">
                <button
                  onClick={() => setStep('email')}
                  className="bg-transparent text-[var(--text3)] border-none text-[12px] p-1 cursor-pointer hover:text-[var(--blue)]"
                >
                  Change email
                </button>
                <button
                  onClick={sendOTP}
                  disabled={resendDisabled}
                  className="bg-transparent text-[var(--text3)] border-none text-[12px] p-1 cursor-pointer hover:text-[var(--blue)] disabled:opacity-50"
                >
                  {resendDisabled ? `Resend (${resendTimer}s)` : 'Resend OTP'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
