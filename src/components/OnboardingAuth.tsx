import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import type { LanguageCode, UserRole } from '../../shared/types';
import { useApp } from '../context/AppContext';

const INDIAN_STATES = [
  'Gujarat', 'Maharashtra', 'Rajasthan', 'Delhi', 'Madhya Pradesh', 'Uttar Pradesh',
  'Haryana', 'Punjab', 'Karnataka', 'Tamil Nadu', 'Telangana', 'Andhra Pradesh',
  'West Bengal', 'Bihar', 'Odisha', 'Chhattisgarh', 'Jharkhand', 'Assam',
  'Kerala', 'Uttarakhand', 'Himachal Pradesh', 'Goa', 'Chandigarh', 'Jammu & Kashmir',
  'Puducherry', 'Tripura', 'Meghalaya', 'Manipur', 'Nagaland', 'Mizoram',
  'Arunachal Pradesh', 'Sikkim', 'Ladakh', 'Andaman & Nicobar', 'Dadra & Nagar Haveli', 'Lakshadweep',
];

type AuthStep = 'splash' | 'language' | 'login' | 'otp' | 'register' | 'biz_setup' | 'pin' | 'checklist';

export const OnboardingAuth: React.FC = () => {
  const {
    language,
    setLanguage,
    setAuthenticated,
    setRole,
    setUserName,
    setBusinessId,
    setActiveDriverId,
    apiPost,
    refresh,
    showToast,
  } = useApp();

  const [step, setStep] = useState<AuthStep>('splash');
  const [mobile, setMobile] = useState('9825012345');
  const [otp, setOtp] = useState('123456');
  const [timer, setTimer] = useState(30);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Registration & Setup fields (S-05, S-06, S-07)
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('Morbi');
  const [stateName, setStateName] = useState('Gujarat');
  const [email, setEmail] = useState('');
  const [truckBand, setTruckBand] = useState('2–5');
  const [businessType, setBusinessType] = useState<'Owner-operator' | 'Fleet owner' | 'Transport agent' | 'Commission agent'>('Fleet owner');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [address, setAddress] = useState('');
  const [biltyPrefix, setBiltyPrefix] = useState('TK');
  const [pin, setPin] = useState('1234');
  const [confirmPin, setConfirmPin] = useState('1234');
  const [biometric, setBiometric] = useState(true);

  useEffect(() => {
    if (step === 'splash') {
      const id = setTimeout(() => setStep('language'), 900);
      return () => clearTimeout(id);
    }
  }, [step]);

  useEffect(() => {
    if (step !== 'otp' || timer <= 0) return;
    const id = setInterval(() => setTimer((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(id);
  }, [step, timer]);

  const enterDemoAs = async (demoRole: UserRole) => {
    setRole(demoRole);
    setBusinessId('biz-patel-roadlines');
    if (demoRole === 'owner') setUserName('Harishbhai Patel');
    if (demoRole === 'manager') setUserName('Ketan Mehta');
    if (demoRole === 'accountant') setUserName('CA Nidhi Shah');
    if (demoRole === 'driver') {
      setUserName('Ramesh Ahir');
      setActiveDriverId('drv-1');
    }
    setAuthenticated(true);
    await refresh();
  };

  const handleRequestOtp = async () => {
    setErrorMsg('');
    if (!/^[6-9]\d{9}$/.test(mobile.trim())) {
      setErrorMsg('Sahi mobile number daalein (10 digits starting 6–9)');
      return;
    }
    try {
      setBusy(true);
      await apiPost('/api/auth/otp-request', { mobile: mobile.trim() });
      setTimer(30);
      setStep('otp');
      showToast('OTP sent (Demo OTP: 123456)', 'info');
    } catch (e: any) {
      setErrorMsg(e.message || 'OTP nahi gaya, dobara koshish karein');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    try {
      setBusy(true);
      const res = await apiPost('/api/auth/verify', { mobile: mobile.trim(), otp: otp.trim() });
      if (res.isNew) {
        setStep('register');
      } else {
        setRole(res.role || 'owner');
        setUserName(res.user?.name || 'Owner');
        if (res.driverId) setActiveDriverId(res.driverId);
        if (res.businessId) setBusinessId(res.businessId);
        setAuthenticated(true);
        showToast('Swagat hai! Logged in successfully');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Galat OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteRegistration = async () => {
    if (pin.length !== 4 || pin !== confirmPin) {
      setErrorMsg('PIN must be 4 digits and match');
      return;
    }
    try {
      setBusy(true);
      const res = await apiPost('/api/auth/register', {
        fullName,
        businessName,
        city,
        state: stateName,
        email,
        mobile,
        truckBand,
        businessType,
        gstin,
        pan,
        address,
        biltyPrefix,
        pin,
      });
      setRole('owner');
      setUserName(res.user.name);
      setBusinessId(res.business.id);
      setStep('checklist');
    } catch (e: any) {
      setErrorMsg(e.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'splash') {
    return (
      <div className="min-h-screen bg-[#0B2A4A] text-white flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 rounded-2xl bg-[#F59E0B] text-[#0B2A4A] flex items-center justify-center mb-5 shadow-lg">
          <Truck className="w-9 h-9" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">TruckKhata</h1>
        <p className="text-slate-300 text-sm mt-1">Aapke truck ka poora hisaab</p>
        <div className="w-40 h-1.5 bg-white/20 rounded-full overflow-hidden mt-8">
          <div className="h-full bg-[#F59E0B] w-2/3 rounded-full animate-pulse" />
        </div>
        <button
          type="button"
          onClick={() => setStep('language')}
          className="mt-8 text-xs text-slate-300 underline hover:text-white"
        >
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {/* Left Navy Brand Panel */}
        <div className="lg:col-span-2 bg-[#0B2A4A] text-white p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#F59E0B] text-[#0B2A4A] flex items-center justify-center">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <div className="text-lg font-bold leading-none">TruckKhata</div>
                <div className="text-xs text-slate-300 mt-1">Aapke truck ka poora hisaab</div>
              </div>
            </div>
            <h2 className="text-xl font-bold leading-snug mb-3 text-balance">
              Complete Transport Ledger, Trip Profit &amp; Fleet Control
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Track true net profit after EMI, diesel mileage per truck, driver batta &amp; advance wallet, party khata, and GST bilty in Hindi, English &amp; Gujarati.
            </p>
          </div>

          <div className="pt-6 border-t border-white/15 space-y-2.5 mt-8">
            <div className="text-xs font-semibold text-amber-300">Instant Demo Workspace</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => enterDemoAs('owner')}
                className="px-3 py-2 rounded-lg bg-[#F59E0B] text-[#0B2A4A] text-xs font-bold hover:bg-amber-400 transition-colors"
              >
                Owner Demo
              </button>
              <button
                type="button"
                onClick={() => enterDemoAs('driver')}
                className="px-3 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition-colors"
              >
                Driver App
              </button>
              <button
                type="button"
                onClick={() => enterDemoAs('manager')}
                className="px-3 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition-colors"
              >
                Manager Demo
              </button>
              <button
                type="button"
                onClick={() => enterDemoAs('accountant')}
                className="px-3 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition-colors"
              >
                Accountant
              </button>
            </div>
          </div>
        </div>

        {/* Right Interactive Auth Flow */}
        <div className="lg:col-span-3 p-6 sm:p-8 flex flex-col justify-center">
          {errorMsg && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          {/* S-02 Language Selection */}
          {step === 'language' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Choose Your Language / भाषा चुनें / ભાષા પસંદ કરો</h3>
                <p className="text-sm text-slate-500 mt-1">Changeable anytime in Settings.</p>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {(
                  [
                    { code: 'hi', title: 'हिन्दी (Hindi)', greeting: 'नमस्ते! आपके ट्रक और भाड़े का पूरा हिसाब।' },
                    { code: 'en', title: 'English', greeting: 'Welcome! Complete profit, khata & fleet management.' },
                    { code: 'gu', title: 'ગુજરાતી (Gujarati)', greeting: 'નમસ્તે! તમારા ટ્રક અને ખાતાનો સંપૂર્ણ હિસાબ.' },
                  ] as Array<{ code: LanguageCode; title: string; greeting: string }>
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    className={`text-left p-4 rounded-xl border transition-colors flex items-center justify-between ${
                      language === item.code
                        ? 'border-[#0B2A4A] bg-slate-50 ring-2 ring-[#F59E0B]'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.greeting}</div>
                    </div>
                    {language === item.code && <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setStep('login')}
                className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm hover:bg-amber-400 flex items-center justify-center gap-2"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* S-03 Login */}
          {step === 'login' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Login with Mobile OTP</h3>
                <p className="text-sm text-slate-500 mt-1">Demo numbers: 9825012345 (Owner) · 9724098765 (Driver)</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number <span className="text-[#DC2626]">*</span>
                </label>
                <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-[#0B2A4A]">
                  <span className="px-3 py-3 bg-slate-50 text-sm font-semibold text-slate-600 border-r border-slate-200">+91</span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit mobile number"
                    className="flex-1 px-3 py-3 text-sm font-mono-num outline-none"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleRequestOtp}
                className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm hover:bg-amber-400 flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4" />
                {busy ? 'Sending OTP...' : 'Get OTP'}
              </button>
              <div className="flex items-center justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStep('register');
                  }}
                  className="text-[#0B2A4A] font-semibold hover:underline"
                >
                  Register new business
                </button>
                <button
                  type="button"
                  onClick={() => enterDemoAs('driver')}
                  className="text-[#2563EB] font-semibold hover:underline"
                >
                  I am a driver →
                </button>
              </div>
            </div>
          )}

          {/* S-04 OTP Verification */}
          {step === 'otp' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Verify OTP</h3>
                <p className="text-sm text-slate-500 mt-1">
                  Enter 6-digit OTP sent to +91 {mobile} (Demo: <span className="font-mono-num font-bold text-slate-800">123456</span>)
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">6-Digit OTP</label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-center tracking-[0.5em] text-lg font-mono-num font-bold focus:outline-none focus:ring-2 focus:ring-[#0B2A4A]"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyOtp}
                className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm hover:bg-amber-400"
              >
                {busy ? 'Verifying...' : 'Verify & Continue'}
              </button>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <button type="button" onClick={() => setStep('login')} className="text-[#0B2A4A] font-semibold hover:underline">
                  Change number
                </button>
                <button
                  type="button"
                  disabled={timer > 0}
                  onClick={handleRequestOtp}
                  className="disabled:opacity-50 font-semibold text-[#2563EB]"
                >
                  {timer > 0 ? `Resend OTP in ${timer}s` : 'Resend OTP'}
                </button>
              </div>
            </div>
          )}

          {/* S-05 Owner Registration */}
          {step === 'register' && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-slate-900">Owner Registration</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Patel"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name *</label>
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Shakti Roadlines"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                  <select
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email (optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Number of Trucks</label>
                  <select
                    value={truckBand}
                    onChange={(e) => setTruckBand(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {['1', '2–5', '6–20', '21–50', '50+'].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('login')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (fullName.trim().length < 2 || !businessName.trim()) {
                      setErrorMsg('Full name (min 2 chars) and Business name are required');
                      return;
                    }
                    setErrorMsg('');
                    setStep('biz_setup');
                  }}
                  className="flex-1 h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* S-06 Business Setup */}
          {step === 'biz_setup' && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-slate-900">Business Setup</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Business Type</label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="Owner-operator">Owner-operator</option>
                    <option value="Fleet owner">Fleet owner</option>
                    <option value="Transport agent">Transport agent</option>
                    <option value="Commission agent">Commission agent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bilty / LR Prefix</label>
                  <input
                    value={biltyPrefix}
                    onChange={(e) => setBiltyPrefix(e.target.value.toUpperCase())}
                    maxLength={4}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (optional, 15 chars)</label>
                  <input
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    maxLength={15}
                    placeholder="24AABCP4521M1Z5"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PAN (optional)</label>
                  <input
                    value={pan}
                    onChange={(e) => setPan(e.target.value.toUpperCase())}
                    maxLength={10}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Office Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('pin')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (gstin && gstin.length !== 15) {
                      setErrorMsg('GSTIN must be 15 characters');
                      return;
                    }
                    setErrorMsg('');
                    setStep('pin');
                  }}
                  className="flex-1 h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
                >
                  Save &amp; Continue
                </button>
              </div>
            </div>
          )}

          {/* S-07 Security PIN */}
          {step === 'pin' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#0B2A4A]">
                <Lock className="w-5 h-5" />
                <h3 className="text-xl font-bold">Security PIN</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">4-Digit PIN</label>
                  <input
                    type="password"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm PIN</label>
                  <input
                    type="password"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={biometric}
                  onChange={(e) => setBiometric(e.target.checked)}
                  className="w-4 h-4 accent-[#0B2A4A]"
                />
                <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                Enable Fingerprint / Biometric Lock
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={handleCompleteRegistration}
                className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
              >
                {busy ? 'Setting up business...' : 'Done'}
              </button>
            </div>
          )}

          {/* S-08 Welcome Checklist */}
          {step === 'checklist' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Welcome! Setup 0/4</h3>
                <p className="text-sm text-slate-500">Finish these 4 quick steps or jump directly to your dashboard.</p>
              </div>
              <div className="space-y-2.5">
                {['Add first truck', 'Add first driver', 'Add customer', 'Create first trip'].map((item, idx) => (
                  <div key={item} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <span className="text-sm font-semibold text-slate-800">
                      {idx + 1}. {item}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAuthenticated(true)}
                      className="px-3 py-1.5 rounded-lg bg-[#0B2A4A] text-white text-xs font-semibold"
                    >
                      Start
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAuthenticated(true)}
                className="w-full h-12 rounded-xl bg-[#F59E0B] text-[#0B2A4A] font-bold text-sm"
              >
                Go to Dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
