import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  Stethoscope,
  Crown,
  UserCheck,
  Building2,
  GitBranch,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Activity,
  ArrowRight,
  Sparkles,
  Clock,
  Sun,
  Moon
} from 'lucide-react';

export default function LoginScreen() {
  const {
    loginWithCredentials,
    showToast,
    users = [],
    appVersion,
    versionReleases,
    settings,
    branches,
    isOnline,
    cardReaderStatus,
    theme,
    toggleTheme
  } = useApp();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const latestRelease = versionReleases?.[0];

  const activeDoctorUsers = (users || []).filter((u) => u.role === 'DOCTOR' && u.is_active !== false);
  const dentalDemoDoc =
    activeDoctorUsers.find((u) => u.username === 'dr_salman') ||
    activeDoctorUsers.find((u) => /salman/i.test(u.full_name || '')) ||
    activeDoctorUsers[0];
  const orthoDemoDoc =
    activeDoctorUsers.find((u) => u.username === 'dr_sarah') ||
    activeDoctorUsers.find((u) => /sarah|ortho/i.test(u.full_name || '')) ||
    activeDoctorUsers.find((u) => u.id !== dentalDemoDoc?.id);

  const quickCredentials = [
    {
      label: 'HQ Super Admin',
      sub: 'Full System + Audit Logs & Version Timeline',
      user: 'superadmin',
      pass: 'admin123',
      icon: Crown,
      badgeColor: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
    },
    {
      label: 'Dental / RCT Doctor',
      sub: `${dentalDemoDoc?.full_name || 'Dr. Salman'} — Multi-Sitting RCT & Case Files`,
      user: dentalDemoDoc?.username || 'dr_salman',
      pass: dentalDemoDoc?.password_hash || 'doc123',
      icon: Stethoscope,
      badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
    },
    {
      label: 'Orthodontist',
      sub: `${orthoDemoDoc?.full_name || 'Dr. Sarah'} — 12-Sitting Braces & Aligners`,
      user: orthoDemoDoc?.username || 'dr_sarah',
      pass: orthoDemoDoc?.password_hash || 'doc123',
      icon: Sparkles,
      badgeColor: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30'
    },
    {
      label: 'Front Desk Reception',
      sub: 'Ali — Smart CPR, Calendar, Follow-ups & Collections',
      user: 'reception_manama',
      pass: 'rec123',
      icon: UserCheck,
      badgeColor: 'bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30'
    },
    {
      label: 'Branch Admin',
      sub: 'Fatima — Branch Operations & Staff Approvals',
      user: 'admin_manama',
      pass: 'admin123',
      icon: Building2,
      badgeColor: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30'
    }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!username.trim() || !password.trim()) {
      const msg = 'Please enter both your corporate username and password.';
      setErrorMsg(msg);
      if (showToast) showToast(msg, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await loginWithCredentials(username, password, rememberMe);
      if (!res.ok) {
        const msg = res.error || 'Authentication failed.';
        setErrorMsg(msg);
        if (showToast) showToast(msg, 'error');
      }
    } catch (err) {
      const msg = err.message || 'Unexpected sign-in error.';
      setErrorMsg(msg);
      if (showToast) showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickFill = (item) => {
    setUsername(item.user);
    setPassword(item.pass);
    setErrorMsg('');
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col lg:flex-row relative overflow-hidden transition-colors duration-200">
      {/* Subtle Light/Dark Architectural Accents */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#1C8DCD]/10 dark:bg-[#1C8DCD]/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-0 w-[500px] h-[500px] rounded-full bg-orange-500/10 dark:bg-orange-600/10 blur-3xl" />

      {/* LEFT PANEL: AL RABEEH LIGHT-FIRST CLINICAL BRANDING & VERSION STATUS */}
      <div className="lg:w-[54%] bg-white dark:bg-slate-900 p-7 sm:p-10 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 relative z-10 shadow-xs">
        <div>
          {/* Top Brand, Version & Theme Switcher Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3.5">
              <div className="bg-white rounded-xl px-3 py-2 border border-slate-200 dark:border-slate-700 shadow-xs">
                <img
                  src={settings.clinic_logo_url || '/logo.png'}
                  alt="Al Rabeeh Dental Center"
                  className="h-11 w-auto object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
              <div>
                <h1 className="font-black text-xl sm:text-2xl tracking-tight text-[#1C8DCD]">
                  AL RABEEH
                </h1>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Group of Medicals • Dental & Orthodontics
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-bold bg-[#1C8DCD]/10 text-[#1C8DCD] dark:bg-[#1C8DCD]/20 dark:text-sky-300 border border-[#1C8DCD]/25">
                <GitBranch className="w-3.5 h-3.5" />
                v{appVersion}
              </span>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
              }`}>
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                {isOnline ? 'Cloud Sync Active' : 'Offline SQLite/IDB'}
              </span>
            </div>
          </div>

          {/* Main Clinical Headline */}
          <div className="mt-8 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#1C8DCD]/10 border border-[#1C8DCD]/25 text-[11px] font-extrabold uppercase tracking-widest text-[#1C8DCD] dark:text-sky-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Enterprise Medical Records System (EMRS) • Phase 1
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight text-slate-900 dark:text-white">
              Unified Dental & Orthodontic <span className="text-[#1C8DCD]">Multi-Sitting</span> Clinical Suite
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              Engineered for Al Rabeeh’s multi-branch network across the Kingdom of Bahrain. Manage Doctor Case Files, Suggested & Approved Treatment Plans, Multi-Sitting Root Canal & Orthodontic progressions, Patient Follow-ups, Collections, and Super Admin Audit Trails.
            </p>
          </div>

          {/* Core Active Modules Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-8">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-[#1C8DCD] dark:text-sky-400 font-extrabold text-xs uppercase tracking-wider mb-1">
                <Stethoscope className="w-4 h-4" />
                Dental & Ortho Multi-Sitting
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Doctor Case Files with 32-Tooth FDI Charting, Suggested → Approved Treatment Plans, and step-by-step Sitting Logs (e.g. 3–4 RCT sittings, 12–24 Ortho sittings).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-extrabold text-xs uppercase tracking-wider mb-1">
                <Activity className="w-4 h-4" />
                Follow-ups & Plan Collections
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Automated next-sitting recall queues, call outcomes, and 3-decimal BHD installment & balance collections linked directly to approved plans.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400 font-extrabold text-xs uppercase tracking-wider mb-1">
                <CreditCard className="w-4 h-4" />
                Bahrain Smart CPR Verified
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                1-click National ID hardware bridge ({cardReaderStatus === 'CONNECTED' ? 'USB Reader Connected' : 'Bridge Standby'}) supporting both front-chip & new back-chip Bahrain CPR cards.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-extrabold text-xs uppercase tracking-wider mb-1">
                <Crown className="w-4 h-4" />
                Immutable Audit & SemVer
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Every Create, Edit/Update (Before/After diff), Delete, and Login is logged for Super Admin alongside the v{appVersion} Release Timeline.
              </p>
            </div>
          </div>
        </div>

        {/* Footer Release Metadata & Phase 2 Roadmap Note */}
        <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[#1C8DCD]" />
            <span>
              Active Release: <strong className="text-slate-900 dark:text-white font-mono">v{appVersion}</strong>
              {latestRelease?.released_at ? ` • Stamp: ${new Date(latestRelease.released_at).toLocaleDateString('en-GB')}` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold border border-slate-200 dark:border-slate-700">
              {branches.length || 6} Bahrain Branches
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-500/20 dark:text-purple-200 dark:border-purple-400/30 text-[11px] font-semibold">
              Derma Module: Phase 2
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT PANEL: STAFF AUTHENTICATION CONSOLE (LIGHT DEFAULT + OPTIONAL DARK MODE SWITCH) */}
      <div className="lg:w-[46%] flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-slate-100/70 dark:bg-slate-950 relative z-10">
        <div className="w-full max-w-md space-y-5">
          {/* Top-Right Theme Toggle Pill on Login Screen */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => toggleTheme()}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs hover:border-[#1C8DCD] transition cursor-pointer"
              title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#1C8DCD]" />
                  <span>Switch to Dark Mode</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Switch to Light Mode</span>
                </>
              )}
            </button>
          </div>

          {/* Login Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl shadow-slate-200/70 dark:shadow-black/40">
            <div className="flex items-center gap-3 mb-6">
              <div
                style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
                className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-md"
              >
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Staff Clinical Sign-In</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Authorized Reception, Doctor, Branch Admin & Super Admin Portal
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Staff Username or Corporate Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. superadmin, dr_salman, dr_sarah, reception_manama"
                    autoComplete="username"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-[#1C8DCD] focus:ring-2 focus:ring-[#1C8DCD]/20 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter staff password"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-[#1C8DCD] focus:ring-2 focus:ring-[#1C8DCD]/20 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    title={showPassword ? 'Hide Password' : 'Show Password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none font-medium">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-[#1C8DCD] focus:ring-[#1C8DCD]"
                  />
                  <span>Keep workstation signed in</span>
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  NHRA Audit Logged
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
                className="w-full py-3 px-4 rounded-xl hover:opacity-95 font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <span>{isSubmitting ? 'Verifying Credentials...' : 'Sign In to Al Rabeeh EMRS'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Quick Role Credentials Helper Panel */}
          <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick Staff Role Access (Click to Fill)
              </span>
              <span className="text-[10px] font-mono font-bold text-[#1C8DCD]">RBAC Ready</span>
            </div>

            <div className="space-y-1.5">
              {quickCredentials.map((cred) => {
                const Icon = cred.icon;
                const isSelected = username === cred.user;
                return (
                  <button
                    key={cred.user}
                    type="button"
                    onClick={() => handleQuickFill(cred)}
                    className={`w-full text-left p-2.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#1C8DCD]/10 border-[#1C8DCD] text-slate-900 dark:text-white'
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-[#1C8DCD]/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${cred.badgeColor}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{cred.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{cred.sub}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      <div className="text-slate-800 dark:text-slate-200 font-bold">@{cred.user}</div>
                      <div>pw: {cred.pass}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
            Powered by <strong className="text-slate-700 dark:text-slate-200">SaNDS Lab Middle East W.L.L</strong> • Al Rabeeh EMRS v{appVersion}
          </p>
        </div>
      </div>
    </div>
  );
}
