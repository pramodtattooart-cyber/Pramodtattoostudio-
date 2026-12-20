'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import {
  Mail,
  KeyRound,
  Diamond,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Lock,
  Smartphone,
  MessageSquareCode,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { isAdminRole } from '@/lib/rbac';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useEffect, Suspense } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { cn } from '@/lib/utils';

const LOGIN_RECAPTCHA_ID = 'login-recaptcha-container';

const loginSchema = z.object({
  email: z.string().email('कृपया सही ईमेल पता दर्ज करें।'),
  password: z.string().min(1, 'पासवर्ड जरूरी है।'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.14-4.08 1.14-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.26A7.2 7.2 0 0 1 4.87 12c0-.79.14-1.56.38-2.26v-3.1H1.25A12 12 0 0 0 0 12c0 1.94.46 3.77 1.25 5.36l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.25 6.64l4 3.1c.95-2.85 3.61-4.97 6.75-4.97z"
      />
    </svg>
  );
}

function LoginContent() {
  const {
    login,
    signInWithGoogle,
    sendPhoneOtp,
    verifyPhoneOtpForLogin,
    resetPassword,
    currentUser,
    loading,
    authError,
    clearAuthError,
  } = useVendorAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [loginMethod, setLoginMethod] = useState<'mobile' | 'email'>('mobile');
  const [googleBusy, setGoogleBusy] = useState(false);

  // Mobile OTP Login state
  const [mobilePhone, setMobilePhone] = useState('');
  const [otpConfirmation, setOtpConfirmation] = useState<ConfirmationResult | null>(null);
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Email Login state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showForgotBox, setShowForgotBox] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);

  useEffect(() => {
    clearAuthError();
    return () => clearAuthError();
  }, [clearAuthError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (!loading && currentUser) {
      const dest = isAdminRole(currentUser.role) ? '/admin/dashboard' : '/candidate/dashboard';
      router.replace(dest);
    }
  }, [currentUser, loading, router]);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: searchParams.get('email') || '', password: '' },
  });

  useEffect(() => {
    const emailParam = searchParams.get('email');
    if (emailParam) {
      form.setValue('email', emailParam);
      setLoginMethod('email');
    }
  }, [searchParams, form]);

  const handleGoogleLogin = async () => {
    clearAuthError();
    setGoogleBusy(true);
    const ok = await signInWithGoogle();
    setGoogleBusy(false);
    // Auth listener & currentUser effect routes Admin -> /admin/dashboard and Agent -> /candidate/dashboard
    if (!ok) return;
  };

  const handleSendLoginOtp = async () => {
    clearAuthError();
    setSendingOtp(true);
    const res = await sendPhoneOtp(mobilePhone, LOGIN_RECAPTCHA_ID);
    setSendingOtp(false);
    if (res.ok && res.confirmationResult) {
      setOtpConfirmation(res.confirmationResult);
      setOtpSentTo(res.formattedPhone || mobilePhone);
      setOtpCode('');
      setResendCooldown(45);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpConfirmation) return;
    clearAuthError();
    setVerifyingOtp(true);
    const res = await verifyPhoneOtpForLogin(otpConfirmation, otpCode);
    setVerifyingOtp(false);
    if (res.ok) {
      router.replace('/candidate/dashboard');
    }
  };

  const onSubmitEmail = async (data: LoginFormValues) => {
    clearAuthError();
    setIsSubmitting(true);
    const success = await login(data.email, data.password);
    if (!success) {
      setIsSubmitting(false);
    }
  };

  const handleOpenForgot = () => {
    setResetEmail(form.getValues('email') || '');
    setResetSentMsg(null);
    setShowForgotBox((prev) => !prev);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = (resetEmail || form.getValues('email') || '').trim().toLowerCase();
    setIsResetting(true);
    setResetSentMsg(null);
    const ok = await resetPassword(targetEmail);
    setIsResetting(false);
    if (ok) {
      setResetSentMsg(
        `पासवर्ड रीसेट लिंक ${targetEmail} पर भेज दिया गया है। अपना ईमेल इनबॉक्स या स्पैम फ़ोल्डर चेक करें।`
      );
    }
  };

  if (loading || currentUser) {
    return (
      <div className="flex flex-col justify-center items-center h-screen bg-slate-50 gap-4">
        <Loader2 className="h-12 w-12 animate-spin text-indigo-600" />
        <p className="font-black uppercase text-xs tracking-widest text-slate-500">
          Signing In...
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[100dvh] bg-gradient-to-br from-sky-50 via-white to-indigo-50/70 p-4 lg:p-8">
      {/* Persistent Invisible reCAPTCHA container for Firebase Phone Login */}
      <div id={LOGIN_RECAPTCHA_ID} />

      <div className="w-full max-w-5xl grid lg:grid-cols-2 bg-white shadow-2xl rounded-[32px] lg:rounded-[48px] overflow-hidden border-2 border-sky-200 animate-in fade-in zoom-in-95 duration-500">
        {/* Left Side: Brand Panel */}
        <div className="hidden lg:flex flex-col justify-between p-14 bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100 border-r-2 border-sky-200 text-slate-900 relative overflow-hidden">
          <div className="relative z-10 space-y-6">
            <div className="bg-gradient-to-br from-sky-500 to-indigo-600 p-4 rounded-2xl w-fit shadow-xl border-2 border-white">
              <Diamond className="h-9 w-9 text-white" />
            </div>
            <h2 className="text-4xl font-black uppercase tracking-tight leading-tight text-slate-900">
              Secure Agent <br /> Account Login
            </h2>
            <p className="text-slate-700 font-bold text-sm max-w-sm leading-relaxed">
              Google अकाउंट, वेरिफाइड मोबाइल नंबर + OTP, या ईमेल + पासवर्ड से सुरक्षित लॉगिन करें। आपका Agent ID, Refer ID और वॉलेट रियल-टाइम सिंक रहता है।
            </p>
          </div>

          <div className="relative z-10 space-y-3">
            <div className="flex items-center gap-3 text-emerald-800 bg-white/90 w-fit px-4 py-2.5 rounded-2xl border-2 border-emerald-200 shadow-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span className="text-xs font-black uppercase tracking-wider">
                Google • Mobile OTP • Email Login
              </span>
            </div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">
              © {new Date().getFullYear()} JOBCONNECT PRO
            </p>
          </div>

          <Diamond className="absolute -right-20 -bottom-20 h-80 w-80 text-indigo-500 opacity-5 rotate-45" />
        </div>

        {/* Right Side: Multi-Method Login Form */}
        <div className="p-6 sm:p-10 lg:p-12 space-y-6 flex flex-col justify-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-black uppercase tracking-wider">
              <Lock className="h-3.5 w-3.5" /> Agent Sign In
            </div>
            <h3 className="text-3xl font-black text-slate-900 uppercase tracking-tight">लॉगिन करें</h3>
            <p className="text-xs sm:text-sm font-bold text-slate-500">
              Google, वेरिफाइड मोबाइल OTP या ईमेल-पासवर्ड से साइन इन करें
            </p>
          </div>

          {authError && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
              <p className="text-xs font-bold leading-relaxed">{authError.message}</p>
            </div>
          )}

          {/* OPTION 1: CONTINUE / DIRECT CREATE ACCOUNT WITH GOOGLE (GMAIL) */}
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              disabled={googleBusy || isSubmitting || verifyingOtp}
              onClick={handleGoogleLogin}
              className="w-full h-14 rounded-2xl bg-white hover:bg-indigo-50 border-2 border-indigo-400 hover:border-indigo-600 text-slate-900 font-black text-sm shadow-sm flex items-center justify-center gap-3 cursor-pointer"
            >
              {googleBusy ? <Loader2 className="h-5 w-5 animate-spin text-indigo-600" /> : <GoogleIcon />}
              <span>Continue with Google (Gmail)</span>
            </Button>
            <p className="text-[11px] font-bold text-slate-500 text-center">
              अपना Gmail सेलेक्ट करें — नए यूज़र का अकाउंट सीधे बन जाएगा और पुराने यूज़र तुरंत लॉगिन हो जाएंगे।
            </p>
          </div>

          {/* LOGIN METHOD SWITCHER: MOBILE OTP vs EMAIL + PASSWORD */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setLoginMethod('mobile');
              }}
              className={cn(
                'h-11 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer',
                loginMethod === 'mobile'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Smartphone className="h-4 w-4" /> Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setLoginMethod('email');
              }}
              className={cn(
                'h-11 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer',
                loginMethod === 'email'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Mail className="h-4 w-4" /> Email &amp; Password
            </button>
          </div>

          {loginMethod === 'mobile' ? (
            /* OPTION 2: VERIFIED MOBILE NUMBER + OTP LOGIN */
            <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase text-slate-700 ml-1 block">
                  Verified Mobile Number (मोबाइल नंबर)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <Input
                      value={mobilePhone}
                      onChange={(e) => setMobilePhone(e.target.value)}
                      placeholder="10 digit mobile number (e.g. 9876543210)"
                      className="pl-12 h-14 bg-white border-2 border-slate-200 rounded-2xl font-bold text-base text-slate-900"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={handleSendLoginOtp}
                    disabled={sendingOtp || !mobilePhone.trim() || (Boolean(otpConfirmation) && resendCooldown > 0)}
                    className="h-14 px-5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-black text-xs uppercase tracking-wider shrink-0"
                  >
                    {sendingOtp ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : otpConfirmation ? (
                      resendCooldown > 0 ? (
                        `Resend (${resendCooldown}s)`
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <RefreshCw className="h-3.5 w-3.5" /> Resend
                        </span>
                      )
                    ) : (
                      'Send OTP'
                    )}
                  </Button>
                </div>
              </div>

              {otpConfirmation && (
                <div className="rounded-2xl bg-indigo-50/80 border-2 border-indigo-200 p-4 space-y-3 animate-in fade-in duration-300">
                  <p className="text-xs font-black text-indigo-900">
                    OTP Sent to {otpSentTo} • Enter 6-Digit Code
                  </p>
                  <div className="relative">
                    <MessageSquareCode className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-indigo-500" />
                    <Input
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••••"
                      className="pl-12 h-14 bg-white border-2 border-indigo-300 rounded-2xl font-mono font-black text-xl tracking-[0.35em] text-slate-900"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={verifyingOtp || otpCode.length < 6}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-14 font-black uppercase text-sm tracking-widest shadow-xl rounded-2xl"
                  >
                    {verifyingOtp ? <Loader2 className="animate-spin h-5 w-5" /> : 'Verify OTP & Sign In'}
                  </Button>
                </div>
              )}
            </form>
          ) : (
            /* OPTION 3: EMAIL + PASSWORD LOGIN */
            <>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmitEmail)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-black uppercase text-slate-700 ml-1">
                          Email Address (ईमेल)
                        </FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                            <Input
                              type="email"
                              autoComplete="email"
                              placeholder="name@example.com"
                              {...field}
                              className="pl-12 h-14 bg-white border-2 border-slate-200 rounded-2xl font-bold text-base text-slate-900"
                            />
                          </div>
                        </FormControl>
                        <FormMessage className="text-xs font-bold ml-1" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center justify-between px-1">
                          <FormLabel className="text-xs font-black uppercase text-slate-700">
                            Password (पासवर्ड)
                          </FormLabel>
                          <button
                            type="button"
                            onClick={handleOpenForgot}
                            disabled={isResetting || isSubmitting}
                            className="text-xs font-black text-indigo-600 hover:underline disabled:opacity-50 cursor-pointer"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <FormControl>
                          <div className="relative">
                            <KeyRound className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                            <Input
                              type="password"
                              autoComplete="current-password"
                              placeholder="••••••••"
                              {...field}
                              className="pl-12 h-14 bg-white border-2 border-slate-200 rounded-2xl font-bold text-base text-slate-900"
                            />
                          </div>
                        </FormControl>
                        <FormMessage className="text-xs font-bold ml-1" />
                      </FormItem>
                    )}
                  />

                  <Button
                    type="submit"
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white h-14 font-black uppercase text-sm tracking-widest shadow-xl rounded-2xl border-b-4 border-indigo-900 transition-all"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? <Loader2 className="animate-spin h-5 w-5" /> : 'Sign In / लॉगिन करें'}
                  </Button>
                </form>
              </Form>

              {showForgotBox && (
                <form
                  onSubmit={handleForgotPassword}
                  className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3"
                >
                  <p className="text-xs font-black uppercase text-amber-900">
                    Reset Your Password (पासवर्ड रीसेट करें)
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="अपना रजिस्टर्ड ईमेल डालें"
                      className="h-11 bg-white border-2 border-amber-300 rounded-xl font-bold text-sm"
                      required
                    />
                    <Button
                      type="submit"
                      disabled={isResetting}
                      className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase text-xs shrink-0"
                    >
                      {isResetting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Reset Link'}
                    </Button>
                  </div>
                  {resetSentMsg && (
                    <p className="text-xs font-black text-emerald-700">{resetSentMsg}</p>
                  )}
                </form>
              )}
            </>
          )}

          <div className="text-center pt-3 border-t border-slate-100 space-y-2">
            <p className="text-xs font-bold text-slate-600">
              नया एजेंट हैं? अभी अकाउंट बनाएं:{' '}
              <Link href="/signup" className="text-indigo-600 font-black hover:underline">
                Create Your Agent Account (Sign Up)
              </Link>
            </p>
            <p className="text-xs font-bold text-slate-500">
              <Link href="/" className="hover:text-slate-900 hover:underline">
                ← होम पेज पर वापस जाएं
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center h-screen">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
