import React, { useState } from 'react';
import { useApp, computeZoneStyle } from '../../context/AppContext';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Activity,
  Stethoscope,
  Sparkles,
  Settings,
  CreditCard,
  Wifi,
  WifiOff,
  RefreshCw,
  Sun,
  Moon,
  UserCheck,
  ShieldCheck,
  ChevronDown,
  PlusCircle,
  MapPin,
  Building2,
  Check,
  Lock,
  Crown,
  KeyRound,
  X,
  LogOut,
  GitBranch,
  Layers,
  PhoneCall,
  Wallet,
  History,
  Clock,
  Search
} from 'lucide-react';

import SyncCenterModal from '../common/SyncCenterModal';

export default function HorizontalNavbar({
  onOpenNewPatient,
  onOpenNewAppointment,
  onResetPatientFile,
  onOpenGlobalPatientSearch
}) {
  const {
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    currentUser,
    users,
    loginAsUser,
    logoutUser,
    isSuperAdmin,
    appVersion,
    versionReleases,
    formatDateTime,
    branches,
    activeBranchId,
    activeBranch,
    setActiveBranchId,
    settings,
    cardReaderStatus,
    isOnline,
    isSyncing,
    pendingSyncCount,
    triggerSmartCardRead,
    showToast
  } = useApp();

  const [isReadingCard, setIsReadingCard] = useState(false);
  const [showBranchMenu, setShowBranchMenu] = useState(false);
  const [showSimMenu, setShowSimMenu] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isUserLoginModalOpen, setIsUserLoginModalOpen] = useState(false);
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [userModalFilter, setUserModalFilter] = useState('ALL');

  const navItems = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'appointments', label: 'Calendar & Chairs', icon: Calendar, badge: 'Live' },
    { id: 'patients', label: 'Patients & CPR', icon: Users },
    { id: 'case_files', label: 'Dental & Ortho Sittings', icon: Layers, badge: 'RCT/Ortho' },
    { id: 'follow_ups', label: 'Follow-ups & Recall', icon: PhoneCall },
    { id: 'collections', label: 'Collections & Receipts', icon: Wallet },
    { id: 'doctors', label: 'Doctors', icon: Stethoscope },
    { id: 'services', label: 'Plans & Services', icon: Sparkles },
    { id: 'branches_users', label: 'Branches & Staff', icon: Building2, badge: `${branches.length} Br` },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isSuperAdmin
      ? [{ id: 'audit_versions', label: 'Audit & Versions', icon: History, badge: `v${appVersion}`, superOnly: true }]
      : [])
  ];

  // UNTOUCHED SMART CARD HARDWARE SCAN HANDLER
  const handleQuickCardRead = async (isSim = false, preset = 0, cardType = 'standard') => {
    setIsReadingCard(true);
    try {
      if (cardType === 'new_bahrain') {
        showToast('Scanning New Issue Bahrain Smart Card (Chip on Back)...', 'info', 3500);
      }
      const card = await triggerSmartCardRead(isSim, preset, cardType);
      if (!card || (!card.cpr_number && !card.full_name_en)) {
        throw new Error('No data detected on inserted card. Please check card insertion and orientation.');
      }
      onOpenNewPatient();
    } catch (err) {
      console.error('Smart card reader quick scan error:', err);
      showToast(err.message || 'Card Reading Error: Unable to read smart card. Please ensure card is inserted properly.', 'error', 7000);
    } finally {
      setIsReadingCard(false);
    }
  };

  const getRoleBadgeInfo = (role) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return { label: 'HQ Super Admin', icon: Crown, color: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800' };
      case 'BRANCH_ADMIN':
        return { label: 'Branch Admin', icon: ShieldCheck, color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800' };
      case 'DOCTOR':
        return { label: 'Doctor', icon: Stethoscope, color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800' };
      case 'RECEPTIONIST':
      default:
        return { label: 'Receptionist', icon: UserCheck, color: 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-800' };
    }
  };

  const currentRoleInfo = getRoleBadgeInfo(currentUser?.role);
  const CurrentRoleIcon = currentRoleInfo.icon;

  const filteredModalUsers = users.filter((u) => {
    if (userModalFilter === 'ALL') return true;
    if (['SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(userModalFilter)) {
      return u.role === userModalFilter;
    }
    return u.branch_id === userModalFilter;
  });

  const headerStyle = computeZoneStyle(settings, 'header');
  const menuStyle = computeZoneStyle(settings, 'menu');
  const menuSolidColor = settings.menu_bg_color || '#1C8DCD';
  const menuTextColor = settings.menu_text_color || '#FFFFFF';

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      {/* Upper Branding & Quick Actions Bar (Uses Global Saved Header Bg & Font Color) */}
      <div
        className="w-full px-3 sm:px-4 border-b border-black/10 dark:border-white/10 transition-all"
        style={headerStyle}
      >
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Clinic Brand, Version Pill & Branch Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center justify-center shrink-0 bg-white/95 rounded-lg px-1.5 py-0.5 shadow-2xs">
              <img
                src={settings.clinic_logo_url || '/logo.png'}
                alt={settings.clinic_name || 'Al Rabeeh Dental'}
                className="h-9 sm:h-10 max-h-11 w-auto max-w-[155px] object-contain"
                onError={(e) => {
                  if (e.currentTarget.src !== window.location.origin + '/logo.png' && !e.currentTarget.src.endsWith('/logo.png')) {
                    e.currentTarget.src = '/logo.png';
                  }
                }}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="font-black text-base sm:text-lg tracking-tight truncate"
                  style={{ color: headerStyle.color }}
                >
                  AL RABEEH
                </span>
                <span
                  className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase rounded-full border border-current/25"
                  style={{ color: headerStyle.color }}
                >
                  Dental & Ortho
                </span>
                <button
                  type="button"
                  onClick={() => (isSuperAdmin ? setActiveTab('audit_versions') : setIsVersionModalOpen(true))}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold transition cursor-pointer shadow-2xs"
                  style={{ background: menuStyle.background, color: menuTextColor }}
                  title="View Application Semantic Version Release Timeline"
                >
                  <GitBranch className="w-3 h-3" />
                  <span>v{appVersion}</span>
                </button>
              </div>
              <p
                className="text-[11px] opacity-80 hidden xl:block truncate"
                style={{ color: headerStyle.color }}
              >
                {settings.clinic_tagline || 'Multi-Sitting Dental & Orthodontics EMRS • Bahrain Smart Card Active'}
              </p>
            </div>

            {/* Branch Switcher Badge & Dropdown */}
            <div className="relative ml-1">
              {isSuperAdmin ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowBranchMenu(!showBranchMenu)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
                    title="Super Admin: Switch active clinic branch"
                  >
                    <div
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: activeBranch?.color || '#0a2540' }}
                    />
                    <MapPin className="w-3.5 h-3.5 text-orange-600" />
                    <span className="font-black text-xs uppercase">{activeBranch?.code || 'MNM'}</span>
                    <span className="hidden lg:inline font-semibold text-slate-600 dark:text-slate-300 max-w-[120px] truncate">
                      • {activeBranch?.name?.replace('Al Rabeeh ', '').replace('Al Rabeesh ', '')}
                    </span>
                    <ChevronDown className="w-3 h-3 text-slate-500" />
                  </button>

                  {showBranchMenu && (
                    <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 py-2 z-50">
                      <div className="px-3.5 py-1.5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-orange-500" />
                          Select Clinic Location
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700">
                          {branches.length} Branches
                        </span>
                      </div>
                      <div className="p-1 space-y-1 max-h-64 overflow-y-auto">
                        {branches.map((b) => {
                          const isSelected = b.id === activeBranchId;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                setActiveBranchId(b.id);
                                setShowBranchMenu(false);
                              }}
                              className={`w-full text-left p-2.5 rounded-xl transition flex items-start justify-between gap-2 cursor-pointer ${
                                isSelected
                                  ? 'bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-800'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <div
                                  className="w-3 h-3 rounded-full mt-0.5 shrink-0"
                                  style={{ backgroundColor: b.color || '#0a2540' }}
                                />
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-extrabold text-xs text-slate-900 dark:text-white">{b.name}</span>
                                    <span className="px-1.5 py-0.2 text-[9px] font-black uppercase rounded bg-slate-200 dark:bg-slate-700">
                                      {b.code}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 truncate max-w-[190px] mt-0.5">{b.address}</p>
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span className="font-black text-xs uppercase">{activeBranch?.code}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Action Controls: Global Patient Search, Smart Card (UNTOUCHED), Book Slot, Sync, Theme, Profile & Logout */}
          <div className="flex items-center gap-2">
            {/* Global Search Any Patient & History Lookup (Available to All Roles) */}
            {onOpenGlobalPatientSearch && (
              <button
                type="button"
                onClick={onOpenGlobalPatientSearch}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-extrabold transition cursor-pointer shadow-2xs"
                title="Search Any Clinic Patient & View Full History / Case Files (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-[#1C8DCD]" />
                <span className="hidden xl:inline">Search Patient</span>
                <span className="hidden 2xl:inline px-1.5 py-0.2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[9px] text-slate-400">
                  Ctrl+K
                </span>
              </button>
            )}

            {/* Smart Card Reader Quick Action */}
            <div className="relative">
              <div className="inline-flex rounded-xl shadow-xs">
                <button
                  type="button"
                  onClick={() => handleQuickCardRead(false)}
                  disabled={isReadingCard}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-l-xl border transition cursor-pointer ${
                    cardReaderStatus === 'CONNECTED'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                      : 'bg-[#0a2540] hover:bg-[#163a5f] text-white border-[#0a2540]'
                  }`}
                  title="Click to read National CPR Card from USB Reader"
                >
                  <CreditCard className={`w-4 h-4 ${isReadingCard ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">{isReadingCard ? 'Reading...' : 'Scan CPR'}</span>
                  {cardReaderStatus === 'CONNECTED' && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSimMenu(!showSimMenu)}
                  className="px-2 py-2 text-xs font-semibold rounded-r-xl border-y border-r border-[#0a2540] bg-[#163a5f] hover:bg-[#0a2540] text-white flex items-center justify-center cursor-pointer"
                  title="Smart Card Options & Simulator Presets"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {showSimMenu && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 py-2 z-50 text-xs">
                  <div className="px-3.5 py-1.5 font-extrabold text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                    <span>Physical Smart Card Intake</span>
                    <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 text-[9px] font-bold">USB Hardware</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setShowSimMenu(false); handleQuickCardRead(false, 0, 'standard'); }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/60 flex items-start gap-2.5 border-b border-slate-100 dark:border-slate-700 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-white block">Standard CPR Card</span>
                      <span className="text-[11px] text-slate-500">Regular Bahrain National ID (Chip on Front)</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowSimMenu(false); handleQuickCardRead(false, 0, 'new_bahrain'); }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 flex items-start gap-2.5 border-b border-slate-100 dark:border-slate-700 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-white block">New Bahrain Smart Card</span>
                      <span className="text-[11px] text-amber-700 dark:text-amber-300">New Issue Bahrain ID (Chip on Back)</span>
                    </div>
                  </button>
                  <div className="px-3.5 py-1.5 font-bold text-[10px] uppercase tracking-wider text-slate-400">
                    Simulator Fallback Presets
                  </div>
                  {[
                    { name: 'Abdulla Al-Doseri (Bahraini)', sub: 'CPR: 910814992 • Muharraq', idx: 0 },
                    { name: 'Maryam Al-Ghatam (Bahraini)', sub: 'CPR: 870422119 • Seef', idx: 1 },
                    { name: 'Vikram S. Pillai (Indian)', sub: 'CPR: 940608553 • Adliya', idx: 2 }
                  ].map((sim) => (
                    <button
                      key={sim.idx}
                      type="button"
                      onClick={() => { setShowSimMenu(false); handleQuickCardRead(true, sim.idx); }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 flex flex-col cursor-pointer"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-200">{sim.name}</span>
                      <span className="text-[11px] text-slate-500">{sim.sub}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Book Appointment (Navigates to Calendar & Chairs and opens Book Slot modal from ANY page) */}
            <button
              type="button"
              onClick={onOpenNewAppointment}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-xl bg-orange-600 hover:bg-orange-500 text-white shadow-xs transition cursor-pointer"
              title="Open Calendar & Book Chair Slot"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden lg:inline">Book Slot</span>
            </button>

            {/* Offline / Online Sync Badge */}
            <button
              onClick={() => setIsSyncModalOpen(true)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                isOnline
                  ? 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300'
              }`}
              title="Open Live Sync Center & Queue Inspector"
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5 text-emerald-500" /> : <WifiOff className="w-3.5 h-3.5 text-amber-500 animate-pulse" />}
              {pendingSyncCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-bold bg-orange-600 text-white rounded-full">
                  {pendingSyncCount}
                </span>
              )}
              <RefreshCw className={`w-3 h-3 text-slate-400 ${isSyncing ? 'animate-spin text-orange-500' : ''}`} />
            </button>

            {/* Theme Toggle */}
            <button
              onClick={() => toggleTheme()}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
              title="Switch Light / Dark Mode"
            >
              {theme === 'light' ? <Moon className="w-4 h-4 text-[#0a2540]" /> : <Sun className="w-4 h-4 text-amber-400" />}
            </button>

            {/* Authenticated User Badge */}
            <button
              type="button"
              onClick={() => setIsUserLoginModalOpen(true)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer"
              title="Session Details / Switch Staff Account"
            >
              <CurrentRoleIcon className="w-3.5 h-3.5 text-orange-600" />
              <div className="hidden md:flex flex-col text-left leading-none">
                <span className="truncate max-w-[110px] font-extrabold text-[11px]">
                  {currentUser?.full_name?.split(' ')[0] || 'Staff'}
                </span>
                <span className="text-[9px] text-slate-500 font-semibold mt-0.5">
                  {currentRoleInfo.label}
                </span>
              </div>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {/* Sign Out Button */}
            <button
              type="button"
              onClick={logoutUser}
              className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 transition cursor-pointer"
              title="Sign Out & Lock Workstation"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Primary Navigation Menu Bar (Uses Global Saved Solid/Gradient Menu Bg & Font Color Across All Locations) */}
      <div
        className="w-full border-b border-black/15 px-3 sm:px-4 py-1.5 shadow-xs transition-all"
        style={menuStyle}
      >
        <nav
          onWheel={(e) => {
            const el = e.currentTarget;
            if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              el.scrollLeft += e.deltaY;
            }
          }}
          className="flex items-center space-x-1.5 overflow-x-auto pb-1 scroll-smooth"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={(e) => {
                  if ((item.id === 'patients' || item.id === 'case_files') && onResetPatientFile) {
                    onResetPatientFile();
                  }
                  setActiveTab(item.id);
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                }}
                style={
                  isActive
                    ? { backgroundColor: menuTextColor, color: menuSolidColor }
                    : { color: menuTextColor }
                }
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'shadow-md'
                    : item.superOnly
                      ? 'bg-amber-400/25 border border-amber-200/60 hover:bg-amber-400/35'
                      : 'hover:bg-white/20'
                }`}
              >
                <Icon
                  className="w-3.5 h-3.5"
                  style={{ color: isActive ? menuSolidColor : menuTextColor }}
                />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    style={
                      isActive
                        ? { backgroundColor: menuSolidColor, color: menuTextColor }
                        : { backgroundColor: 'rgba(255,255,255,0.22)', color: menuTextColor }
                    }
                    className="text-[9px] px-1.5 py-0.5 rounded-full font-black uppercase"
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* SESSION & STAFF SWITCHER MODAL */}
      {isUserLoginModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/50 text-orange-600 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    Active Staff Session & Role Switcher
                  </h3>
                  <p className="text-xs text-slate-500">
                    Signed in as <strong>{currentUser?.full_name}</strong> (@{currentUser?.username}) • Every switch is Audit Logged
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setIsUserLoginModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {isSuperAdmin ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
                  {[
                    { id: 'ALL', label: `All Staff (${users.length})` },
                    { id: 'SUPER_ADMIN', label: '👑 Super Admin' },
                    { id: 'BRANCH_ADMIN', label: '🏢 Branch Admins' },
                    { id: 'DOCTOR', label: '🩺 Doctors' },
                    { id: 'RECEPTIONIST', label: '📋 Receptionists' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserModalFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                        userModalFilter === f.id ? 'bg-[#0a2540] text-white' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto">
                  {filteredModalUsers.map((u) => {
                    const isSelected = u.id === currentUser?.id;
                    const roleBadge = getRoleBadgeInfo(u.role);
                    const RoleIcon = roleBadge.icon;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          loginAsUser(u.id);
                          setIsUserLoginModalOpen(false);
                        }}
                        className={`text-left p-3 rounded-2xl border transition flex items-start justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-500'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-orange-400'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center shrink-0">
                            <RoleIcon className="w-4 h-4 text-orange-600" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-xs text-slate-900 dark:text-white truncate">{u.full_name}</div>
                            <span className="text-[10px] text-slate-500 font-mono block">@{u.username}</span>
                            <span className={`inline-block mt-1 px-2 py-0.5 text-[9px] font-bold rounded border ${roleBadge.color}`}>
                              {roleBadge.label}
                            </span>
                          </div>
                        </div>
                        {isSelected && (
                          <span className="px-2 py-0.5 bg-orange-600 text-white text-[9px] font-black uppercase rounded-full shrink-0">
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                <div><strong>Staff Name:</strong> {currentUser?.full_name}</div>
                <div><strong>Username:</strong> @{currentUser?.username}</div>
                <div><strong>Role:</strong> {currentRoleInfo.label}</div>
                <div><strong>Assigned Branch:</strong> {activeBranch?.name}</div>
                <p className="text-slate-500 pt-1">
                  To sign in as another staff member or Super Admin, click <strong>Sign Out & Return to Login Screen</strong> below.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsUserLoginModalOpen(false);
                  logoutUser();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out & Return to Login Screen</span>
              </button>
              <button
                type="button"
                onClick={() => setIsUserLoginModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* READ-ONLY VERSION TIMELINE MODAL FOR NON-SUPERADMIN STAFF */}
      {isVersionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-orange-500" />
                  Application Version Release Timeline (Active: v{appVersion})
                </h3>
                <p className="text-xs text-slate-500">Semantic Versioning: Major . Minor . Bug Fix</p>
              </div>
              <button onClick={() => setIsVersionModalOpen(false)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="space-y-3">
              {versionReleases.map((rel) => (
                <div key={rel.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#0a2540] text-white font-mono text-xs font-black">
                      v{rel.version} ({rel.release_type})
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-orange-500" />
                      {formatDateTime(rel.released_at)}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white mt-1.5">{rel.title}</div>
                  <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {(rel.changes || []).map((c, i) => (
                      <li key={i}>• [{c.type}] {c.text}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sync Center & Queue Inspector Modal */}
      <SyncCenterModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
      />
    </header>
  );
}
