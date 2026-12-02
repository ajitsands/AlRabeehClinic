import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  db,
  initializeDatabase,
  seedFreshMultiBranchData,
  CURRENT_APP_VERSION,
  deriveDoctorUsername,
  ALL_WEEK_DAYS,
  DEFAULT_SHIFT_TEMPLATES,
  DEFAULT_DOCTOR_SCHEDULES,
  DEFAULT_STAFF_SCHEDULES,
  setAuditActorContext,
  recordSystemAuditLog
} from '../db/indexedDB';
import { smartCardService } from '../services/smartCardReader';
import { syncEngine } from '../services/syncEngine';

export { ALL_WEEK_DAYS, DEFAULT_SHIFT_TEMPLATES, DEFAULT_DOCTOR_SCHEDULES, DEFAULT_STAFF_SCHEDULES };

export const WEEKDAY_META = [
  { key: 'SAT', short: 'Sat', label: 'Saturday' },
  { key: 'SUN', short: 'Sun', label: 'Sunday' },
  { key: 'MON', short: 'Mon', label: 'Monday' },
  { key: 'TUE', short: 'Tue', label: 'Tuesday' },
  { key: 'WED', short: 'Wed', label: 'Wednesday' },
  { key: 'THU', short: 'Thu', label: 'Thursday' },
  { key: 'FRI', short: 'Fri', label: 'Friday' }
];

// Convert "HH:MM" (24h) to minutes since midnight
export function timeToMinutes(timeStr = '09:00') {
  if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return 540;
  const [h, m] = timeStr.split(':').map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

// Convert "HH:MM" (24h) to friendly "7:00 AM" / "2:00 PM"
export function formatTime12h(timeStr = '09:00') {
  if (!timeStr || !timeStr.includes(':')) return timeStr || '';
  const [hRaw, mRaw] = timeStr.split(':').map(Number);
  if (!Number.isFinite(hRaw)) return timeStr;
  const period = hRaw >= 12 ? 'PM' : 'AM';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  const mPad = String(Number.isFinite(mRaw) ? mRaw : 0).padStart(2, '0');
  return `${h12}:${mPad} ${period}`;
}

// Get weekday code ('SUN'..'SAT') safely from 'YYYY-MM-DD' without timezone drift
export function getWeekdayCodeFromDate(dateStr) {
  if (!dateStr) return 'MON';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    const map = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    return map[d.getDay()] || 'MON';
  }
  const fallback = new Date(dateStr);
  const map = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  return map[fallback.getDay()] || 'MON';
}

