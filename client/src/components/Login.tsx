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
    err: 'bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)]',
    info: 'bg-[#EEEDFE] text-[#3C3489] border border-[rgba(83,74,183,0.15)]',
  };

  return (
    <div className="flex items-center justify-center min-h-screen p-6">
      <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-9 max-w-[460px] w-full shadow-modal">
        <div className="flex items-center gap-[10px] mb-6">
          <div className="w-8 h-8 bg-[#534AB7] rounded-lg grid place-items-center text-white font-bold text-[14px] flex-shrink-0">
            Hi
          </div>
          <div>
            <h1 className="text-[16px] font-bold">HiPo Identification System</h1>
            <p className="text-[11px] text-[#8a8880]">4A Leadership Framework · Role-based access</p>
          </div>
        </div>

        {step === 'email' && (
          <div>
            <div className={`px-[14px] py-[10px] rounded-lg text-[13px] mb-4 flex gap-2 items-start leading-relaxed ${alertClasses.info}`}>
              <span>📧</span>
              <div>Enter the work email registered in the access config. Admin uploads are available after sign-in from the Data Uploads page.</div>
            </div>

            <div className="mb-[14px]">
              <label className="block text-[12px] font-medium text-[#5a5955] mb-[5px]">Work Email Address</label>
              <input
                type="text"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendOTP()}
                placeholder="you@company.com"
                className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] bg-white text-[#1a1a18]"
              />
            </div>

            {emailMsg && (
              <div className={`px-[14px] py-[10px] rounded-lg text-[13px] mb-[10px] ${alertClasses[emailMsg.type] || ''}`}>
                {emailMsg.text}
              </div>
            )}

            <button
              onClick={sendOTP}
              className="w-full inline-flex items-center justify-center gap-[6px] py-[9px] px-[18px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] transition-all border-none cursor-pointer"
            >
              Send OTP
            </button>
          </div>
        )}

        {step === 'otp' && (
          <div>
            <div className="bg-[#EEEDFE] border border-[rgba(83,74,183,0.2)] rounded-r p-4 mb-[14px] text-center">
              <p className="text-[12px] text-[#3C3489]">A one-time password has been generated.</p>
              <p className="text-[12px] text-[#3C3489] mt-1">(Check terminal if mail is disabled.)</p>
            </div>

            <p className="text-[13px] text-[#5a5955] mb-3">
              Enter the OTP sent for <strong>{email}</strong>.
            </p>

            <div className="mb-[14px]">
              <label className="block text-[12px] font-medium text-[#5a5955] mb-[5px]">One-Time Password</label>
              <input
                type="text"
                value={otpInput}
                onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
                onKeyDown={e => e.key === 'Enter' && verifyOTP()}
                autoFocus
                placeholder="······"
                maxLength={6}
                className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[20px] font-bold text-center tracking-[6px] bg-white text-[#1a1a18]"
              />
            </div>

            {otpMsg && (
              <div className={`px-[14px] py-[10px] rounded-lg text-[13px] mb-[10px] ${alertClasses[otpMsg.type] || ''}`}>
                {otpMsg.text}
              </div>
            )}

            <button
              onClick={verifyOTP}
              className="w-full inline-flex items-center justify-center gap-[6px] py-[9px] px-[18px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] transition-all border-none cursor-pointer"
            >
              Verify and Sign In
            </button>

            <div className="flex justify-between mt-[10px]">
              <button
                onClick={() => setStep('email')}
                className="bg-transparent text-[#8a8880] border-none text-[12px] p-1 cursor-pointer hover:text-[#534AB7]"
              >
                Change email
              </button>
              <button
                onClick={sendOTP}
                disabled={resendDisabled}
                className="bg-transparent text-[#8a8880] border-none text-[12px] p-1 cursor-pointer hover:text-[#534AB7] disabled:opacity-50"
              >
                {resendDisabled ? `Resend (${resendTimer}s)` : 'Resend OTP'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
