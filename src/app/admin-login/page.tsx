'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  ShieldCheck,
  Lock,
  Mail,
  KeyRound,
  UserPlus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  User,
  Eye,
  EyeOff,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { useVendorAuth } from '@/hooks/useVendorAuth';
import { isAdminEmail, isAdminRole } from '@/lib/rbac';
import { cn } from '@/lib/utils';

type AdminAuthTab = 'login' | 'setup' | 'forgot';

export default function AdminLoginPage() {
  const {
    login,
    signup,
    signInWithGoogle,
    resetPassword,
    sendVerificationEmail,
    refreshSession,
    logout,
    currentUser,
    loading,
    authError,
    clearAuthError,
  } = useVendorAuth();
  const router = useRouter();

  const [tab, setTab] = useState<AdminAuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    clearAuthError();
    return () => clearAuthError();
  }, [clearAuthError]);

  // Only redirect automatically if already verified as Admin
  useEffect(() => {
    if (!loading && currentUser && isAdminRole(currentUser.role)) {
      router.replace('/admin/dashboard');
    }
  }, [currentUser, loading, router]);

  const isPendingOwnerVerification = Boolean(
    currentUser && isAdminEmail(currentUser.email) && !currentUser.emailVerified
  );
  const isSignedInAsNonAdmin = Boolean(
    currentUser && !isAdminRole(currentUser.role) && !isPendingOwnerVerification
  );

  const switchTab = (next: AdminAuthTab) => {
    setTab(next);
    setLocalError(null);
    setSuccessMsg(null);
    clearAuthError();
  };

  const handleGoogleAdminSignIn = async () => {
    setLocalError(null);
    setSuccessMsg(null);
    clearAuthError();
    setGoogleSubmitting(true);
    const ok = await signInWithGoogle({ requireAdmin: true });
    if (ok) {
      router.replace('/admin/dashboard');
    } else {
      setGoogleSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    clearAuthError();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setLocalError('कृपया एडमिन ईमेल और पासवर्ड दोनों दर्ज करें।');
      return;
    }

    if (!isAdminEmail(cleanEmail)) {
      setLocalError(
        'यह ईमेल एडमिन अकाउंट के रूप में अधिकृत नहीं है। केवल वेरिफाइड ओनर अकाउंट ही एडमिन पैनल ओपन कर सकता है।'
      );
      return;
    }

    setSubmitting(true);
    const ok = await login(cleanEmail, password);
    setSubmitting(false);
    if (ok) {
      const verified = await refreshSession();
      if (verified) {
        router.replace('/admin/dashboard');
      }
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    clearAuthError();

    const cleanEmail = email.trim().toLowerCase();
    if (!name.trim()) {
      setLocalError('कृपया एडमिन का नाम लिखें।');
      return;
    }
    if (!isAdminEmail(cleanEmail)) {
      setLocalError(
        'केवल अधिकृत ओनर ईमेल से ही एडमिन पासवर्ड सेट किया जा सकता है। सामान्य एजेंट के लिए Sign Up पेज इस्तेमाल करें।'
      );
      return;
    }
    if (password.length < 8) {
      setLocalError('एडमिन पासवर्ड कम से कम 8 अक्षरों का मजबूत होना चाहिए।');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('दोनों पासवर्ड मेल नहीं खा रहे हैं।');
      return;
    }

    setSubmitting(true);
    const ok = await signup({
      ownerName: name.trim(),
      email: cleanEmail,
      password,
      phone: '',
    });
    setSubmitting(false);
    if (ok) {
      setSuccessMsg(
        'आपका एडमिन पासवर्ड बन गया है! सुरक्षा के लिए आपके Gmail पर एक वेरिफिकेशन लिंक भेजा गया है — उसे क्लिक करें और फिर नीचे "Verify & Open Admin" दबाएं।'
      );
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    clearAuthError();

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError('कृपया सही एडमिन ईमेल पता दर्ज करें।');
      return;
    }
    if (!isAdminEmail(cleanEmail)) {
      setLocalError('यह ईमेल अधिकृत एडमिन अकाउंट नहीं है।');
      return;
    }

    setSubmitting(true);
    const ok = await resetPassword(cleanEmail);
    setSubmitting(false);
    if (ok) {
      setSuccessMsg(
        `पासवर्ड सेट / रीसेट लिंक आपके Gmail (${cleanEmail}) पर भेज दिया गया है। लिंक खोलकर नया पासवर्ड सेट करें और फिर Admin Login करें।`
      );
    }
  };

  const handleCheckVerification = async () => {
    setLocalError(null);
    setVerifying(true);
    const isNowAdmin = await refreshSession();
    setVerifying(false);
    if (isNowAdmin) {
      router.replace('/admin/dashboard');
    } else {
      setLocalError(
        'ईमेल अभी वेरिफाई नहीं हुआ है। कृपया अपने Gmail इनबॉक्स (या Spam फ़ोल्डर) में आए वेरिफिकेशन लिंक पर क्लिक करें, फिर दोबारा यह बटन दबाएं।'
      );
    }
  };

  const handleResendVerification = async () => {
    setLocalError(null);
    setResending(true);
    const ok = await sendVerificationEmail();
    setResending(false);
    if (ok) {
      setSuccessMsg('वेरिफिकेशन लिंक दोबारा आपके Gmail पर भेज दिया गया है।');
    }
  };

  const handleSwitchFromAgent = async () => {
    await logout(null);
    setLocalError(null);
    setSuccessMsg(null);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[100dvh] bg-slate-950 gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-400" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">
          Checking Admin Session...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-[#060b16] via-[#0f172a] to-[#1e1b4b] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-xl rounded-[36px] bg-white border-2 border-indigo-200 shadow-[0_12px_0_0_#1e1b4b,0_32px_60px_-15px_rgba(0,0,0,0.65)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#1e1b4b] via-[#312e81] to-[#4f46e5] p-8 text-white space-y-4">
          <div className="flex items-center justify-between">
            <Badge className="bg-white/15 text-amber-300 border border-white/25 px-3.5 py-1 rounded-full font-black text-[10px] uppercase tracking-widest">
              <ShieldCheck className="h-3.5 w-3.5 mr-1.5" /> Owner-Only Admin Gateway
            </Badge>
            <Link
              href="/"
              className="text-xs font-black uppercase text-indigo-200 hover:text-white flex items-center gap-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </Link>
          </div>
          <div>
            <h1 className="text-3xl font-black uppercase tracking-tight">Admin Panel Login</h1>
            <p className="text-xs sm:text-sm font-bold text-indigo-100 mt-1">
              यह एडमिन पैनल 100% सुरक्षित है — केवल वेरिफाइड ओनर ही इसे ओपन कर सकते हैं। कोई भी अन्य यूजर या एजेंट इसे नहीं खोल सकता।
            </p>
          </div>

          {!isPendingOwnerVerification && !isSignedInAsNonAdmin && (
            <div className="grid grid-cols-3 gap-2 pt-2">
              {(
                [
                  ['login', 'Admin Login'],
                  ['setup', 'First-Time Setup'],
                  ['forgot', 'Reset Password'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchTab(key)}
                  className={cn(
                    'py-2.5 px-2 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer',
                    tab === key
                      ? 'bg-white text-indigo-900 shadow-lg'
                      : 'bg-white/10 text-indigo-100 hover:bg-white/20'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-7 sm:p-9 space-y-6">
          {(localError || authError) && (
            <div className="flex items-start gap-3 rounded-2xl border-2 border-rose-200 bg-rose-50 p-4 text-rose-700">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600" />
              <p className="text-xs font-black leading-relaxed">{localError || authError?.message}</p>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
              <p className="text-xs font-black leading-relaxed">{successMsg}</p>
            </div>
          )}

          {/* Case 1: Logged in as regular Agent — offer instant switch instead of dead-end redirect */}
          {isSignedInAsNonAdmin && (
            <div className="space-y-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-6 text-center">
              <p className="text-sm font-black text-slate-900">
                अभी आप एक Agent अकाउंट ({currentUser?.email}) से लॉगिन हैं
              </p>
              <p className="text-xs font-bold text-slate-600">
                एडमिन पैनल ओपन करने के लिए पहले इस एजेंट अकाउंट से Sign Out करें और अपने वेरिफाइड एडमिन अकाउंट से लॉगिन करें।
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button
                  type="button"
                  onClick={handleSwitchFromAgent}
                  className="flex-1 h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs tracking-wider"
                >
                  <LogOut className="h-4 w-4 mr-2" /> Sign Out &amp; Open Admin Login
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-12 rounded-2xl font-black uppercase text-xs"
                >
                  <Link href="/candidate/dashboard">Back to Agent Dashboard</Link>
                </Button>
              </div>
            </div>
          )}

          {/* Case 2: Owner signed up via Email/Password and needs 1-time Gmail verification */}
          {isPendingOwnerVerification && (
            <div className="space-y-4 rounded-2xl border-2 border-indigo-200 bg-indigo-50/70 p-6">
              <div className="space-y-1.5">
                <p className="text-sm font-black uppercase text-indigo-950">
                  1-Time Owner Gmail Verification Required
                </p>
                <p className="text-xs font-bold text-slate-700 leading-relaxed">
                  एडमिन सुरक्षा के लिए केवल असली Gmail ओनर ही पैनल खोल सकता है। अपने Gmail इनबॉक्स (या Spam फ़ोल्डर) में आए वेरिफिकेशन लिंक पर क्लिक करें, फिर नीचे वाला बटन दबाएं।
                </p>
              </div>

              <div className="flex flex-col gap-3">
                <Button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={verifying}
                  className="w-full h-13 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-widest shadow-lg border-b-4 border-emerald-900"
                >
                  {verifying ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2" /> I Have Verified — Open Admin Panel
                    </>
                  )}
                </Button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResendVerification}
                    disabled={resending}
                    className="h-11 rounded-xl font-black uppercase text-[11px] bg-white"
                  >
                    {resending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Resend Verification Email'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGoogleAdminSignIn}
                    disabled={googleSubmitting}
                    className="h-11 rounded-xl font-black uppercase text-[11px] bg-white border-indigo-300 text-indigo-700"
                  >
                    {googleSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify Instantly via Google'}
                  </Button>
                </div>

                <button
                  type="button"
                  onClick={handleSwitchFromAgent}
                  className="text-xs font-black text-slate-500 hover:text-slate-800 underline pt-1 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {/* Case 3: Standard Admin Login / First-Time Setup / Reset Password */}
          {!isSignedInAsNonAdmin && !isPendingOwnerVerification && (
            <>
              {tab === 'login' && (
                <div className="space-y-5">
                  <form onSubmit={handleAdminLogin} className="space-y-5">
                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase text-slate-700">
                        Admin Login ID (Email) *
                      </Label>
                      <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Enter authorized admin email"
                          className="h-13 pl-11 rounded-2xl border-2 border-slate-200 font-bold"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-black uppercase text-slate-700">Admin Password *</Label>
                        <button
                          type="button"
                          onClick={() => switchTab('forgot')}
                          className="text-xs font-black text-indigo-600 hover:underline cursor-pointer"
                        >
                          Forgot / Set Password?
                        </button>
                      </div>
                      <div className="relative">
                        <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="h-13 pl-11 pr-11 rounded-2xl border-2 border-slate-200 font-bold"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting || googleSubmitting}
                      className="w-full h-14 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase text-xs tracking-widest shadow-xl border-b-4 border-indigo-900"
                    >
                      {submitting ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <>
                          <Lock className="h-4 w-4 mr-2" /> Sign In to Admin Panel
                        </>
                      )}
                    </Button>
                  </form>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="mx-3 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Or 1-Click Verified Owner Login
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGoogleAdminSignIn}
                    disabled={submitting || googleSubmitting}
                    className="w-full h-13 rounded-2xl border-2 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-900 font-black uppercase text-xs tracking-wider shadow-sm"
                  >
                    {googleSubmitting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 mr-2 text-blue-600" /> Continue with Owner Google Account
                      </>
                    )}
                  </Button>
                </div>
              )}

              {tab === 'setup' && (
                <form onSubmit={handleAdminSetup} className="space-y-4">
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs font-bold text-indigo-900">
                    पहली बार अपना Admin Email &amp; Password बनाने के लिए नीचे विवरण भरें। अकाउंट बनने पर आपके Gmail पर 1-टाइम वेरिफिकेशन लिंक आएगा।
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase text-slate-700">Admin Full Name *</Label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Owner Name"
                        className="h-13 pl-11 rounded-2xl border-2 border-slate-200 font-bold"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase text-slate-700">Authorized Admin Email *</Label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter authorized admin email"
                        className="h-13 pl-11 rounded-2xl border-2 border-slate-200 font-bold"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase text-slate-700">Create Strong Password *</Label>
                      <Input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="h-13 rounded-2xl border-2 border-slate-200 font-bold"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase text-slate-700">Confirm Password *</Label>
                      <Input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="h-13 rounded-2xl border-2 border-slate-200 font-bold"
                        required
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-widest shadow-xl border-b-4 border-emerald-900"
                  >
                    {submitting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4 mr-2" /> Create Admin Login Password
                      </>
                    )}
                  </Button>
                </form>
              )}

              {tab === 'forgot' && (
                <form onSubmit={handleForgotPassword} className="space-y-5">
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase text-slate-700">Registered Admin Email *</Label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter authorized admin email"
                        className="h-13 pl-11 rounded-2xl border-2 border-slate-200 font-bold"
                        required
                      />
                    </div>
                    <p className="text-[11px] font-bold text-slate-500">
                      अगर आपका अकाउंट पहले से बना है या आप नया पासवर्ड सेट करना चाहते हैं, तो अपना एडमिन ईमेल डालें — तुरंत रीसेट लिंक आपके Gmail पर आ जाएगा।
                    </p>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-14 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase text-xs tracking-widest shadow-xl border-b-4 border-amber-800"
                  >
                    {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Send Password Setup / Reset Link'}
                  </Button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