// Resolve a doctor's active shift & schedule configuration
export function resolveDoctorSchedule(doctor, settings = {}) {
  if (!doctor) {
    return {
      shift_id: 'shift-fullday',
      shift_label: 'Clinic Hours',
      shift_color: '#0284C7',
      start_time: settings?.clinic_open_time || '07:00',
      end_time: settings?.clinic_close_time || '20:00',
      working_days: [...ALL_WEEK_DAYS],
      custom_break_enabled: false,
      custom_break_start: '13:00',
      custom_break_end: '14:00',
      blocked_dates: [],
      is_schedule_active: true
    };
  }

  const templates = Array.isArray(settings?.shift_templates) && settings.shift_templates.length > 0
    ? settings.shift_templates
    : DEFAULT_SHIFT_TEMPLATES;
  const schedMap = settings?.doctor_schedules || {};
  const savedSched = schedMap[doctor.id] || {};

  const shiftId = savedSched.shift_id || doctor.shift_id || 'CUSTOM';
  const matchedTpl = templates.find((t) => t.id === shiftId) || null;

  const startTime = savedSched.start_time || matchedTpl?.start_time || doctor.start_time || settings?.clinic_open_time || '07:00';
  const endTime = savedSched.end_time || matchedTpl?.end_time || doctor.end_time || settings?.clinic_close_time || '20:00';
  const shiftLabel = matchedTpl?.short_label || matchedTpl?.name || savedSched.shift_label || `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
  const shiftColor = matchedTpl?.color || doctor.color_tag || '#0284C7';
  const workingDays = Array.isArray(savedSched.working_days)
    ? savedSched.working_days
    : (Array.isArray(doctor.working_days) ? doctor.working_days : [...ALL_WEEK_DAYS]);
  const blockedDates = Array.isArray(savedSched.blocked_dates)
    ? savedSched.blocked_dates
    : (Array.isArray(doctor.blocked_dates) ? doctor.blocked_dates : []);

  return {
    doctor_id: doctor.id,
    shift_id: shiftId,
    shift_label: shiftLabel,
    shift_color: shiftColor,
    start_time: startTime,
    end_time: endTime,
    working_days: workingDays,
    custom_break_enabled: Boolean(savedSched.custom_break_enabled),
    custom_break_start: savedSched.custom_break_start || '13:00',
    custom_break_end: savedSched.custom_break_end || '14:00',
    blocked_dates: blockedDates,
    is_schedule_active: savedSched.is_schedule_active !== false
  };
}

// Compute effective calendar open/close bounds so early (7 AM) & evening (8 PM) doctor shifts are always visible
export function getEffectiveCalendarBounds(settings = {}, doctors = []) {
  let minMins = timeToMinutes(settings?.clinic_open_time || '07:00');
  let maxMins = timeToMinutes(settings?.clinic_close_time || '20:00');

  if (Array.isArray(doctors)) {
    doctors.forEach((doc) => {
      if (!doc || doc.is_active === false) return;
      const sched = resolveDoctorSchedule(doc, settings);
      const sMins = timeToMinutes(sched.start_time);
      const eMins = timeToMinutes(sched.end_time);
      if (sMins < minMins) minMins = sMins;
      if (eMins > maxMins) maxMins = eMins;
    });
  }

  const fmt = (mins) => {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  return {
    openTime: fmt(minMins),
    closeTime: fmt(maxMins)
  };
}

// Strict check whether a specific (doctor, dateStr, timeSlot) is blocked for booking by ANY user
export function getDoctorSlotBlockStatus(doctor, dateStr, timeSlot, settings = {}) {
  // 1. Global Clinic Break check
  if (isSlotInBreak(timeSlot, settings)) {
    return {
      blocked: true,
      code: 'CLINIC_BREAK',
      shortLabel: settings?.break_label || 'Clinic Break',
      reason: `Clinic is on ${settings?.break_label || 'Break'} (${formatTime12h(settings?.break_start_time)} – ${formatTime12h(settings?.break_end_time)}). Bookings are blocked.`
    };
  }

  if (!doctor) {
    return { blocked: false, code: 'OPEN', shortLabel: 'Available', reason: '' };
  }

  if (doctor.is_active === false) {
    return {
      blocked: true,
      code: 'DOCTOR_INACTIVE',
      shortLabel: 'Doctor Inactive',
      reason: `${doctor.name} is marked inactive and cannot accept appointments.`
    };
  }

  const sched = resolveDoctorSchedule(doctor, settings);
  if (!sched.is_schedule_active) {
    return { blocked: false, code: 'OPEN', shortLabel: 'Available', reason: '', schedule: sched };
  }

  // 2. Specific Leave / Blocked Date check
  if (dateStr && sched.blocked_dates.includes(dateStr)) {
    return {
      blocked: true,
      code: 'DOCTOR_LEAVE',
      shortLabel: 'Doctor On Leave / Blocked Date',
      reason: `${doctor.name} is unavailable on ${dateStr} (Blocked Date / Leave). Bookings are locked for all users.`,
      schedule: sched
    };
  }

  // 3. Weekly Off-Day check
  const weekday = getWeekdayCodeFromDate(dateStr);
  if (dateStr && !sched.working_days.includes(weekday)) {
    const dayObj = WEEKDAY_META.find((w) => w.key === weekday);
    return {
      blocked: true,
      code: 'OFF_DAY',
      shortLabel: `Weekly Off-Day (${dayObj?.short || weekday})`,
      reason: `${doctor.name} is not scheduled on ${dayObj?.label || weekday}s. Calendar is blocked.`,
      schedule: sched
    };
  }

  // 4. Doctor Shift Start / End Boundary check (e.g. 07:00–14:00 Morning or 14:00–20:00 Evening)
  const slotMins = timeToMinutes(timeSlot);
  const startMins = timeToMinutes(sched.start_time);
  const endMins = timeToMinutes(sched.end_time);

  if (slotMins < startMins || slotMins >= endMins) {
    const beforeOrAfter = slotMins < startMins ? 'Before Shift' : 'Shift Ended';
    return {
      blocked: true,
      code: 'OUTSIDE_SHIFT',
      shortLabel: `Off-Shift (${beforeOrAfter})`,
      shiftWindowText: `${formatTime12h(sched.start_time)} – ${formatTime12h(sched.end_time)}`,
      reason: `Blocked: ${doctor.name} works ${sched.shift_label} (${formatTime12h(sched.start_time)} – ${formatTime12h(sched.end_time)}). Time ${formatTime12h(timeSlot)} is outside shift hours and cannot be booked by any user.`,
      schedule: sched
    };
  }

  // 5. Doctor-specific Personal Break check
  if (sched.custom_break_enabled && sched.custom_break_start && sched.custom_break_end) {
    const bStart = timeToMinutes(sched.custom_break_start);
    const bEnd = timeToMinutes(sched.custom_break_end);
    if (slotMins >= bStart && slotMins < bEnd) {
      return {
        blocked: true,
        code: 'DOCTOR_BREAK',
        shortLabel: 'Doctor Shift Break',
        reason: `Blocked: ${doctor.name} has a scheduled shift break (${formatTime12h(sched.custom_break_start)} – ${formatTime12h(sched.custom_break_end)}).`,
        schedule: sched
      };
    }
  }

  return {
    blocked: false,
    code: 'OPEN',
    shortLabel: 'Available',
    reason: '',
    schedule: sched
  };
}

// Validate a multi-slot appointment range so spanned slots cannot spill past a doctor's shift end or into a break
export function validateDoctorBookingRange(doctor, dateStr, startTime, slotCount = 1, timeSlots = [], settings = {}) {
  const count = Math.max(1, Number(slotCount) || 1);
  const intervalMins = Number(settings?.slot_interval_mins) || 30;
  const startIdx = timeSlots.indexOf(startTime);

  for (let i = 0; i < count; i++) {
    let checkTime = timeSlots[startIdx + i];
    if (!checkTime || startIdx === -1) {
      const totalMins = timeToMinutes(startTime) + i * intervalMins;
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      checkTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    const status = getDoctorSlotBlockStatus(doctor, dateStr, checkTime, settings);
    if (status.blocked) {
      return status;
    }
  }

  return { blocked: false, code: 'OPEN', reason: '' };
}

// Gulf & International Regional Presets for Branches
export const BRANCH_REGIONAL_PRESETS = [
  { country: 'Bahrain', flag: '🇧🇭', code: 'BHD', symbol: 'BD', decimals: 3, timezone: 'Asia/Bahrain', dateFormat: 'DD/MM/YYYY', phonePrefix: '+973' },
  { country: 'Kuwait', flag: '🇰🇼', code: 'KWD', symbol: 'KD', decimals: 3, timezone: 'Asia/Kuwait', dateFormat: 'DD/MM/YYYY', phonePrefix: '+965' },
  { country: 'Saudi Arabia', flag: '🇸🇦', code: 'SAR', symbol: 'SAR', decimals: 2, timezone: 'Asia/Riyadh', dateFormat: 'DD/MM/YYYY', phonePrefix: '+966' },
  { country: 'UAE', flag: '🇦🇪', code: 'AED', symbol: 'AED', decimals: 2, timezone: 'Asia/Dubai', dateFormat: 'DD/MM/YYYY', phonePrefix: '+971' },
  { country: 'Qatar', flag: '🇶🇦', code: 'QAR', symbol: 'QR', decimals: 2, timezone: 'Asia/Qatar', dateFormat: 'DD/MM/YYYY', phonePrefix: '+974' },
  { country: 'Oman', flag: '🇴🇲', code: 'OMR', symbol: 'OMR', decimals: 3, timezone: 'Asia/Muscat', dateFormat: 'DD/MM/YYYY', phonePrefix: '+968' },
  { country: 'India', flag: '🇮🇳', code: 'INR', symbol: '₹', decimals: 2, timezone: 'Asia/Kolkata', dateFormat: 'DD/MM/YYYY', phonePrefix: '+91' },
  { country: 'International', flag: '🌐', code: 'USD', symbol: '$', decimals: 2, timezone: 'UTC', dateFormat: 'YYYY-MM-DD', phonePrefix: '+1' }
];

// Helper to generate dynamic clinic time slots
export function generateClinicTimeSlots(openTime = '09:00', closeTime = '17:30', intervalMins = 30) {
  const slots = [];
  const [openH, openM] = (openTime || '09:00').split(':').map(Number);
  const [closeH, closeM] = (closeTime || '17:30').split(':').map(Number);

  let currentTotalMins = openH * 60 + openM;
  const closeTotalMins = closeH * 60 + closeM;

  while (currentTotalMins < closeTotalMins) {
    const h = Math.floor(currentTotalMins / 60);
    const m = currentTotalMins % 60;
    const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    slots.push(timeStr);
    currentTotalMins += Number(intervalMins) || 30;
  }

  return slots.length > 0
    ? slots
    : ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00'];
}

// Helper to check if a slot falls within break time
export function isSlotInBreak(timeSlot, settings) {
  if (!settings?.break_enabled || !settings?.break_start_time || !settings?.break_end_time) {
    return false;
  }
  const [sH, sM] = timeSlot.split(':').map(Number);
  const slotMins = sH * 60 + sM;

  const [bStartH, bStartM] = settings.break_start_time.split(':').map(Number);
  const breakStartMins = bStartH * 60 + bStartM;

  const [bEndH, bEndM] = settings.break_end_time.split(':').map(Number);
  const breakEndMins = bEndH * 60 + bEndM;

  return slotMins >= breakStartMins && slotMins < breakEndMins;
}

// Resolve the matching db.doctors record for a logged-in DOCTOR user
export function resolveDoctorRecordForUser(user, doctorsList = []) {
  if (!user || !Array.isArray(doctorsList) || doctorsList.length === 0) return null;
  if (user.doctor_id) {
    const byExplicit = doctorsList.find((d) => d.id === user.doctor_id);
    if (byExplicit) return byExplicit;
  }
  const byId = doctorsList.find(
    (d) =>
      d.id === user.id ||
      d.id === String(user.id || '').replace(/^usr-/, 'doc-') ||
      d.id === String(user.id || '').replace(/^user-/, 'doc-')
  );
  if (byId) return byId;

  if (user.email) {
    const byEmail = doctorsList.find((d) => d.email && d.email.toLowerCase() === user.email.toLowerCase());
    if (byEmail) return byEmail;
  }

  const cleanUserFull = String(user.full_name || '').toLowerCase().trim();
  if (cleanUserFull) {
    const byName = doctorsList.find((d) => String(d.name || '').toLowerCase().trim() === cleanUserFull);
    if (byName) return byName;
  }
  return null;
}

export const DEFAULT_BRAND_COLORS = {
  menu_bg_mode: 'solid', // 'solid' | 'gradient'
  menu_bg_color: '#1C8DCD',
  menu_bg_color_end: '#0A2540',
  menu_gradient_dir: '135deg',
  menu_text_color: '#FFFFFF',

  header_bg_mode: 'solid', // 'solid' | 'gradient'
  header_bg_color: '#FFFFFF',
  header_bg_color_end: '#F0F9FF',
  header_gradient_dir: '90deg',
  header_text_color: '#0F172A',

  footer_bg_mode: 'solid', // 'solid' | 'gradient'
  footer_bg_color: '#FFFFFF',
  footer_bg_color_end: '#F8FAFC',
  footer_gradient_dir: '90deg',
  footer_text_color: '#475569'
};

export function computeZoneStyle(settings = {}, zone = 'menu') {
  const s = { ...DEFAULT_BRAND_COLORS, ...(settings || {}) };
  if (zone === 'header') {
    const bg = s.header_bg_mode === 'gradient'
      ? `linear-gradient(${s.header_gradient_dir || '90deg'}, ${s.header_bg_color}, ${s.header_bg_color_end})`
      : s.header_bg_color;
    return { background: bg, color: s.header_text_color };
  }
  if (zone === 'footer') {
    const bg = s.footer_bg_mode === 'gradient'
      ? `linear-gradient(${s.footer_gradient_dir || '90deg'}, ${s.footer_bg_color}, ${s.footer_bg_color_end})`
      : s.footer_bg_color;
    return { background: bg, color: s.footer_text_color };
  }
  const bg = s.menu_bg_mode === 'gradient'
    ? `linear-gradient(${s.menu_gradient_dir || '135deg'}, ${s.menu_bg_color}, ${s.menu_bg_color_end})`
    : s.menu_bg_color;
  return { background: bg, color: s.menu_text_color };
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [theme, setTheme] = useState('light');

  // Authentication & Session State
  const [isAuthInitializing, setIsAuthInitializing] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Version Control State (Semantic Versioning: Major.Minor.Patch)
  const [appVersion, setAppVersion] = useState(CURRENT_APP_VERSION);
  const [versionReleases, setVersionReleases] = useState([]);

  // Users & Role State
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);

  // Multi-Branch State
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchIdState] = useState(
    localStorage.getItem('clinic_active_branch') || 'branch-mnm'
  );

  // Computed helper: Is current user Super Admin
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  // Active User Role for backwards compatibility
  const activeUserRole = currentUser?.role || 'RECEPTIONIST';
  const setActiveUserRole = (role) => {
    setCurrentUser((prev) => (prev ? { ...prev, role } : prev));
  };

  // Settings state with Operating Hours and Break Time
  const [settings, setSettings] = useState({
    clinic_name: 'Al Rabeeh Dental & Orthodontic Center',
    clinic_tagline: 'Dental & Orthodontics Multi-Sitting EMRS • Bahrain Smart CPR Enabled',
    clinic_logo_url: '/logo.png',
    default_branch_id: 'branch-mnm',
    app_version: CURRENT_APP_VERSION,
    theme: 'light',
    timezone: 'Asia/Bahrain',
    date_format: 'DD/MM/YYYY',
    currency_code: 'BHD',
    currency_symbol: 'BD',
    currency_decimals: 3,
    clinic_open_time: '07:00',
    clinic_close_time: '20:00',
    slot_interval_mins: 30,
    break_enabled: true,
    break_start_time: '13:00',
    break_end_time: '14:00',
    break_label: 'Lunch & Sanitization Break',
    shift_templates: DEFAULT_SHIFT_TEMPLATES,
    doctor_schedules: DEFAULT_DOCTOR_SCHEDULES,
    staff_schedules: DEFAULT_STAFF_SCHEDULES,
    reader_ws_url: 'ws://localhost:5060/SCardRead',
    reader_rest_url: 'http://localhost:5050/api/operation/ReadCard',
    clinic_phone: '+973 1722 3344',
    clinic_address: 'Hamad Town / Manama HQ, Kingdom of Bahrain',
    ...DEFAULT_BRAND_COLORS
  });

  // Synchronize Global Menu, Header & Footer CSS Variables across entire DOM
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const menuStyle = computeZoneStyle(settings, 'menu');
    const headerStyle = computeZoneStyle(settings, 'header');
    const footerStyle = computeZoneStyle(settings, 'footer');

    root.style.setProperty('--brand-menu-bg', menuStyle.background);
    root.style.setProperty('--brand-menu-solid', settings.menu_bg_color || '#1C8DCD');
    root.style.setProperty('--brand-menu-end', settings.menu_bg_color_end || '#0A2540');
    root.style.setProperty('--brand-menu-text', menuStyle.color || '#FFFFFF');
    root.style.setProperty('--brand-header-bg', headerStyle.background);
    root.style.setProperty('--brand-header-text', headerStyle.color || '#0F172A');
    root.style.setProperty('--brand-footer-bg', footerStyle.background);
    root.style.setProperty('--brand-footer-text', footerStyle.color || '#475569');
  }, [settings]);

  // Smart Card Reader state (UNTOUCHED HARDWARE FLOW)
  const [cardReaderStatus, setCardReaderStatus] = useState('DISCONNECTED');
  const [lastScannedCard, setLastScannedCard] = useState(null);
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);

  // Sync state
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Toast & Clean Interactive Clinical Popup Dialog State
  const [toast, setToast] = useState(null);
  const [dialogState, setDialogState] = useState(null);

  const dismissToast = () => setToast(null);

  const showToast = (message, type = 'info', duration = 4500) => {
    const id = Date.now();
    setToast({ message, type, id });
    const autoMs = type === 'error' || type === 'warning' ? Math.max(duration, 6500) : duration;
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, autoMs);
  };

  const showConfirmPopup = ({
    title = 'Confirm Clinical Action',
    message = 'Are you sure you want to proceed?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'primary'
  } = {}) =>
    new Promise((resolve) => {
      setDialogState({
        mode: 'confirm',
        title,
        message,
        confirmText,
        cancelText,
        variant,
        resolve
      });
    });

  const showPromptPopup = ({
    title = 'Admin Authorization Required',
    message = 'Please provide a reason for the clinical audit trail:',
    inputLabel = 'Authorization / Audit Reason *',
    defaultValue = '',
    placeholder = 'Enter reason...',
    confirmText = 'Authorize & Save',
    cancelText = 'Cancel',
    variant = 'primary'
  } = {}) =>
    new Promise((resolve) => {
      setDialogState({
        mode: 'prompt',
        title,
        message,
        inputLabel,
        defaultValue,
        placeholder,
        confirmText,
        cancelText,
        variant,
        resolve
      });
    });

  const closeDialog = (result) => {
    setDialogState((prev) => {
      if (prev && typeof prev.resolve === 'function') {
        prev.resolve(result);
      }
      return null;
    });
  };

  // Active Branch Computed Object
  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0] || {
    id: 'branch-mnm',
    code: 'MNM',
    name: 'Al Rabeeh Hamad Town / Manama HQ',
    prefix: 'ARB-MNM',
    color: '#0a2540'
  };

  // Keep Audit Logger Actor synchronized with active session & version
  useEffect(() => {
    if (currentUser) {
      const br = branches.find((b) => b.id === (currentUser.branch_id || activeBranchId));
      setAuditActorContext({
        id: currentUser.id,
        username: currentUser.username,
        full_name: currentUser.full_name,
        role: currentUser.role,
        branch_id: currentUser.branch_id || activeBranchId || null,
        branch_name: currentUser.role === 'SUPER_ADMIN' && !currentUser.branch_id
          ? `HQ Global (${br?.code || 'ALL'})`
          : (br?.name || 'Clinic Branch'),
        app_version: appVersion
      });
    } else {
      setAuditActorContext({
        id: 'anonymous',
        username: 'unauthenticated',
        full_name: 'Unauthenticated Terminal',
        role: 'GUEST',
        branch_id: activeBranchId || null,
        branch_name: activeBranch?.name || 'Login Screen',
        app_version: appVersion
      });
    }
  }, [currentUser, activeBranchId, branches, appVersion]);

  // Load & Sort Semantic Version Releases
  const refreshVersionReleases = async () => {
    try {
      const allRel = await db.version_releases.toArray();
      allRel.sort((a, b) => {
        if ((b.major || 0) !== (a.major || 0)) return (b.major || 0) - (a.major || 0);
        if ((b.minor || 0) !== (a.minor || 0)) return (b.minor || 0) - (a.minor || 0);
        if ((b.patch || 0) !== (a.patch || 0)) return (b.patch || 0) - (a.patch || 0);
        return new Date(b.released_at || 0) - new Date(a.released_at || 0);
      });
      setVersionReleases(allRel);
      if (allRel.length > 0 && allRel[0].version) {
        setAppVersion(allRel[0].version);
      } else {
        setAppVersion(CURRENT_APP_VERSION);
      }
    } catch (e) {
      console.error('Failed to load version releases:', e);
    }
  };

  // Publish a New Semantic Version Release (Major / Minor / Bug Fix)
  const publishVersionRelease = async ({ release_type, title, modules_impacted, changes }) => {
    if (!isSuperAdmin) {
      showToast('Only Super Admin can publish official version releases.', 'error');
      return null;
    }

    const latest = versionReleases[0] || { major: 1, minor: 0, patch: 0 };
    let major = Number(latest.major || 1);
    let minor = Number(latest.minor || 0);
    let patch = Number(latest.patch || 0);

    if (release_type === 'MAJOR') {
      major += 1;
      minor = 0;
      patch = 0;
    } else if (release_type === 'MINOR') {
      minor += 1;
      patch = 0;
    } else {
      patch += 1;
    }

    const versionStr = `${major}.${minor}.${patch}`;
    const newRel = {
      id: `rel-${versionStr}-${Date.now()}`,
      version: versionStr,
      major,
      minor,
      patch,
      release_type,
      title: title.trim(),
      released_at: new Date().toISOString(),
      released_by: currentUser?.full_name || 'Super Admin',
      modules_impacted: modules_impacted || [],
      changes: changes || []
    };

    await db.version_releases.put(newRel);
    await syncEngine.queueChange('version_releases', newRel.id, 'INSERT', newRel);
    await refreshVersionReleases();
    showToast(`Version v${versionStr} (${release_type}) published with timestamp!`, 'success');
    return newRel;
  };

  // Change Active Branch
  const changeActiveBranch = (branchId, force = false) => {
    if (!force && !isSuperAdmin && currentUser?.branch_id && currentUser.branch_id !== branchId) {
      showToast(`Access restricted: Your account is assigned to ${branches.find((b) => b.id === currentUser.branch_id)?.name || 'your home branch'}`, 'warning');
      return;
    }
    setActiveBranchIdState(branchId);
    localStorage.setItem('clinic_active_branch', branchId);
    const branch = branches.find((b) => b.id === branchId);
    if (branch) {
      showToast(`Active Branch: ${branch.name} (${branch.code})`, 'info');
    }
  };

  const DOCTOR_COLORS = ['#0a2540', '#ea580c', '#059669', '#0284c7', '#7c3aed', '#d97706', '#0d9488', '#dc2626'];
  const DOCTOR_AVATARS = [
    'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1594824813598-a1c6a6f65152?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1582750433449-648ed127bb54?w=200&auto=format&fit=crop&q=80'
  ];

  // Bidirectional Reconcile: db.users (role === 'DOCTOR') <-> db.doctors
  const reconcileDoctorAccounts = async (usersList = null) => {
    try {
      const allUsers = usersList ? [...usersList] : await db.users.toArray();
      const allDocs = await db.doctors.toArray();
      const allBranches = await db.branches.toArray();

      // Direction 1: Ensure every DOCTOR user has a db.doctors chair record
      const doctorUsers = allUsers.filter((u) => u.role === 'DOCTOR');
      for (let i = 0; i < doctorUsers.length; i++) {
        const u = doctorUsers[i];
        const existingDoc = allDocs.find((d) =>
          d.id === u.id ||
          d.id === u.id.replace('usr-', 'doc-') ||
          d.id === u.id.replace('user-', 'doc-') ||
          d.name?.toLowerCase().trim() === u.full_name?.toLowerCase().trim()
        );

        const targetBranchId = u.branch_id || 'branch-mnm';
        const branchObj = allBranches.find((b) => b.id === targetBranchId);
        const branchPrefix = branchObj ? branchObj.name.replace('Al Rabeeh ', '').replace('Al Rabeesh ', '').split(' ')[0] : 'Clinic';

        const branchDocs = allDocs.filter((d) => d.primary_branch_id === targetBranchId);
        const chairIndex = branchDocs.length + 1;

        if (!existingDoc) {
          const newDoc = {
            id: u.id.startsWith('usr-') ? u.id.replace('usr-', 'doc-') : `doc-${u.username?.toLowerCase().replace(/[^a-z0-9]/g, '') || Date.now()}`,
            name: u.full_name,
            specialty: u.specialty || 'General Dental Surgeon',
            qualification: u.qualification || 'BDS Dental Surgeon',
            primary_branch_id: targetBranchId,
            branches_assigned: [targetBranchId],
            room_number: `Room ${100 + chairIndex}`,
            chair_number: `${branchPrefix} Chair ${chairIndex}`,
            phone: u.phone || '',
            email: u.email || '',
            photo_url: u.photo_url || DOCTOR_AVATARS[i % DOCTOR_AVATARS.length],
            color_tag: DOCTOR_COLORS[i % DOCTOR_COLORS.length],
            start_time: '07:00',
            end_time: '14:00',
            slot_duration_mins: 30,
            is_active: u.is_active !== false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          await db.doctors.put(newDoc);
          await syncEngine.queueChange('doctors', newDoc.id, 'INSERT', newDoc);
          allDocs.push(newDoc);
        }
      }

      // Direction 2: Ensure every Doctor in db.doctors has a working DOCTOR login account in db.users!
      let usersAddedOrPatched = false;
      for (const doc of allDocs) {
        const matchedUser = allUsers.find((u) =>
          u.id === doc.id ||
          u.id === doc.id.replace('doc-', 'usr-') ||
          (doc.email && u.email?.toLowerCase() === doc.email.toLowerCase()) ||
          u.full_name?.toLowerCase().trim() === doc.name?.toLowerCase().trim()
        );

        if (!matchedUser) {
          let candidateUsername = doc.login_username || deriveDoctorUsername(doc.name);
          if (allUsers.some((u) => u.username?.toLowerCase() === candidateUsername.toLowerCase())) {
            candidateUsername = `${candidateUsername}_${doc.id.slice(-3).replace(/[^a-z0-9]/gi, '') || '1'}`.toLowerCase();
          }
          const createdDocUser = {
            id: doc.id.startsWith('doc-') ? doc.id.replace('doc-', 'usr-') : `usr-${doc.id}`,
            doctor_id: doc.id,
            username: candidateUsername,
            password_hash: 'doc123',
            full_name: doc.name,
            specialty: doc.specialty || 'Dental Surgeon',
            role: 'DOCTOR',
            branch_id: doc.primary_branch_id || 'branch-mnm',
            email: doc.email || '',
            phone: doc.phone || '',
            is_active: doc.is_active !== false,
            updated_at: new Date().toISOString()
          };
          await db.users.put(createdDocUser);
          await syncEngine.queueChange('users', createdDocUser.id, 'INSERT', createdDocUser);
          allUsers.push(createdDocUser);
          usersAddedOrPatched = true;
        } else if (
          !matchedUser.password_hash ||
          !String(matchedUser.password_hash).trim() ||
          matchedUser.doctor_id !== doc.id
        ) {
          const patched = {
            ...matchedUser,
            doctor_id: doc.id,
            password_hash:
              matchedUser.password_hash && String(matchedUser.password_hash).trim()
                ? matchedUser.password_hash
                : 'doc123'
          };
          await db.users.put(patched);
          usersAddedOrPatched = true;
        }
      }

      if (usersAddedOrPatched) {
        const freshUsers = await db.users.toArray();
        setUsers(freshUsers);
      }
    } catch (e) {
      console.error('Failed to reconcile doctor accounts:', e);
    }
  };

  // Load Users from Database & Restore Active Authenticated Session if Saved
  const refreshUsers = async () => {
    try {
      await reconcileDoctorAccounts();
      const allUsers = await db.users.toArray();
      setUsers(allUsers);

      const savedAuthSession = localStorage.getItem('clinic_auth_session') || sessionStorage.getItem('clinic_auth_session');
      if (savedAuthSession) {
        try {
          const parsed = JSON.parse(savedAuthSession);
          const found = allUsers.find((u) => u.id === parsed.userId && u.is_active !== false);
          if (found) {
            setCurrentUser(found);
            setIsAuthenticated(true);
            if (found.branch_id) {
              setActiveBranchIdState(found.branch_id);
            }
          }
        } catch (_) {}
      }
    } catch (e) {
      console.error('Failed to load users:', e);
    }
  };

  // Authenticate via Login Screen (Username, @Username, Email, or Doctor Name + Password)
  const loginWithCredentials = async (usernameInput, passwordInput, rememberMe = true) => {
    const cleanUser = (usernameInput || '').trim().replace(/^@/, '').toLowerCase();
    const cleanPass = (passwordInput || '').trim();

    await reconcileDoctorAccounts();
    const allUsers = await db.users.toArray();
    setUsers(allUsers);

    const matchedUser =
      allUsers.find(
        (u) =>
          u.username?.toLowerCase() === cleanUser ||
          (u.email && u.email.toLowerCase() === cleanUser) ||
          u.full_name?.toLowerCase() === cleanUser
      ) ||
      allUsers.find(
        (u) =>
          u.role === 'DOCTOR' &&
          (deriveDoctorUsername(u.full_name) === cleanUser ||
            deriveDoctorUsername(u.full_name).replace('dr_', '') === cleanUser)
      );

    if (!matchedUser) {
      await recordSystemAuditLog({
        action: 'FAILED_LOGIN',
        entity_type: 'auth',
        entity_id: cleanUser || 'unknown',
        summary: `Failed login attempt: unknown username "${usernameInput}"`
      });
      return { ok: false, error: 'Account not found. Please check your username.' };
    }

    if (matchedUser.is_active === false) {
      await recordSystemAuditLog({
        action: 'FAILED_LOGIN',
        entity_type: 'auth',
        entity_id: matchedUser.id,
        summary: `Blocked login attempt on deactivated account "${matchedUser.username}"`
      });
      return { ok: false, error: 'This staff account is currently deactivated. Contact Super Admin.' };
    }

    const expectedPass =
      (matchedUser.password_hash && String(matchedUser.password_hash).trim()) ||
      (matchedUser.role === 'DOCTOR' ? 'doc123' : matchedUser.role === 'RECEPTIONIST' ? 'rec123' : 'admin123');
    if (cleanPass !== expectedPass) {
      await recordSystemAuditLog({
        action: 'FAILED_LOGIN',
        entity_type: 'auth',
        entity_id: matchedUser.id,
        summary: `Failed password verification for user @${matchedUser.username} (${matchedUser.role})`
      });
      return { ok: false, error: 'Invalid password. Please verify your credentials and try again.' };
    }

    // Validated! Establish session
    setCurrentUser(matchedUser);
    setIsAuthenticated(true);
    localStorage.setItem('clinic_current_user_id', matchedUser.id);

    const sessionPayload = JSON.stringify({
      userId: matchedUser.id,
      username: matchedUser.username,
      role: matchedUser.role,
      loginAt: new Date().toISOString()
    });

    if (rememberMe) {
      localStorage.setItem('clinic_auth_session', sessionPayload);
    } else {
      sessionStorage.setItem('clinic_auth_session', sessionPayload);
      localStorage.removeItem('clinic_auth_session');
    }

    if (matchedUser.branch_id) {
      changeActiveBranch(matchedUser.branch_id, true);
    }

    const brObj = branches.find((b) => b.id === (matchedUser.branch_id || activeBranchId));
    await recordSystemAuditLog({
      action: 'LOGIN',
      entity_type: 'auth',
      entity_id: matchedUser.id,
      summary: `Staff Login: ${matchedUser.full_name} (@${matchedUser.username}) signed in as ${matchedUser.role}`,
      actorOverride: {
        id: matchedUser.id,
        username: matchedUser.username,
        full_name: matchedUser.full_name,
        role: matchedUser.role,
        branch_id: matchedUser.branch_id || activeBranchId,
        branch_name: brObj?.name || 'HQ Global',
        app_version: appVersion
      }
    });

    // Default tab routing per role (Doctor sees Today's Schedules & Assigned Patients on Dashboard; Caller/Receptionist & Admin land on Dashboard)
    setActiveTab('dashboard');

    showToast(`Welcome back, ${matchedUser.full_name}!`, 'success');
    return { ok: true, user: matchedUser };
  };

  // Logout Active User & Return to Login Screen
  const logoutUser = async () => {
    if (currentUser) {
      await recordSystemAuditLog({
        action: 'LOGOUT',
        entity_type: 'auth',
        entity_id: currentUser.id,
        summary: `Staff Logout: ${currentUser.full_name} (@${currentUser.username}) signed out`
      });
    }
    localStorage.removeItem('clinic_auth_session');
    sessionStorage.removeItem('clinic_auth_session');
    setIsAuthenticated(false);
    setCurrentUser(null);
    showToast('Signed out securely.', 'info');
  };

  // Switch Persona (Available for Super Admin testing or explicit role switch with Audit Log)
  const loginAsUser = async (userId) => {
    const targetUser = users.find((u) => u.id === userId);
    if (!targetUser) return;

    const previousName = currentUser?.full_name || 'Session';
    setCurrentUser(targetUser);
    setIsAuthenticated(true);
    localStorage.setItem('clinic_current_user_id', targetUser.id);
    localStorage.setItem(
      'clinic_auth_session',
      JSON.stringify({
        userId: targetUser.id,
        username: targetUser.username,
        role: targetUser.role,
        loginAt: new Date().toISOString()
      })
    );

    if (targetUser.branch_id) {
      changeActiveBranch(targetUser.branch_id, true);
    }

    // If non-superadmin was viewing Super Admin Audit tab, redirect to dashboard
    if (targetUser.role !== 'SUPER_ADMIN' && activeTab === 'audit_versions') {
      setActiveTab('dashboard');
    }

    await recordSystemAuditLog({
      action: 'LOGIN',
      entity_type: 'auth',
      entity_id: targetUser.id,
      summary: `Session switched from ${previousName} to ${targetUser.full_name} (${targetUser.role})`,
      actorOverride: {
        id: targetUser.id,
        username: targetUser.username,
        full_name: targetUser.full_name,
        role: targetUser.role,
        branch_id: targetUser.branch_id || activeBranchId,
        app_version: appVersion
      }
    });

    showToast(`Active session: ${targetUser.full_name} (${targetUser.role})`, 'success');
  };

  // Create or Update User
  const saveUser = async (userData) => {
    const isNew = !userData.id;
    const userId = userData.id || `usr-${Date.now()}`;
    const defaultPass = userData.role === 'DOCTOR' ? 'doc123' : userData.role === 'RECEPTIONIST' ? 'rec123' : 'admin123';
    const cleanUser = {
      ...userData,
      id: userId,
      password_hash: userData.password_hash || defaultPass,
      is_active: userData.is_active !== undefined ? userData.is_active : true,
      updated_at: new Date().toISOString()
    };

    await db.users.put(cleanUser);
    await syncEngine.queueChange('users', userId, isNew ? 'INSERT' : 'UPDATE', cleanUser);

    if (cleanUser.role === 'DOCTOR') {
      await reconcileDoctorAccounts();
    }

    await refreshUsers();
    showToast(`User account ${cleanUser.full_name} saved successfully`, 'success');
  };

  // Load and refresh branches from IndexedDB
  const refreshBranches = async () => {
    try {
      const allBranches = await db.branches.toArray();
      setBranches(allBranches);
      if (allBranches.length > 0 && !allBranches.some((b) => b.id === activeBranchId)) {
        setActiveBranchIdState(allBranches[0].id);
      }
    } catch (e) {
      console.error('Failed to load branches:', e);
    }
  };

  // Add or update branch with localization support
  const saveBranch = async (branchData) => {
    const isNew = !branchData.id;
    const branchId = branchData.id || `branch-${Date.now()}`;
    const cleanBranch = {
      ...branchData,
      id: branchId,
      name: branchData.name?.trim(),
      code: (branchData.code || 'BRN').toUpperCase().trim(),
      prefix: (branchData.prefix || `ARB-${branchData.code}`).toUpperCase().trim(),
      country: branchData.country || 'Bahrain',
      currency_code: branchData.currency_code ? branchData.currency_code.trim().toUpperCase() : null,
      currency_symbol: branchData.currency_symbol ? branchData.currency_symbol.trim() : null,
      currency_decimals: branchData.currency_decimals !== undefined && branchData.currency_decimals !== null && branchData.currency_decimals !== ''
        ? Number(branchData.currency_decimals)
        : null,
      timezone: branchData.timezone ? branchData.timezone.trim() : null,
      date_format: branchData.date_format ? branchData.date_format.trim() : null,
      is_active: branchData.is_active !== undefined ? branchData.is_active : true,
      updated_at: new Date().toISOString()
    };

    await db.branches.put(cleanBranch);
    await syncEngine.queueChange('branches', branchId, isNew ? 'INSERT' : 'UPDATE', cleanBranch);
    await refreshBranches();
    showToast(`Branch ${cleanBranch.name} saved successfully`, 'success');
  };

  // Generate Collision-Free Smart Branch-Prefixed File Number (e.g. ARB-MNM-26-0005)
  const generateBranchFileNumber = async (branchId = activeBranchId) => {
    try {
      const targetBranch = branches.find((b) => b.id === branchId) || activeBranch;
      const prefix = targetBranch?.prefix || `ARB-${targetBranch?.code || 'MNM'}`;
      const yearShort = new Date().getFullYear().toString().slice(-2);

      const branchPatients = await db.patients
        .filter((p) => p.home_branch_id === branchId || (p.file_number && p.file_number.startsWith(prefix)))
        .toArray();

      let maxSeq = 0;
      const regex = new RegExp(`^${prefix}-${yearShort}-(\\d+)$`, 'i');

      branchPatients.forEach((p) => {
        if (p.file_number) {
          const match = p.file_number.match(regex);
          if (match && match[1]) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxSeq) {
              maxSeq = num;
            }
          }
        }
      });

      const nextSeqNumber = maxSeq > 0 ? maxSeq + 1 : Math.max(branchPatients.length + 1, 1);
      const nextSeq = String(nextSeqNumber).padStart(4, '0');
      return `${prefix}-${yearShort}-${nextSeq}`;
    } catch (e) {
      const yearShort = new Date().getFullYear().toString().slice(-2);
      return `ARB-GEN-${yearShort}-${Date.now().toString().slice(-4)}`;
    }
  };

  // Generate Sequential Case File / Treatment Plan / Receipt Numbers
  const generateDocumentCode = async (typePrefix = 'CF', table = 'case_files', field = 'case_number', branchId = activeBranchId) => {
    try {
      const targetBranch = branches.find((b) => b.id === branchId) || activeBranch;
      const code = targetBranch?.code || 'MNM';
      const yearShort = new Date().getFullYear().toString().slice(-2);
      const fullPrefix = `${typePrefix}-${code}-${yearShort}`;
      const rows = await db[table].toArray();
      let maxSeq = 0;
      const regex = new RegExp(`^${fullPrefix}-(\\d+)$`, 'i');
      rows.forEach((r) => {
        const val = r[field];
        if (val) {
          const m = val.match(regex);
          if (m && m[1]) {
            const n = parseInt(m[1], 10);
            if (!isNaN(n) && n > maxSeq) maxSeq = n;
          }
        }
      });
      const seq = String(maxSeq + 1).padStart(4, '0');
      return `${fullPrefix}-${seq}`;
    } catch {
      return `${typePrefix}-ARB-26-${Date.now().toString().slice(-4)}`;
    }
  };

  // 1-Click Database Reset to Fresh Multi-Branch Demo Data
  const resetToFreshDemoData = async () => {
    try {
      await seedFreshMultiBranchData();
      await refreshBranches();
      await refreshUsers();
      await refreshVersionReleases();
      const savedSettings = await db.settings.get('clinic_settings');
      if (savedSettings) {
        setSettings(savedSettings);
        setTheme(savedSettings.theme || 'light');
      }
      setActiveBranchIdState('branch-mnm');
      const superUsr = await db.users.get('usr-superadmin');
      if (superUsr) {
        setCurrentUser(superUsr);
        setIsAuthenticated(true);
        localStorage.setItem(
          'clinic_auth_session',
          JSON.stringify({ userId: superUsr.id, username: superUsr.username, role: superUsr.role, loginAt: new Date().toISOString() })
        );
      }
      await recordSystemAuditLog({
        action: 'CREATE',
        entity_type: 'system',
        entity_id: 'demo_reset',
        summary: 'Super Admin executed Fresh v1.0.0 Multi-Branch Demo Data Reset'
      });
      showToast('Database reset! Fresh v1.0.0 Dental & Ortho demo data loaded.', 'success');
      return true;
    } catch (err) {
      showToast(`Database reset failed: ${err.message}`, 'error');
      return false;
    }
  };

  // Initialize DB, Load Settings, Users, Versions, and Branches
  useEffect(() => {
    async function setup() {
      try {
        await initializeDatabase();

        try {
          await syncEngine.pullFromServer();
        } catch (e) {
          console.warn('Initial server pull notice:', e);
        }

        await refreshBranches();
        await refreshVersionReleases();
        await refreshUsers();
        await reconcileDoctorAccounts();

        const savedSettings = await db.settings.get('clinic_settings');
        const userExplicitTheme = localStorage.getItem('clinic_user_theme');
        const effectiveTheme = userExplicitTheme || 'light';
        setTheme(effectiveTheme);
        if (effectiveTheme === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }

        if (savedSettings) {
          setSettings({ ...DEFAULT_BRAND_COLORS, ...savedSettings, theme: effectiveTheme });
          if (!localStorage.getItem('clinic_active_branch') && savedSettings.default_branch_id) {
            setActiveBranchIdState(savedSettings.default_branch_id);
          }
        }

        const count = await syncEngine.getPendingCount();
        setPendingSyncCount(count);

        // Connect to local Smart Card Reader (UNTOUCHED)
        try {
          await smartCardService.connect(savedSettings?.reader_ws_url || 'ws://localhost:5060/SCardRead');
        } catch {
          console.log('SmartCard Reader local daemon not reachable on start, fallback mode active.');
        }
      } finally {
        setIsAuthInitializing(false);
      }
    }
    setup();

    const pollInterval = setInterval(async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine && !syncEngine.isSyncing) {
          const res = await syncEngine.pullFromServer();
          if (res?.count > 0) {
            await refreshBranches();
            await refreshVersionReleases();
            const freshSettings = await db.settings.get('clinic_settings');
            if (freshSettings) {
              setSettings((prev) => ({ ...DEFAULT_BRAND_COLORS, ...prev, ...freshSettings }));
            }
          }
        }
      } catch (_) {}
    }, 30000);

    return () => clearInterval(pollInterval);
  }, []);

  // Listen for Smart Card & Sync Events (UNTOUCHED)
  useEffect(() => {
    const unsubCardConn = smartCardService.on('connectionChange', (data) => {
      setCardReaderStatus(data.status);
    });

    const unsubCardStart = smartCardService.on('readingStart', () => {
      setCardReaderStatus('READING');
    });

    const unsubCardSuccess = smartCardService.on('readSuccess', (cardData) => {
      setCardReaderStatus('CONNECTED');
      setLastScannedCard(cardData);
      showToast(`Smart Card Read Successful: ${cardData.full_name_en} (CPR: ${cardData.cpr_number})`, 'success');
    });

    const unsubCardError = smartCardService.on('readError', (err) => {
      setCardReaderStatus('CONNECTED');
      showToast(`Smart Card Read Failed: ${err.message || 'Error communicating with card'}`, 'error');
    });

    const unsubNetwork = syncEngine.on('networkChange', ({ isOnline }) => {
      setIsOnline(isOnline);
      showToast(isOnline ? 'Internet connected. Synchronizing...' : 'Operating in Offline Mode (Local SQLite/IndexedDB active).', isOnline ? 'success' : 'warning');
    });

    const unsubSyncStart = syncEngine.on('syncStart', () => setIsSyncing(true));
    const unsubSyncSuccess = syncEngine.on('syncSuccess', ({ pendingCount, syncedCount, pulledCount, hasChanges, message }) => {
      setIsSyncing(false);
      setPendingSyncCount(pendingCount);
      if (hasChanges && ((syncedCount || 0) > 0 || (pulledCount || 0) > 0)) {
        showToast(message, 'success');
      }
    });
    const unsubSyncError = syncEngine.on('syncError', ({ error, pendingCount }) => {
      setIsSyncing(false);
      setPendingSyncCount(pendingCount);
      showToast(`Sync notice: ${error}. ${pendingCount} records stored securely in local database.`, 'info');
    });
    const unsubOutbox = syncEngine.on('outboxUpdated', (count) => {
      setPendingSyncCount(count);
    });

    return () => {
      unsubCardConn();
      unsubCardStart();
      unsubCardSuccess();
      unsubCardError();
      unsubNetwork();
      unsubSyncStart();
      unsubSyncSuccess();
      unsubSyncError();
      unsubOutbox();
    };
  }, []);

  const toggleTheme = async (newTheme) => {
    const targetTheme = newTheme || (theme === 'light' ? 'dark' : 'light');
    setTheme(targetTheme);
    localStorage.setItem('clinic_user_theme', targetTheme);
    if (targetTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const updated = { ...settings, theme: targetTheme };
    setSettings(updated);
    await db.settings.put(updated);
  };

  const updateSettings = async (newSettings) => {
    const updated = {
      ...DEFAULT_BRAND_COLORS,
      ...settings,
      ...newSettings,
      id: 'clinic_settings',
      updated_at: new Date().toISOString()
    };
    setSettings(updated);
    await db.settings.put(updated);
    await syncEngine.queueChange('settings', 'clinic_settings', 'UPDATE', updated);
    if (newSettings.theme && newSettings.theme !== theme) {
      toggleTheme(newSettings.theme);
    }
    showToast('Global settings & colors saved for all clinic locations!', 'success');
  };

  const formatCurrency = (amount, branchOrId = null) => {
    const num = Number(amount) || 0;
    const targetBranch = typeof branchOrId === 'object' && branchOrId !== null
      ? branchOrId
      : (branches.find((b) => b.id === (branchOrId || activeBranchId)) || activeBranch);

    const symbol = targetBranch?.currency_symbol || settings.currency_symbol || 'BD';
    const decimals = targetBranch?.currency_decimals !== undefined && targetBranch?.currency_decimals !== null && targetBranch?.currency_decimals !== ''
      ? Number(targetBranch.currency_decimals)
      : (settings.currency_decimals !== undefined ? Number(settings.currency_decimals) : 3);

    const formattedNum = num.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    return `${symbol} ${formattedNum}`;
  };

  const formatDate = (dateInput, branchOrId = null) => {
    if (!dateInput) return '-';
    try {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return String(dateInput);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();

      const targetBranch = typeof branchOrId === 'object' && branchOrId !== null
        ? branchOrId
        : (branches.find((b) => b.id === (branchOrId || activeBranchId)) || activeBranch);

      const formatPattern = targetBranch?.date_format || settings.date_format || 'DD/MM/YYYY';

      switch (formatPattern) {
        case 'YYYY-MM-DD':
          return `${year}-${month}-${day}`;
        case 'MM/DD/YYYY':
          return `${month}/${day}/${year}`;
        case 'DD/MM/YYYY':
        default:
          return `${day}/${month}/${year}`;
      }
    } catch {
      return String(dateInput);
    }
  };

  const formatDateTime = (isoInput) => {
    if (!isoInput) return '-';
    try {
      const d = new Date(isoInput);
      if (isNaN(d.getTime())) return String(isoInput);
      return `${formatDate(d)} • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
    } catch {
      return String(isoInput);
    }
  };

  // Trigger Smart Card Read (UNTOUCHED)
  const triggerSmartCardRead = async (useSimulation = false, presetIndex = 0, cardType = 'standard') => {
    try {
      if (useSimulation) {
        return await smartCardService.simulateCardRead(presetIndex);
      }
      return await smartCardService.readSmartCard({ cardType });
    } catch (err) {
      console.warn('Physical card read notice:', err);
      throw err;
    }
  };

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        selectedPatientId,
        setSelectedPatientId,
        isAuthInitializing,
        isAuthenticated,
        loginWithCredentials,
        logoutUser,
        currentUser,
        users,
        loginAsUser,
        saveUser,
        refreshUsers,
        isSuperAdmin,
        activeUserRole,
        setActiveUserRole,
        appVersion,
        versionReleases,
        refreshVersionReleases,
        publishVersionRelease,
        recordAuditEvent: recordSystemAuditLog,
        branches,
        activeBranchId,
        activeBranch,
        setActiveBranchId: changeActiveBranch,
        refreshBranches,
        saveBranch,
        generateBranchFileNumber,
        generateDocumentCode,
        theme,
        toggleTheme,
        settings,
        updateSettings,
        cardReaderStatus,
        lastScannedCard,
        setLastScannedCard,
        isCardModalOpen,
        setIsCardModalOpen,
        triggerSmartCardRead,
        isOnline,
        isSyncing,
        pendingSyncCount,
        syncNow: (opts) => syncEngine.syncNow(opts),
        clearOutbox: () => syncEngine.clearOutbox(),
        testConnection: (url) => syncEngine.testConnection(url),
        getPendingSyncItems: () => syncEngine.getPendingItems(),
        syncEngine,
        reconcileDoctorAccounts,
        resetToFreshDemoData,
        toast,
        showToast,
        dismissToast,
        dialogState,
        showConfirmPopup,
        showPromptPopup,
        closeDialog,
        formatCurrency,
        formatDate,
        formatDateTime
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
