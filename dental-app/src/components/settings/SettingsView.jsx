import React, { useState, useEffect, useRef } from 'react';
import { db } from '../../db/indexedDB';
import {
  useApp,
  DEFAULT_BRAND_COLORS,
  DEFAULT_SHIFT_TEMPLATES,
  DEFAULT_DOCTOR_SCHEDULES,
  DEFAULT_STAFF_SCHEDULES,
  ALL_WEEK_DAYS,
  WEEKDAY_META,
  formatTime12h
} from '../../context/AppContext';
import { smartCardService } from '../../services/smartCardReader';
import { syncEngine } from '../../services/syncEngine';
import BranchesAndUsersView from '../branches/BranchesAndUsersView';
import {
  DEFAULT_ALLERGIES_MASTER,
  DEFAULT_MEDICAL_ALERTS_MASTER,
  DEFAULT_INSURANCE_COMPANIES_MASTER,
  getAllergiesMasterList,
  getMedicalAlertsMasterList,
  getInsuranceCompaniesMasterList
} from '../../utils/clinicalMastersUtils';
import { 
  Settings, 
  Globe, 
  Moon, 
  Sun, 
  CreditCard, 
  ShieldCheck, 
  Database, 
  Download, 
  RefreshCw, 
  CheckCircle, 
  AlertTriangle,
  Building,
  DollarSign,
  Clock,
  Cpu,
  Copy,
  Check,
  HelpCircle,
  Sliders,
  Users,
  Building2,
  Calendar,
  Image as ImageIcon,
  UploadCloud,
  RotateCcw,
  Trash2,
  Sparkles,
  ExternalLink,
  FileImage,
  CheckCircle2,
  Package,
  Terminal,
  Laptop,
  Palette,
  Layers,
  Stethoscope,
  Lock,
  Plus,
  Ban,
  UserCheck,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const GRADIENT_DIRECTIONS = [
  { value: '90deg', label: 'Left → Right (90°)' },
  { value: '135deg', label: 'Diagonal ↘ (135°)' },
  { value: '180deg', label: 'Top → Bottom (180°)' },
  { value: '270deg', label: 'Right → Left (270°)' },
  { value: '45deg', label: 'Diagonal ↗ (45°)' }
];

const BRAND_COLOR_PRESETS = [
  {
    id: 'al-rabeeh-solid',
    name: 'Al Rabeeh Blue (Default Solid)',
    badge: 'Official',
    menu: { mode: 'solid', start: '#1C8DCD', end: '#0A2540', dir: '135deg', text: '#FFFFFF' },
    header: { mode: 'solid', start: '#FFFFFF', end: '#F0F9FF', dir: '90deg', text: '#0F172A' },
    footer: { mode: 'solid', start: '#FFFFFF', end: '#F8FAFC', dir: '90deg', text: '#475569' }
  },
  {
    id: 'al-rabeeh-gradient',
    name: 'Al Rabeeh Blue → Royal Gradient',
    badge: 'Popular',
    menu: { mode: 'gradient', start: '#1C8DCD', end: '#0A2540', dir: '90deg', text: '#FFFFFF' },
    header: { mode: 'gradient', start: '#FFFFFF', end: '#E0F2FE', dir: '90deg', text: '#0A2540' },
    footer: { mode: 'gradient', start: '#F8FAFC', end: '#E0F2FE', dir: '90deg', text: '#0F172A' }
  },
  {
    id: 'full-al-rabeeh-blue',
    name: 'Full Al Rabeeh Blue Shell',
    badge: 'Unified',
    menu: { mode: 'gradient', start: '#1C8DCD', end: '#0284C7', dir: '90deg', text: '#FFFFFF' },
    header: { mode: 'gradient', start: '#0A2540', end: '#1C8DCD', dir: '90deg', text: '#FFFFFF' },
    footer: { mode: 'solid', start: '#0A2540', end: '#1C8DCD', dir: '90deg', text: '#E2E8F0' }
  },
  {
    id: 'executive-navy',
    name: 'Executive Deep Navy Gradient',
    badge: 'Contrast',
    menu: { mode: 'gradient', start: '#0F172A', end: '#1E3A8A', dir: '135deg', text: '#FFFFFF' },
    header: { mode: 'solid', start: '#FFFFFF', end: '#F1F5F9', dir: '90deg', text: '#0F172A' },
    footer: { mode: 'solid', start: '#0F172A', end: '#1E293B', dir: '90deg', text: '#CBD5E1' }
  },
  {
    id: 'clinical-teal',
    name: 'Clinical Teal & Ocean Gradient',
    badge: 'Medical',
    menu: { mode: 'gradient', start: '#0284C7', end: '#0D9488', dir: '90deg', text: '#FFFFFF' },
    header: { mode: 'gradient', start: '#FFFFFF', end: '#F0FDFA', dir: '90deg', text: '#0F172A' },
    footer: { mode: 'solid', start: '#F0FDFA', end: '#CCFBF1', dir: '90deg', text: '#115E59' }
  }
];

const REGIONAL_PRESETS = [
  {
    country: 'Bahrain (Default)',
    code: 'BHD',
    symbol: 'BD',
    decimals: 3,
    timezone: 'Asia/Bahrain',
    dateFormat: 'DD/MM/YYYY'
  },
  {
    country: 'Saudi Arabia',
    code: 'SAR',
    symbol: 'SAR',
    decimals: 2,
    timezone: 'Asia/Riyadh',
    dateFormat: 'DD/MM/YYYY'
  },
  {
    country: 'United Arab Emirates',
    code: 'AED',
    symbol: 'AED',
    decimals: 2,
    timezone: 'Asia/Dubai',
    dateFormat: 'DD/MM/YYYY'
  },
  {
    country: 'Kuwait',
    code: 'KWD',
    symbol: 'KD',
    decimals: 3,
    timezone: 'Asia/Kuwait',
    dateFormat: 'DD/MM/YYYY'
  },
  {
    country: 'Oman',
    code: 'OMR',
    symbol: 'OMR',
    decimals: 3,
    timezone: 'Asia/Muscat',
    dateFormat: 'DD/MM/YYYY'
  },
  {
    country: 'Qatar',
    code: 'QAR',
    symbol: 'QR',
    decimals: 2,
    timezone: 'Asia/Qatar',
    dateFormat: 'DD/MM/YYYY'
  },
  {
    country: 'India',
    code: 'INR',
    symbol: '₹',
    decimals: 2,
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY'
  }
];

export default function SettingsView() {
  const { 
    settings, 
    updateSettings, 
    theme, 
    toggleTheme, 
    cardReaderStatus, 
    syncNow, 
    isSyncing, 
    pendingSyncCount,
    branches,
    users,
    resetToFreshDemoData,
    showToast 
  } = useApp();

  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Settings Sub-Menu Navigation & Horizontal Scroller State
  const [subTab, setSubTab] = useState('brand_colors'); // 'brand_colors', 'branches_users', 'clinical_masters', 'profile', 'timings', 'localization', 'hardware', 'database'
  const [newAllergyTagInput, setNewAllergyTagInput] = useState('');
  const [newAlertTagInput, setNewAlertTagInput] = useState('');
  const [newInsuranceCompanyInput, setNewInsuranceCompanyInput] = useState('');
  const [defaultDocUrlInput, setDefaultDocUrlInput] = useState(
    settings.default_doctor_photo_url && !settings.default_doctor_photo_url.startsWith('data:image/')
      ? settings.default_doctor_photo_url
      : ''
  );
  const subMenuScrollRef = useRef(null);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  const updateSubMenuScrollArrows = () => {
    const el = subMenuScrollRef.current;
    if (!el) return;
    setCanScrollTabsLeft(el.scrollLeft > 4);
    setCanScrollTabsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateSubMenuScrollArrows();
    const el = subMenuScrollRef.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSubMenuScrollArrows) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', updateSubMenuScrollArrows);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateSubMenuScrollArrows);
    };
  }, [branches.length, users?.length, pendingSyncCount]);

  const scrollSubMenuBy = (delta) => {
    const el = subMenuScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const [clinicName, setClinicName] = useState(settings.clinic_name);
  const [clinicTagline, setClinicTagline] = useState(settings.clinic_tagline);
  const [clinicLogoUrl, setClinicLogoUrl] = useState(settings.clinic_logo_url || '/logo.png');
  const [logoInputMode, setLogoInputMode] = useState('upload'); // 'upload' | 'url'
  const [customLogoUrlInput, setCustomLogoUrlInput] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [clinicPhone, setClinicPhone] = useState(settings.clinic_phone || '');
  const [clinicAddress, setClinicAddress] = useState(settings.clinic_address || '');

  // Keep logo in sync with settings
  useEffect(() => {
    if (settings.clinic_logo_url !== undefined) {
      setClinicLogoUrl(settings.clinic_logo_url || '/logo.png');
    }
  }, [settings.clinic_logo_url]);

  const handleLogoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.match(/^image\/(png|jpeg|jpg|webp|svg\+xml)$/)) {
      setUploadError('Please select a valid image file (PNG, JPG, SVG, WebP)');
      showToast('Invalid file format. Please upload PNG, JPG, SVG or WebP', 'error');
      return;
    }

    if (file.size > 2.5 * 1024 * 1024) {
      setUploadError('Image file size is too large (max 2.5 MB). Please choose a smaller image.');
      showToast('Image size exceeds 2.5MB limit', 'warning');
      return;
    }

    setUploadError('');
    setIsUploadingLogo(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64Data = event.target.result;
      setClinicLogoUrl(base64Data);
      setIsUploadingLogo(false);
      showToast('Logo loaded for preview. Click "Save Profile Settings" to apply.', 'success');
    };
    reader.onerror = () => {
      setIsUploadingLogo(false);
      setUploadError('Failed to read image file');
      showToast('Error reading uploaded image', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyLogoUrl = () => {
    if (!customLogoUrlInput.trim()) return;
    setClinicLogoUrl(customLogoUrlInput.trim());
    setUploadError('');
    showToast('Image URL applied to preview. Click "Save Profile Settings" to confirm.', 'info');
  };

  const handleResetToDefaultLogo = () => {
    setClinicLogoUrl('/logo.png');
    setCustomLogoUrlInput('');
    setUploadError('');
    showToast('Reset to default Al Rabeesh logo', 'info');
  };

  const handleRemoveLogo = () => {
    setClinicLogoUrl('');
    setCustomLogoUrlInput('');
    setUploadError('');
    showToast('Logo removed', 'info');
  };

  // Operating Hours & Break Schedule State
  const [clinicOpenTime, setClinicOpenTime] = useState(settings.clinic_open_time || '07:00');
  const [clinicCloseTime, setClinicCloseTime] = useState(settings.clinic_close_time || '20:00');
  const [slotIntervalMins, setSlotIntervalMins] = useState(settings.slot_interval_mins ?? 30);
  const [breakEnabled, setBreakEnabled] = useState(settings.break_enabled ?? true);
  const [breakStartTime, setBreakStartTime] = useState(settings.break_start_time || '13:00');
  const [breakEndTime, setBreakEndTime] = useState(settings.break_end_time || '14:00');
  const [breakLabel, setBreakLabel] = useState(settings.break_label || 'Lunch & Sanitization Break');

  // Doctors Schedules & Staff Shifts State (v1.3.0)
  const [timingsSubSection, setTimingsSubSection] = useState('doctor_schedules'); // 'doctor_schedules' | 'staff_shifts' | 'shift_templates' | 'clinic_hours'
  const [scheduleBranchFilter, setScheduleBranchFilter] = useState('ALL');
  const [allDoctorsList, setAllDoctorsList] = useState([]);
  const [shiftTemplates, setShiftTemplates] = useState(
    Array.isArray(settings.shift_templates) && settings.shift_templates.length > 0
      ? settings.shift_templates
      : DEFAULT_SHIFT_TEMPLATES
  );
  const [doctorSchedules, setDoctorSchedules] = useState(
    settings.doctor_schedules || DEFAULT_DOCTOR_SCHEDULES
  );
  const [staffSchedules, setStaffSchedules] = useState(
    settings.staff_schedules || DEFAULT_STAFF_SCHEDULES
  );
  const [blockedDateInputs, setBlockedDateInputs] = useState({});

  // New Shift Template Creator State
  const [newShiftName, setNewShiftName] = useState('');
  const [newShiftStart, setNewShiftStart] = useState('07:00');
  const [newShiftEnd, setNewShiftEnd] = useState('14:00');
  const [newShiftColor, setNewShiftColor] = useState('#0284C7');

  const loadDoctorsForSchedules = async () => {
    const docs = await db.doctors.toArray();
    setAllDoctorsList(docs);
  };

  useEffect(() => {
    loadDoctorsForSchedules();
  }, [subTab, users]);

  useEffect(() => {
    if (settings.clinic_open_time) setClinicOpenTime(settings.clinic_open_time);
    if (settings.clinic_close_time) setClinicCloseTime(settings.clinic_close_time);
    if (Array.isArray(settings.shift_templates) && settings.shift_templates.length > 0) {
      setShiftTemplates(settings.shift_templates);
    }
    if (settings.doctor_schedules) {
      setDoctorSchedules(settings.doctor_schedules);
    }
    if (settings.staff_schedules) {
      setStaffSchedules(settings.staff_schedules);
    }
  }, [settings.clinic_open_time, settings.clinic_close_time, settings.shift_templates, settings.doctor_schedules, settings.staff_schedules]);

  // Shift Template Helpers
  const handleAddShiftTemplate = () => {
    const cleanLabel = newShiftName.trim() || `Shift (${formatTime12h(newShiftStart)} – ${formatTime12h(newShiftEnd)})`;
    if (newShiftStart >= newShiftEnd) {
      showToast('Shift End Time must be later than Shift Start Time.', 'error');
      return;
    }
    const newTpl = {
      id: `shift-${Date.now()}`,
      name: `${cleanLabel} (${formatTime12h(newShiftStart)} – ${formatTime12h(newShiftEnd)})`,
      short_label: cleanLabel,
      start_time: newShiftStart,
      end_time: newShiftEnd,
      color: newShiftColor || '#0284C7',
      applies_to: 'BOTH'
    };
    setShiftTemplates((prev) => [...prev, newTpl]);
    setNewShiftName('');
    showToast(`Created shift "${cleanLabel}". Click Save Shifts & Schedules to persist.`, 'success');
  };

  const handleUpdateShiftTemplateField = (tplId, field, value) => {
    setShiftTemplates((prev) =>
      prev.map((t) => {
        if (t.id !== tplId) return t;
        const next = { ...t, [field]: value };
        if (field === 'short_label' || field === 'start_time' || field === 'end_time') {
          const lbl = next.short_label || 'Shift';
          next.name = `${lbl} (${formatTime12h(next.start_time)} – ${formatTime12h(next.end_time)})`;
        }
        return next;
      })
    );
    // Cascade start/end updates to doctors & staff assigned to this shift template
    if (field === 'start_time' || field === 'end_time' || field === 'short_label') {
      setDoctorSchedules((prev) => {
        const updated = { ...prev };
        Object.keys(updated).forEach((docId) => {
          if (updated[docId]?.shift_id === tplId) {
            updated[docId] = {
              ...updated[docId],
              ...(field === 'start_time' ? { start_time: value } : {}),
              ...(field === 'end_time' ? { end_time: value } : {}),
              ...(field === 'short_label' ? { shift_label: value } : {})
            };
          }
        });
        return updated;
      });
      setStaffSchedules((prev) => {
        const updated = { ...prev };
        Object.keys(updated).forEach((usrId) => {
          if (updated[usrId]?.shift_id === tplId) {
            updated[usrId] = {
              ...updated[usrId],
              ...(field === 'start_time' ? { start_time: value } : {}),
              ...(field === 'end_time' ? { end_time: value } : {}),
              ...(field === 'short_label' ? { shift_label: value } : {})
            };
          }
        });
        return updated;
      });
    }
  };

  const handleDeleteShiftTemplate = (tplId) => {
    if (shiftTemplates.length <= 1) {
      showToast('At least one shift template must remain.', 'warning');
      return;
    }
    setShiftTemplates((prev) => prev.filter((t) => t.id !== tplId));
    showToast('Shift template removed. Click Save Shifts & Schedules to persist.', 'info');
  };

  // Doctor Schedule Helpers
  const getDocSchedEntry = (doc) => {
    const existing = doctorSchedules[doc.id];
    if (existing) {
      return {
        doctor_id: doc.id,
        shift_id: existing.shift_id || doc.shift_id || 'CUSTOM',
        shift_label: existing.shift_label || 'Custom Shift',
        start_time: existing.start_time || doc.start_time || '07:00',
        end_time: existing.end_time || doc.end_time || '14:00',
        working_days: Array.isArray(existing.working_days) ? existing.working_days : [...ALL_WEEK_DAYS],
        custom_break_enabled: Boolean(existing.custom_break_enabled),
        custom_break_start: existing.custom_break_start || '13:00',
        custom_break_end: existing.custom_break_end || '14:00',
        blocked_dates: Array.isArray(existing.blocked_dates) ? existing.blocked_dates : [],
        is_schedule_active: existing.is_schedule_active !== false
      };
    }
    const matched = shiftTemplates.find((t) => t.id === doc.shift_id) ||
      shiftTemplates.find((t) => t.start_time === doc.start_time && t.end_time === doc.end_time);
    return {
      doctor_id: doc.id,
      shift_id: matched?.id || 'CUSTOM',
      shift_label: matched?.short_label || 'Custom Shift',
      start_time: doc.start_time || '07:00',
      end_time: doc.end_time || '20:00',
      working_days: [...ALL_WEEK_DAYS],
      custom_break_enabled: false,
      custom_break_start: '13:00',
      custom_break_end: '14:00',
      blocked_dates: [],
      is_schedule_active: true
    };
  };

  const updateDocSched = (doc, patch) => {
    const current = getDocSchedEntry(doc);
    setDoctorSchedules((prev) => ({
      ...prev,
      [doc.id]: {
        ...current,
        ...patch
      }
    }));
  };

  const handleAssignDoctorShiftTemplate = (doc, shiftId) => {
    if (shiftId === 'CUSTOM') {
      updateDocSched(doc, { shift_id: 'CUSTOM', shift_label: 'Custom Timing' });
      return;
    }
    const tpl = shiftTemplates.find((t) => t.id === shiftId);
    if (!tpl) return;
    updateDocSched(doc, {
      shift_id: tpl.id,
      shift_label: tpl.short_label || tpl.name,
      start_time: tpl.start_time,
      end_time: tpl.end_time
    });
  };

  const handleToggleDoctorDay = (doc, dayKey) => {
    const current = getDocSchedEntry(doc);
    const hasDay = current.working_days.includes(dayKey);
    const nextDays = hasDay
      ? current.working_days.filter((d) => d !== dayKey)
      : [...current.working_days, dayKey];
    updateDocSched(doc, { working_days: nextDays });
  };

  const handleAddDoctorBlockedDate = (doc) => {
    const val = blockedDateInputs[doc.id];
    if (!val) return;
    const current = getDocSchedEntry(doc);
    if (!current.blocked_dates.includes(val)) {
      updateDocSched(doc, { blocked_dates: [...current.blocked_dates, val].sort() });
    }
    setBlockedDateInputs((prev) => ({ ...prev, [doc.id]: '' }));
  };

  const handleRemoveDoctorBlockedDate = (doc, dateToRemove) => {
    const current = getDocSchedEntry(doc);
    updateDocSched(doc, {
      blocked_dates: current.blocked_dates.filter((d) => d !== dateToRemove)
    });
  };

  // Staff Shift Roster Helpers
  const getStaffSchedEntry = (usr) => {
    const existing = staffSchedules[usr.id];
    if (existing) {
      return {
        user_id: usr.id,
        shift_id: existing.shift_id || 'shift-fullday',
        shift_label: existing.shift_label || 'Full Day Shift',
        start_time: existing.start_time || '07:00',
        end_time: existing.end_time || '20:00',
        working_days: Array.isArray(existing.working_days) ? existing.working_days : [...ALL_WEEK_DAYS]
      };
    }
    const defTpl = shiftTemplates[0] || DEFAULT_SHIFT_TEMPLATES[0];
    return {
      user_id: usr.id,
      shift_id: defTpl.id,
      shift_label: defTpl.short_label,
      start_time: defTpl.start_time,
      end_time: defTpl.end_time,
      working_days: [...ALL_WEEK_DAYS]
    };
  };

  const updateStaffSched = (usr, patch) => {
    const current = getStaffSchedEntry(usr);
    setStaffSchedules((prev) => ({
      ...prev,
      [usr.id]: {
        ...current,
        ...patch
      }
    }));
  };

  const handleAssignStaffShiftTemplate = (usr, shiftId) => {
    if (shiftId === 'CUSTOM') {
      updateStaffSched(usr, { shift_id: 'CUSTOM', shift_label: 'Custom Shift' });
      return;
    }
    const tpl = shiftTemplates.find((t) => t.id === shiftId);
    if (!tpl) return;
    updateStaffSched(usr, {
      shift_id: tpl.id,
      shift_label: tpl.short_label || tpl.name,
      start_time: tpl.start_time,
      end_time: tpl.end_time
    });
  };

  const handleToggleStaffDay = (usr, dayKey) => {
    const current = getStaffSchedEntry(usr);
    const hasDay = current.working_days.includes(dayKey);
    const nextDays = hasDay
      ? current.working_days.filter((d) => d !== dayKey)
      : [...current.working_days, dayKey];
    updateStaffSched(usr, { working_days: nextDays });
  };

  const [timezone, setTimezone] = useState(settings.timezone || 'Asia/Bahrain');
  const [dateFormat, setDateFormat] = useState(settings.date_format || 'DD/MM/YYYY');
  const [currencyCode, setCurrencyCode] = useState(settings.currency_code || 'BHD');
  const [currencySymbol, setCurrencySymbol] = useState(settings.currency_symbol || 'BD');
  const [currencyDecimals, setCurrencyDecimals] = useState(settings.currency_decimals ?? 3);

  const [readerWsUrl, setReaderWsUrl] = useState(settings.reader_ws_url || 'ws://localhost:5060/SCardRead');
  const [readerRestUrl, setReaderRestUrl] = useState(settings.reader_rest_url || 'http://localhost:5050/api/operation/ReadCard');

  // Global Menu, Header & Footer Background (Solid / Gradient) & Font Color State (Applies Across All Locations)
  const [menuBgMode, setMenuBgMode] = useState(settings.menu_bg_mode || DEFAULT_BRAND_COLORS.menu_bg_mode);
  const [menuBgColor, setMenuBgColor] = useState(settings.menu_bg_color || DEFAULT_BRAND_COLORS.menu_bg_color);
  const [menuBgColorEnd, setMenuBgColorEnd] = useState(settings.menu_bg_color_end || DEFAULT_BRAND_COLORS.menu_bg_color_end);
  const [menuGradientDir, setMenuGradientDir] = useState(settings.menu_gradient_dir || DEFAULT_BRAND_COLORS.menu_gradient_dir);
  const [menuTextColor, setMenuTextColor] = useState(settings.menu_text_color || DEFAULT_BRAND_COLORS.menu_text_color);

  const [headerBgMode, setHeaderBgMode] = useState(settings.header_bg_mode || DEFAULT_BRAND_COLORS.header_bg_mode);
  const [headerBgColor, setHeaderBgColor] = useState(settings.header_bg_color || DEFAULT_BRAND_COLORS.header_bg_color);
  const [headerBgColorEnd, setHeaderBgColorEnd] = useState(settings.header_bg_color_end || DEFAULT_BRAND_COLORS.header_bg_color_end);
  const [headerGradientDir, setHeaderGradientDir] = useState(settings.header_gradient_dir || DEFAULT_BRAND_COLORS.header_gradient_dir);
  const [headerTextColor, setHeaderTextColor] = useState(settings.header_text_color || DEFAULT_BRAND_COLORS.header_text_color);

  const [footerBgMode, setFooterBgMode] = useState(settings.footer_bg_mode || DEFAULT_BRAND_COLORS.footer_bg_mode);
  const [footerBgColor, setFooterBgColor] = useState(settings.footer_bg_color || DEFAULT_BRAND_COLORS.footer_bg_color);
  const [footerBgColorEnd, setFooterBgColorEnd] = useState(settings.footer_bg_color_end || DEFAULT_BRAND_COLORS.footer_bg_color_end);
  const [footerGradientDir, setFooterGradientDir] = useState(settings.footer_gradient_dir || DEFAULT_BRAND_COLORS.footer_gradient_dir);
  const [footerTextColor, setFooterTextColor] = useState(settings.footer_text_color || DEFAULT_BRAND_COLORS.footer_text_color);

  // Sync local color pickers if settings update from DB or cross-branch server pull
  useEffect(() => {
    setMenuBgMode(settings.menu_bg_mode || DEFAULT_BRAND_COLORS.menu_bg_mode);
    setMenuBgColor(settings.menu_bg_color || DEFAULT_BRAND_COLORS.menu_bg_color);
    setMenuBgColorEnd(settings.menu_bg_color_end || DEFAULT_BRAND_COLORS.menu_bg_color_end);
    setMenuGradientDir(settings.menu_gradient_dir || DEFAULT_BRAND_COLORS.menu_gradient_dir);
    setMenuTextColor(settings.menu_text_color || DEFAULT_BRAND_COLORS.menu_text_color);

    setHeaderBgMode(settings.header_bg_mode || DEFAULT_BRAND_COLORS.header_bg_mode);
    setHeaderBgColor(settings.header_bg_color || DEFAULT_BRAND_COLORS.header_bg_color);
    setHeaderBgColorEnd(settings.header_bg_color_end || DEFAULT_BRAND_COLORS.header_bg_color_end);
    setHeaderGradientDir(settings.header_gradient_dir || DEFAULT_BRAND_COLORS.header_gradient_dir);
    setHeaderTextColor(settings.header_text_color || DEFAULT_BRAND_COLORS.header_text_color);

    setFooterBgMode(settings.footer_bg_mode || DEFAULT_BRAND_COLORS.footer_bg_mode);
    setFooterBgColor(settings.footer_bg_color || DEFAULT_BRAND_COLORS.footer_bg_color);
    setFooterBgColorEnd(settings.footer_bg_color_end || DEFAULT_BRAND_COLORS.footer_bg_color_end);
    setFooterGradientDir(settings.footer_gradient_dir || DEFAULT_BRAND_COLORS.footer_gradient_dir);
    setFooterTextColor(settings.footer_text_color || DEFAULT_BRAND_COLORS.footer_text_color);
  }, [
    settings.menu_bg_mode,
    settings.menu_bg_color,
    settings.menu_bg_color_end,
    settings.menu_gradient_dir,
    settings.menu_text_color,
    settings.header_bg_mode,
    settings.header_bg_color,
    settings.header_bg_color_end,
    settings.header_gradient_dir,
    settings.header_text_color,
    settings.footer_bg_mode,
    settings.footer_bg_color,
    settings.footer_bg_color_end,
    settings.footer_gradient_dir,
    settings.footer_text_color
  ]);

  const handleApplyBrandPreset = (preset) => {
    setMenuBgMode(preset.menu.mode);
    setMenuBgColor(preset.menu.start);
    setMenuBgColorEnd(preset.menu.end);
    setMenuGradientDir(preset.menu.dir);
    setMenuTextColor(preset.menu.text);

    setHeaderBgMode(preset.header.mode);
    setHeaderBgColor(preset.header.start);
    setHeaderBgColorEnd(preset.header.end);
    setHeaderGradientDir(preset.header.dir);
    setHeaderTextColor(preset.header.text);

    setFooterBgMode(preset.footer.mode);
    setFooterBgColor(preset.footer.start);
    setFooterBgColorEnd(preset.footer.end);
    setFooterGradientDir(preset.footer.dir);
    setFooterTextColor(preset.footer.text);

    showToast(`Loaded "${preset.name}" into preview. Click Save Settings to apply across all locations.`, 'info');
  };

  const handleResetBrandColors = () => {
    setMenuBgMode(DEFAULT_BRAND_COLORS.menu_bg_mode);
    setMenuBgColor(DEFAULT_BRAND_COLORS.menu_bg_color);
    setMenuBgColorEnd(DEFAULT_BRAND_COLORS.menu_bg_color_end);
    setMenuGradientDir(DEFAULT_BRAND_COLORS.menu_gradient_dir);
    setMenuTextColor(DEFAULT_BRAND_COLORS.menu_text_color);

    setHeaderBgMode(DEFAULT_BRAND_COLORS.header_bg_mode);
    setHeaderBgColor(DEFAULT_BRAND_COLORS.header_bg_color);
    setHeaderBgColorEnd(DEFAULT_BRAND_COLORS.header_bg_color_end);
    setHeaderGradientDir(DEFAULT_BRAND_COLORS.header_gradient_dir);
    setHeaderTextColor(DEFAULT_BRAND_COLORS.header_text_color);

    setFooterBgMode(DEFAULT_BRAND_COLORS.footer_bg_mode);
    setFooterBgColor(DEFAULT_BRAND_COLORS.footer_bg_color);
    setFooterBgColorEnd(DEFAULT_BRAND_COLORS.footer_bg_color_end);
    setFooterGradientDir(DEFAULT_BRAND_COLORS.footer_gradient_dir);
    setFooterTextColor(DEFAULT_BRAND_COLORS.footer_text_color);

    showToast('Reset to Official Al Rabeeh Blue (#1C8DCD). Click Save Settings to persist.', 'info');
  };

  const buildPreviewStyle = (mode, start, end, dir, text) => ({
    background: mode === 'gradient' ? `linear-gradient(${dir}, ${start}, ${end})` : start,
    color: text
  });
  
  const [testingReader, setTestingReader] = useState(false);
  const [readerTestResult, setReaderTestResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  const handleCopy = (text, key, label) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showToast(`Copied ${label} to clipboard`, 'success');
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const [stats, setStats] = useState({
    patients: 0,
    appointments: 0,
    vitals: 0,
    attachments: 0,
    doctors: 0,
    services: 0
  });

  const loadStats = async () => {
    const p = await db.patients.count();
    const a = await db.appointments.count();
    const v = await db.vitals.count();
    const att = await db.attachments.count();
    const d = await db.doctors.count();
    const s = await db.services.count();
    setStats({ patients: p, appointments: a, vitals: v, attachments: att, doctors: d, services: s });
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleApplyRegionalPreset = (preset) => {
    setCurrencyCode(preset.code);
    setCurrencySymbol(preset.symbol);
    setCurrencyDecimals(preset.decimals);
    setTimezone(preset.timezone);
    setDateFormat(preset.dateFormat);
    showToast(`Applied preset for ${preset.country}`, 'info');
  };

  const handleSaveAll = async (e) => {
    if (e) e.preventDefault();
    await updateSettings({
      clinic_name: clinicName,
      clinic_tagline: clinicTagline,
      clinic_logo_url: clinicLogoUrl,
      clinic_phone: clinicPhone,
      clinic_address: clinicAddress,
      clinic_open_time: clinicOpenTime,
      clinic_close_time: clinicCloseTime,
      slot_interval_mins: Number(slotIntervalMins),
      break_enabled: Boolean(breakEnabled),
      break_start_time: breakStartTime,
      break_end_time: breakEndTime,
      break_label: breakLabel,
      shift_templates: shiftTemplates,
      doctor_schedules: doctorSchedules,
      staff_schedules: staffSchedules,
      timezone: timezone,
      date_format: dateFormat,
      currency_code: currencyCode,
      currency_symbol: currencySymbol,
      currency_decimals: Number(currencyDecimals),
      reader_ws_url: readerWsUrl,
      reader_rest_url: readerRestUrl,
      menu_bg_mode: menuBgMode,
      menu_bg_color: menuBgColor,
      menu_bg_color_end: menuBgColorEnd,
      menu_gradient_dir: menuGradientDir,
      menu_text_color: menuTextColor,
      header_bg_mode: headerBgMode,
      header_bg_color: headerBgColor,
      header_bg_color_end: headerBgColorEnd,
      header_gradient_dir: headerGradientDir,
      header_text_color: headerTextColor,
      footer_bg_mode: footerBgMode,
      footer_bg_color: footerBgColor,
      footer_bg_color_end: footerBgColorEnd,
      footer_gradient_dir: footerGradientDir,
      footer_text_color: footerTextColor
    });

    // Also synchronize each doctor's start_time, end_time, shift_id, working_days, and blocked_dates onto db.doctors
    const currentDocs = await db.doctors.toArray();
    for (const doc of currentDocs) {
      const sched = doctorSchedules[doc.id];
      if (sched) {
        const nextStart = sched.start_time || doc.start_time;
        const nextEnd = sched.end_time || doc.end_time;
        const nextShiftId = sched.shift_id || doc.shift_id;
        if (
          doc.start_time !== nextStart ||
          doc.end_time !== nextEnd ||
          doc.shift_id !== nextShiftId ||
          JSON.stringify(doc.working_days || []) !== JSON.stringify(sched.working_days || []) ||
          JSON.stringify(doc.blocked_dates || []) !== JSON.stringify(sched.blocked_dates || [])
        ) {
          const updatedDoc = {
            ...doc,
            start_time: nextStart,
            end_time: nextEnd,
            shift_id: nextShiftId,
            working_days: sched.working_days || [...ALL_WEEK_DAYS],
            blocked_dates: sched.blocked_dates || [],
            updated_at: new Date().toISOString()
          };
          await db.doctors.put(updatedDoc);
          await syncEngine.queueChange('doctors', doc.id, 'UPDATE', updatedDoc);
        }
      }
    }
    await loadDoctorsForSchedules();
  };

  const handleTestReader = async () => {
    setTestingReader(true);
    setReaderTestResult(null);
    try {
      const result = await smartCardService.testConnection({
        wsUrl: readerWsUrl,
        restUrl: readerRestUrl
      });
      setReaderTestResult(result);
      if (result.overall) {
        showToast(result.message, 'success', 6000);
      } else {
        showToast('Local service connection failed. Please ensure CIO GCC CardRead Server is running.', 'error', 6000);
      }
    } catch (err) {
      showToast(`Reader test failed: ${err.message}`, 'error');
    } finally {
      setTestingReader(false);
    }
  };

  const handleExportBackup = async () => {
    const data = {
      exportedAt: new Date().toISOString(),
      settings: await db.settings.toArray(),
      branches: await db.branches.toArray(),
      users: await db.users.toArray(),
      patients: await db.patients.toArray(),
      appointments: await db.appointments.toArray(),
      vitals: await db.vitals.toArray(),
      attachments: await db.attachments.toArray(),
      doctors: await db.doctors.toArray(),
      services: await db.services.toArray()
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AlRabeesh_Dental_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    showToast('Clinic database exported successfully', 'success');
  };

  const subMenuTabs = [
    { id: 'brand_colors', label: 'Menu, Header & Footer Colors', icon: Palette, badge: 'All Locations' },
    { id: 'branches_users', label: 'Branches & Users', icon: Building2, badge: `${branches.length} Br / ${users?.length || 0} Usr` },
    { id: 'clinical_masters', label: 'Clinical Masters & Defaults', icon: Layers, badge: 'Allergies • Alerts • Insurance' },
    { id: 'profile', label: 'Clinic Profile & Theme', icon: Building },
    { id: 'timings', label: 'Operating Hours, Breaks & Doctor Schedules', icon: Clock, badge: 'Shifts' },
    { id: 'localization', label: 'Gulf & India Localization', icon: Globe },
    { id: 'hardware', label: 'Smart Card Hardware & Drivers', icon: CreditCard, badge: cardReaderStatus },
    { id: 'database', label: 'Database & Sync', icon: Database, badge: `${pendingSyncCount} pending` },
  ];

  return (
    <div className="w-full flex justify-center">
      <div className="space-y-4 w-full max-w-[1720px] px-2 sm:px-4 lg:px-6 py-2">
        
        {/* Settings Master Navigation Bar / Sub-Menu with Visible Horizontal Scroller & Arrow Controls */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {canScrollTabsLeft && (
              <button
                type="button"
                onClick={() => scrollSubMenuBy(-280)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs shrink-0 transition cursor-pointer"
                title="Scroll Settings Tabs Left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <div
              ref={subMenuScrollRef}
              onScroll={updateSubMenuScrollArrows}
              onWheel={(e) => {
                if (subMenuScrollRef.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                  const el = subMenuScrollRef.current;
                  if (el.scrollWidth > el.clientWidth) {
                    el.scrollLeft += e.deltaY;
                  }
                }
              }}
              className="flex items-center gap-2.5 overflow-x-auto pb-2 min-w-0 flex-1 settings-x-scroller scroll-smooth"
            >
              {subMenuTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={(e) => {
                      setSubTab(tab.id);
                      e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                        isActive 
                          ? 'bg-white/20 text-white' 
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}>
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {canScrollTabsRight && (
              <button
                type="button"
                onClick={() => scrollSubMenuBy(280)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs shrink-0 transition cursor-pointer"
                title="Scroll Settings Tabs Right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {subTab !== 'branches_users' && (
            <button
              type="button"
              onClick={handleSaveAll}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition shrink-0 cursor-pointer self-end md:self-auto"
            >
              Save Settings
            </button>
          )}
        </div>

        {/* 0. SUB-TAB: GLOBAL MENU, HEADER & FOOTER COLORS & GRADIENTS */}
        {subTab === 'brand_colors' && (
          <form onSubmit={handleSaveAll} className="space-y-4">
            {/* Global Sync Banner */}
            <div
              style={buildPreviewStyle(menuBgMode, menuBgColor, menuBgColorEnd, menuGradientDir, menuTextColor)}
              className="rounded-2xl p-5 shadow-md border border-black/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all duration-200"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Palette className="w-5 h-5 shrink-0" />
                  <h2 className="font-extrabold text-base sm:text-lg tracking-tight">
                    Global Menu, Header & Footer Color Studio
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/20 border border-white/30">
                    Synced Across All {branches.length} Clinic Locations
                  </span>
                </div>
                <p className="text-xs opacity-90 max-w-3xl">
                  Configure Solid or Linear Gradient background colors and Font colors for the Navigation Menu Bar, Top Header Bar, and Bottom Footer Bar. Once saved, the entire application across Manama, Riffa, Seef, Muharraq, and all future branches automatically runs under these colors.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetBrandColors}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Al Rabeeh Blue (#1C8DCD)</span>
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-white text-[#0a2540] hover:bg-slate-100 font-extrabold text-xs shadow-md flex items-center gap-1.5 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Save & Apply for All Locations</span>
                </button>
              </div>
            </div>

            {/* 1-Click Brand Presets */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#1C8DCD]" />
                  <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Quick Multi-Location Brand Presets (Solid & Gradient)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">Click any preset to preview, then Save</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {BRAND_COLOR_PRESETS.map((preset) => {
                  const swatchBg =
                    preset.menu.mode === 'gradient'
                      ? `linear-gradient(${preset.menu.dir}, ${preset.menu.start}, ${preset.menu.end})`
                      : preset.menu.start;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyBrandPreset(preset)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 bg-slate-50/70 dark:bg-slate-800/60 text-left transition group cursor-pointer space-y-2"
                    >
                      <div
                        style={{ background: swatchBg, color: preset.menu.text }}
                        className="h-9 rounded-lg px-2.5 flex items-center justify-between text-[11px] font-extrabold shadow-xs border border-black/10"
                      >
                        <span>Aa Menu</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/20 text-[9px] uppercase">
                          {preset.menu.mode}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[11px] text-slate-800 dark:text-slate-100 truncate">
                          {preset.name}
                        </span>
                        <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 shrink-0">
                          {preset.badge}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Zone Configuration Cards: Menu Bar, Header Bar, Footer Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* ZONE 1: NAVIGATION MENU BAR */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border-2 border-[#1C8DCD]/40 dark:border-sky-800/60 shadow-sm space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1C8DCD]">
                      Zone 1 • Primary Navigation & Banners
                    </span>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Menu Bar Background & Font
                    </h3>
                  </div>
                  <div
                    style={buildPreviewStyle(menuBgMode, menuBgColor, menuBgColorEnd, menuGradientDir, menuTextColor)}
                    className="px-3 py-1.5 rounded-lg font-extrabold text-[11px] shadow-xs border border-black/10"
                  >
                    Menu Aa
                  </div>
                </div>

                {/* Solid vs Gradient Mode */}
                <div>
                  <label className="block font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5 text-[10px]">
                    Background Fill Style
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMenuBgMode('solid')}
                      className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer ${
                        menuBgMode === 'solid'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Solid Color
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuBgMode('gradient')}
                      className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        menuBgMode === 'gradient'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Linear Gradient</span>
                    </button>
                  </div>
                </div>

                {/* Primary Bg Color */}
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                    {menuBgMode === 'gradient' ? 'Gradient Start Color' : 'Menu Background Color'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={menuBgColor}
                      onChange={(e) => setMenuBgColor(e.target.value)}
                      className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={menuBgColor}
                      onChange={(e) => setMenuBgColor(e.target.value)}
                      placeholder="#1C8DCD"
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Gradient End Color + Direction */}
                {menuBgMode === 'gradient' && (
                  <div className="p-3 rounded-xl bg-sky-50/60 dark:bg-slate-800/70 border border-sky-200/70 dark:border-slate-700 space-y-3">
                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                        Gradient End Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={menuBgColorEnd}
                          onChange={(e) => setMenuBgColorEnd(e.target.value)}
                          className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                        />
                        <input
                          type="text"
                          value={menuBgColorEnd}
                          onChange={(e) => setMenuBgColorEnd(e.target.value)}
                          placeholder="#0A2540"
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                        Gradient Angle / Direction
                      </label>
                      <select
                        value={menuGradientDir}
                        onChange={(e) => setMenuGradientDir(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                      >
                        {GRADIENT_DIRECTIONS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Menu Font Color */}
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                    Menu Font / Icon Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={menuTextColor}
                      onChange={(e) => setMenuTextColor(e.target.value)}
                      className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={menuTextColor}
                      onChange={(e) => setMenuTextColor(e.target.value)}
                      placeholder="#FFFFFF"
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* ZONE 2: TOP HEADER BAR */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Zone 2 • Top Brand & Branch Header
                    </span>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Header Bar Background & Font
                    </h3>
                  </div>
                  <div
                    style={buildPreviewStyle(headerBgMode, headerBgColor, headerBgColorEnd, headerGradientDir, headerTextColor)}
                    className="px-3 py-1.5 rounded-lg font-extrabold text-[11px] shadow-xs border border-slate-300 dark:border-slate-700"
                  >
                    Header Aa
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5 text-[10px]">
                    Background Fill Style
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHeaderBgMode('solid')}
                      className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer ${
                        headerBgMode === 'solid'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Solid Color
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeaderBgMode('gradient')}
                      className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        headerBgMode === 'gradient'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Linear Gradient</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                    {headerBgMode === 'gradient' ? 'Gradient Start Color' : 'Header Background Color'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={headerBgColor}
                      onChange={(e) => setHeaderBgColor(e.target.value)}
                      className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={headerBgColor}
                      onChange={(e) => setHeaderBgColor(e.target.value)}
                      placeholder="#FFFFFF"
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {headerBgMode === 'gradient' && (
                  <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-slate-800/70 border border-indigo-200/70 dark:border-slate-700 space-y-3">
                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                        Gradient End Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={headerBgColorEnd}
                          onChange={(e) => setHeaderBgColorEnd(e.target.value)}
                          className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                        />
                        <input
                          type="text"
                          value={headerBgColorEnd}
                          onChange={(e) => setHeaderBgColorEnd(e.target.value)}
                          placeholder="#F0F9FF"
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                        Gradient Angle / Direction
                      </label>
                      <select
                        value={headerGradientDir}
                        onChange={(e) => setHeaderGradientDir(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                      >
                        {GRADIENT_DIRECTIONS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                    Header Font Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={headerTextColor}
                      onChange={(e) => setHeaderTextColor(e.target.value)}
                      className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={headerTextColor}
                      onChange={(e) => setHeaderTextColor(e.target.value)}
                      placeholder="#0F172A"
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* ZONE 3: BOTTOM FOOTER BAR */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Zone 3 • Release Stamp & Status Footer
                    </span>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Footer Bar Background & Font
                    </h3>
                  </div>
                  <div
                    style={buildPreviewStyle(footerBgMode, footerBgColor, footerBgColorEnd, footerGradientDir, footerTextColor)}
                    className="px-3 py-1.5 rounded-lg font-extrabold text-[11px] shadow-xs border border-slate-300 dark:border-slate-700"
                  >
                    Footer Aa
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5 text-[10px]">
                    Background Fill Style
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFooterBgMode('solid')}
                      className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer ${
                        footerBgMode === 'solid'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Solid Color
                    </button>
                    <button
                      type="button"
                      onClick={() => setFooterBgMode('gradient')}
                      className={`py-2 px-3 rounded-xl font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        footerBgMode === 'gradient'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Linear Gradient</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                    {footerBgMode === 'gradient' ? 'Gradient Start Color' : 'Footer Background Color'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={footerBgColor}
                      onChange={(e) => setFooterBgColor(e.target.value)}
                      className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={footerBgColor}
                      onChange={(e) => setFooterBgColor(e.target.value)}
                      placeholder="#FFFFFF"
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {footerBgMode === 'gradient' && (
                  <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-slate-800/70 border border-emerald-200/70 dark:border-slate-700 space-y-3">
                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                        Gradient End Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={footerBgColorEnd}
                          onChange={(e) => setFooterBgColorEnd(e.target.value)}
                          className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                        />
                        <input
                          type="text"
                          value={footerBgColorEnd}
                          onChange={(e) => setFooterBgColorEnd(e.target.value)}
                          placeholder="#F8FAFC"
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                        Gradient Angle / Direction
                      </label>
                      <select
                        value={footerGradientDir}
                        onChange={(e) => setFooterGradientDir(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                      >
                        {GRADIENT_DIRECTIONS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1 text-[10px]">
                    Footer Font Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={footerTextColor}
                      onChange={(e) => setFooterTextColor(e.target.value)}
                      className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      value={footerTextColor}
                      onChange={(e) => setFooterTextColor(e.target.value)}
                      placeholder="#475569"
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* LIVE INTERACTIVE MULTI-LOCATION APPLICATION SHELL PREVIEW */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Live Full-Application Shell Preview (Header + Menu + Footer)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Preview how your Header, Navigation Menu, Module Banners, and Footer look before saving for all locations.
                  </p>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer transition self-start sm:self-auto"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Save & Apply Across All Locations</span>
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden border-2 border-slate-200 dark:border-slate-700 shadow-inner">
                {/* Preview Header */}
                <div
                  style={buildPreviewStyle(headerBgMode, headerBgColor, headerBgColorEnd, headerGradientDir, headerTextColor)}
                  className="px-4 py-2.5 flex items-center justify-between border-b border-black/10 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {clinicLogoUrl && (
                      <img src={clinicLogoUrl} alt="Logo" className="h-7 w-auto object-contain rounded bg-white p-0.5" />
                    )}
                    <div>
                      <div className="font-extrabold text-xs leading-tight">{clinicName || 'Al Rabeeh Dental & Orthodontic Center'}</div>
                      <div className="text-[10px] opacity-75">{clinicTagline || 'Multi-Branch Clinical EMRS'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-black/5 border border-current/15">
                      📍 All Locations ({branches.length} Branches)
                    </span>
                    <span className="hidden sm:inline px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-extrabold">
                      CPR Ready
                    </span>
                  </div>
                </div>

                {/* Preview Menu Bar */}
                <div
                  style={buildPreviewStyle(menuBgMode, menuBgColor, menuBgColorEnd, menuGradientDir, menuTextColor)}
                  className="px-4 py-2 flex flex-wrap items-center gap-2 text-xs shadow-sm"
                >
                  <span className="px-3 py-1.5 rounded-xl bg-white text-[#0a2540] font-extrabold shadow-xs">
                    Dashboard
                  </span>
                  <span className="px-3 py-1.5 rounded-xl font-bold opacity-95 hover:bg-white/15">
                    Dental & Ortho Cases
                  </span>
                  <span className="px-3 py-1.5 rounded-xl font-bold opacity-95 hover:bg-white/15">
                    Appointments
                  </span>
                  <span className="px-3 py-1.5 rounded-xl font-bold opacity-95 hover:bg-white/15">
                    Follow-ups
                  </span>
                  <span className="px-3 py-1.5 rounded-xl font-bold opacity-95 hover:bg-white/15">
                    Collections
                  </span>
                  <span className="px-3 py-1.5 rounded-xl font-bold opacity-95 hover:bg-white/15">
                    Audit & Versions
                  </span>
                </div>

                {/* Preview Body Workspace */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>Active Clinical Workspace Content Area (Light / Dark Mode independent)</span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    Menu: {menuBgMode === 'gradient' ? `${menuBgColor} → ${menuBgColorEnd}` : menuBgColor} | Text: {menuTextColor}
                  </span>
                </div>

                {/* Preview Footer */}
                <div
                  style={buildPreviewStyle(footerBgMode, footerBgColor, footerBgColorEnd, footerGradientDir, footerTextColor)}
                  className="px-4 py-2.5 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-2 font-bold">
                    <span>Al Rabeeh Dental & Orthodontic EMRS</span>
                    <span
                      style={buildPreviewStyle(menuBgMode, menuBgColor, menuBgColorEnd, menuGradientDir, menuTextColor)}
                      className="px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold"
                    >
                      v1.2.0
                    </span>
                    <span className="opacity-80">• Synced Across All Locations</span>
                  </div>
                  <span className="font-semibold opacity-90">Powered By SaNDS Lab</span>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* 1. SUB-TAB: BRANCHES & USERS */}
        {subTab === 'branches_users' && (
          <BranchesAndUsersView />
        )}

        {/* 2. SUB-TAB: CLINIC PROFILE & THEME */}
        {subTab === 'profile' && (
          <form onSubmit={handleSaveAll} className="space-y-4">
            
            {/* Master Clinic Logo & Branding Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Clinic Brand Logo & Emblem</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Live Sync
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Upload your clinic logo to appear on the top navigation bar, patient records, and printed prescriptions
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetToDefaultLogo}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    title="Restore default Al Rabeesh logo"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Default Logo</span>
                  </button>
                  {clinicLogoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Logo Grid: Previews on Left, Uploader on Right */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                
                {/* Left: Dual Theme Live Previews */}
                <div className="lg:col-span-6 space-y-3">
                  <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Live Appearance Preview
                  </span>

                  {/* 1. Light Mode Preview */}
                  <div className="p-3.5 rounded-xl bg-white border border-slate-250 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                      <span className="flex items-center gap-1">
                        <Sun className="w-3.5 h-3.5 text-amber-500" /> Light Navbar Header
                      </span>
                      <span className="text-[10px] text-slate-400 font-normal">Day Mode</span>
                    </div>
                    <div className="flex items-center gap-3 p-2 bg-slate-50/80 rounded-lg border border-slate-150">
                      {clinicLogoUrl ? (
                        <div className="h-10 px-2.5 py-1 bg-white rounded-lg border border-slate-200 shadow-2xs flex items-center justify-center">
                          <img 
                            src={clinicLogoUrl} 
                            alt="Clinic Logo Preview" 
                            className="h-8 max-h-8 w-auto max-w-[130px] object-contain"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                          <Sparkles className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm tracking-tight text-slate-900">
                            {clinicName ? clinicName.toUpperCase() : 'AL RABEEH'}
                          </span>
                          <span className="px-1.5 py-0.2 text-[9px] font-bold uppercase bg-blue-100 text-blue-700 rounded-full">
                            Dental Center
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                          {clinicTagline || 'Bahrain & GCC Smart Card Integrated System'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 2. Dark Mode Preview */}
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                      <span className="flex items-center gap-1">
                        <Moon className="w-3.5 h-3.5 text-indigo-400" /> Dark Navbar Header
                      </span>
                      <span className="text-[10px] text-slate-500 font-normal">Operatory Night Mode</span>
                    </div>
                    <div className="flex items-center gap-3 p-2 bg-slate-800/80 rounded-lg border border-slate-700/60">
                      {clinicLogoUrl ? (
                        <div className="h-10 px-2.5 py-1 bg-slate-850 rounded-lg border border-slate-700 shadow-2xs flex items-center justify-center">
                          <img 
                            src={clinicLogoUrl} 
                            alt="Clinic Logo Preview" 
                            className="h-8 max-h-8 w-auto max-w-[130px] object-contain"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                          <Sparkles className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm tracking-tight text-white">
                            {clinicName ? clinicName.toUpperCase() : 'AL RABEEH'}
                          </span>
                          <span className="px-1.5 py-0.2 text-[9px] font-bold uppercase bg-blue-900/60 text-blue-300 rounded-full border border-blue-800">
                            Dental Center
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate max-w-[240px]">
                          {clinicTagline || 'Bahrain & GCC Smart Card Integrated System'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Upload & URL Configuration */}
                <div className="lg:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Change Logo Image
                    </span>

                    {/* Mode Toggle */}
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setLogoInputMode('upload')}
                        className={`px-2.5 py-1 rounded-md transition ${
                          logoInputMode === 'upload' 
                            ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs' 
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Upload File
                      </button>
                      <button
                        type="button"
                        onClick={() => setLogoInputMode('url')}
                        className={`px-2.5 py-1 rounded-md transition ${
                          logoInputMode === 'url' 
                            ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs' 
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Image URL
                      </button>
                    </div>
                  </div>

                  {uploadError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{uploadError}</span>
                    </div>
                  )}

                  {logoInputMode === 'upload' ? (
                    <div>
                      <label 
                        htmlFor="clinic-logo-file-input"
                        className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-blue-250 dark:border-blue-800/80 hover:border-blue-500 dark:hover:border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/80 dark:hover:bg-blue-950/40 rounded-2xl cursor-pointer transition text-center group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform">
                          <UploadCloud className="w-6 h-6" />
                        </div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {isUploadingLogo ? 'Processing image...' : 'Click to browse or drop clinic logo here'}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Supported formats: PNG, SVG, JPG, WebP (Max 2.5MB)
                        </span>
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold mt-2 px-2 py-0.5 rounded-full bg-blue-100/60 dark:bg-blue-900/40">
                          Recommended size: 240×60px transparent PNG
                        </span>
                      </label>
                      <input
                        id="clinic-logo-file-input"
                        type="file"
                        accept="image/png, image/jpeg, image/jpg, image/webp, image/svg+xml"
                        onChange={handleLogoFileUpload}
                        className="hidden"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-750 text-xs">
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300">
                        External Logo URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          placeholder="https://example.com/logo.png or /logo.png"
                          value={customLogoUrlInput}
                          onChange={(e) => setCustomLogoUrlInput(e.target.value)}
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border rounded-xl font-mono text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={handleApplyLogoUrl}
                          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-xs transition cursor-pointer"
                        >
                          Apply URL
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Enter a direct link to any hosted clinic logo image (e.g. from your web server or CDN).
                      </p>
                    </div>
                  )}

                  {/* Logo Source / Status indicator */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1.5 font-medium">
                      <FileImage className="w-3.5 h-3.5 text-blue-500" />
                      <span>Current Logo Source:</span>
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-200 truncate max-w-[200px]">
                      {clinicLogoUrl ? (clinicLogoUrl.startsWith('data:') ? 'Custom Upload (Base64)' : clinicLogoUrl) : 'No Logo Set'}
                    </span>
                  </div>
                </div>

              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Clinic Identity Profile */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3.5 text-xs">
                <div className="flex items-center gap-2">
                  <Building className="w-4 h-4 text-blue-600" />
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Dental Clinic Identity
                  </h3>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Clinic Name
                  </label>
                  <input
                    type="text"
                    value={clinicName}
                    onChange={(e) => setClinicName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Tagline / Subtitle
                  </label>
                  <input
                    type="text"
                    value={clinicTagline}
                    onChange={(e) => setClinicTagline(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Contact Phone
                    </label>
                    <input
                      type="text"
                      value={clinicPhone}
                      onChange={(e) => setClinicPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Main Address
                    </label>
                    <input
                      type="text"
                      value={clinicAddress}
                      onChange={(e) => setClinicAddress(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Theme & Display Mode */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3.5 text-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Sun className="w-4 h-4 text-amber-500" />
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Application Theme
                    </h3>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mb-4">
                    Switch between Clean Light Mode and Dark Mode for high-contrast operatory lighting.
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => toggleTheme('light')}
                      className={`p-3 rounded-2xl flex flex-col items-center justify-center gap-2 font-bold border transition ${
                        theme === 'light' 
                          ? 'bg-blue-50 border-blue-500 text-blue-800 dark:bg-blue-950/40 ring-2 ring-blue-500/20 shadow-xs' 
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Sun className="w-5 h-5 text-amber-500" />
                      <span>Light Theme</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTheme('dark')}
                      className={`p-3 rounded-2xl flex flex-col items-center justify-center gap-2 font-bold border transition ${
                        theme === 'dark' 
                          ? 'bg-blue-50 border-blue-500 text-blue-800 dark:bg-blue-950/40 ring-2 ring-blue-500/20 shadow-xs' 
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Moon className="w-5 h-5 text-indigo-400" />
                      <span>Dark Theme</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setSubTab('brand_colors')}
                    className="w-full py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 text-[#1C8DCD] dark:text-sky-300 border border-[#1C8DCD]/30 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Palette className="w-4 h-4" />
                    <span>Customize Menu, Header & Footer Colors / Gradients</span>
                  </button>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save Profile & Branding Settings</span>
                  </button>
                </div>
              </div>

            </div>
          </form>
        )}

        {/* 3. SUB-TAB: OPERATING HOURS, BREAKS & DOCTOR/STAFF SHIFT SCHEDULES */}
        {subTab === 'timings' && (
          <form onSubmit={handleSaveAll} className="space-y-4">
            {/* Inner Navigation Bar inside Operating Hours & Breaks */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimingsSubSection('doctor_schedules')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                    timingsSubSection === 'doctor_schedules'
                      ? 'bg-[#1C8DCD] text-white shadow-md shadow-sky-500/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Stethoscope className="w-4 h-4" />
                  <span>Doctors Schedules (Calendar Blocking)</span>
                  <span className="px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-black">
                    {allDoctorsList.length} Docs
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTimingsSubSection('staff_shifts')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                    timingsSubSection === 'staff_shifts'
                      ? 'bg-[#1C8DCD] text-white shadow-md shadow-sky-500/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Staff Shifts Roster</span>
                  <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/15 text-[10px] font-black">
                    {(users || []).filter((u) => u.role !== 'DOCTOR').length} Staff
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTimingsSubSection('shift_templates')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                    timingsSubSection === 'shift_templates'
                      ? 'bg-[#1C8DCD] text-white shadow-md shadow-sky-500/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Create / Manage Shifts</span>
                  <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/15 text-[10px] font-black">
                    {shiftTemplates.length} Shifts
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTimingsSubSection('clinic_hours')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                    timingsSubSection === 'clinic_hours'
                      ? 'bg-[#1C8DCD] text-white shadow-md shadow-sky-500/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>Clinic Hours & Break Window</span>
                </button>
              </div>

              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition cursor-pointer self-end lg:self-auto shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Save Shifts & Enforce Calendar Blocking</span>
              </button>
            </div>

            {/* SUB-SECTION A: DOCTORS SCHEDULES & STRICT CALENDAR BLOCKING */}
            {timingsSubSection === 'doctor_schedules' && (
              <div className="space-y-4">
                <div className="bg-gradient-to-r from-[#0a2540] to-[#1C8DCD] text-white rounded-2xl p-5 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-300" />
                      <h3 className="font-extrabold text-base">
                        Doctors Shift Schedules & Automatic Calendar Blocking
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-extrabold uppercase">
                        Strict Protection For All Users
                      </span>
                    </div>
                    <p className="text-xs text-sky-100 max-w-3xl">
                      Assign Morning (7:00 AM – 2:00 PM), Evening (2:00 PM – 8:00 PM), Full Day (7:00 AM – 8:00 PM), or Custom shifts to each doctor. Any calendar slot outside a doctor's active shift, on an unchecked off-day, or on a blocked leave date is strictly locked and cannot be booked or rescheduled by any user.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={scheduleBranchFilter}
                      onChange={(e) => setScheduleBranchFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-white/15 border border-white/30 text-white text-xs font-bold cursor-pointer focus:outline-none"
                    >
                      <option value="ALL" className="text-slate-900">All Clinic Branches ({allDoctorsList.length} Doctors)</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id} className="text-slate-900">
                          {b.name} ({b.code})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setTimingsSubSection('shift_templates')}
                      className="px-3 py-2 rounded-xl bg-white text-[#0a2540] hover:bg-sky-50 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#1C8DCD]" />
                      <span>Create New Shift</span>
                    </button>
                  </div>
                </div>

                {/* Shift Quick Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {shiftTemplates.map((tpl) => {
                    const assignedDocsCount = allDoctorsList.filter(
                      (d) => getDocSchedEntry(d).shift_id === tpl.id
                    ).length;
                    return (
                      <div
                        key={tpl.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between gap-2"
                        style={{ borderLeft: `5px solid ${tpl.color || '#0284C7'}` }}
                      >
                        <div className="min-w-0">
                          <span className="font-extrabold text-xs text-slate-900 dark:text-white block truncate">
                            {tpl.short_label || tpl.name}
                          </span>
                          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                            {formatTime12h(tpl.start_time)} – {formatTime12h(tpl.end_time)}
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-black text-xs shrink-0">
                          {assignedDocsCount} Doc{assignedDocsCount === 1 ? '' : 's'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Doctors Schedule Cards */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {allDoctorsList
                    .filter((doc) => scheduleBranchFilter === 'ALL' || doc.primary_branch_id === scheduleBranchFilter)
                    .map((doc) => {
                      const sched = getDocSchedEntry(doc);
                      const docBranch = branches.find((b) => b.id === doc.primary_branch_id);
                      const activeTpl = shiftTemplates.find((t) => t.id === sched.shift_id);
                      const badgeColor = activeTpl?.color || doc.color_tag || '#0284C7';

                      return (
                        <div
                          key={doc.id}
                          className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs"
                          style={{ borderTop: `4px solid ${badgeColor}` }}
                        >
                          {/* Doctor Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-3">
                              <img
                                src={doc.photo_url || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=200&auto=format&fit=crop&q=80'}
                                alt={doc.name}
                                className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                                    {doc.name}
                                  </h4>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                                    {doc.chair_number}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {doc.specialty} • <span className="font-bold text-slate-700 dark:text-slate-300">{docBranch?.name?.replace('Al Rabeeh ', '') || 'Main Branch'}</span>
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-col items-start sm:items-end gap-1">
                              <span
                                style={{ backgroundColor: `${badgeColor}18`, color: badgeColor, borderColor: `${badgeColor}45` }}
                                className="px-2.5 py-1 rounded-xl border font-extrabold text-[11px] flex items-center gap-1.5"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>{activeTpl?.short_label || 'Custom Shift'}: {formatTime12h(sched.start_time)} – {formatTime12h(sched.end_time)}</span>
                              </span>
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>Slots outside {formatTime12h(sched.start_time)}–{formatTime12h(sched.end_time)} Blocked</span>
                              </span>
                            </div>
                          </div>

                          {/* Shift Selector & Custom Start / End Times */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-bold uppercase text-slate-500 dark:text-slate-400 mb-1 text-[10px]">
                                Assigned Shift Template
                              </label>
                              <select
                                value={sched.shift_id}
                                onChange={(e) => handleAssignDoctorShiftTemplate(doc, e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white cursor-pointer"
                              >
                                {shiftTemplates.map((tpl) => (
                                  <option key={tpl.id} value={tpl.id}>
                                    {tpl.short_label} ({formatTime12h(tpl.start_time)} – {formatTime12h(tpl.end_time)})
                                  </option>
                                ))}
                                <option value="CUSTOM">Custom Doctor Timing</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold uppercase text-slate-500 dark:text-slate-400 mb-1 text-[10px]">
                                Shift Start Time ({formatTime12h(sched.start_time)})
                              </label>
                              <input
                                type="time"
                                value={sched.start_time}
                                onChange={(e) =>
                                  updateDocSched(doc, {
                                    shift_id: 'CUSTOM',
                                    shift_label: 'Custom Timing',
                                    start_time: e.target.value
                                  })
                                }
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                              />
                            </div>

                            <div>
                              <label className="block font-bold uppercase text-slate-500 dark:text-slate-400 mb-1 text-[10px]">
                                Shift End Time ({formatTime12h(sched.end_time)})
                              </label>
                              <input
                                type="time"
                                value={sched.end_time}
                                onChange={(e) =>
                                  updateDocSched(doc, {
                                    shift_id: 'CUSTOM',
                                    shift_label: 'Custom Timing',
                                    end_time: e.target.value
                                  })
                                }
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>

                          {/* Weekly Active Days Selector (Unchecked Days Block Entire Doctor Calendar) */}
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="font-bold uppercase text-slate-500 dark:text-slate-400 text-[10px]">
                                Active Duty Days (Unchecked Days = Blocked Off-Day on Calendar)
                              </label>
                              <span className="text-[10px] font-bold text-slate-400">
                                {sched.working_days.length}/7 Days Active
                              </span>
                            </div>
                            <div className="grid grid-cols-7 gap-1.5">
                              {WEEKDAY_META.map((day) => {
                                const isWorking = sched.working_days.includes(day.key);
                                return (
                                  <button
                                    key={day.key}
                                    type="button"
                                    onClick={() => handleToggleDoctorDay(doc, day.key)}
                                    className={`py-1.5 px-1 rounded-xl font-extrabold text-[11px] border transition cursor-pointer ${
                                      isWorking
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 line-through'
                                    }`}
                                    title={isWorking ? `${day.label}: Active Shift` : `${day.label}: Off-Day (Calendar Blocked)`}
                                  >
                                    {day.short}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Optional Doctor Personal Break + Specific Leave / Blocked Dates */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            {/* Personal Shift Break */}
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                              <label className="flex items-center justify-between cursor-pointer">
                                <span className="font-bold text-[11px] text-slate-700 dark:text-slate-200">
                                  Doctor Personal Shift Break
                                </span>
                                <input
                                  type="checkbox"
                                  checked={sched.custom_break_enabled}
                                  onChange={(e) => updateDocSched(doc, { custom_break_enabled: e.target.checked })}
                                  className="rounded text-blue-600 cursor-pointer"
                                />
                              </label>
                              {sched.custom_break_enabled && (
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="time"
                                    value={sched.custom_break_start}
                                    onChange={(e) => updateDocSched(doc, { custom_break_start: e.target.value })}
                                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-[11px]"
                                  />
                                  <input
                                    type="time"
                                    value={sched.custom_break_end}
                                    onChange={(e) => updateDocSched(doc, { custom_break_end: e.target.value })}
                                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-[11px]"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Blocked / Leave Dates */}
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                              <span className="font-bold text-[11px] text-slate-700 dark:text-slate-200 block">
                                Block Specific Leave / Off Dates
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="date"
                                  value={blockedDateInputs[doc.id] || ''}
                                  onChange={(e) =>
                                    setBlockedDateInputs((prev) => ({ ...prev, [doc.id]: e.target.value }))
                                  }
                                  className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddDoctorBlockedDate(doc)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
                                >
                                  Block
                                </button>
                              </div>
                              {sched.blocked_dates.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {sched.blocked_dates.map((dt) => (
                                    <span
                                      key={dt}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 text-[10px] font-bold border border-rose-200 dark:border-rose-800"
                                    >
                                      <span>{dt}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveDoctorBlockedDate(doc, dt)}
                                        className="hover:text-rose-600 font-black cursor-pointer"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* SUB-SECTION B: STAFF SHIFTS ROSTER */}
            {timingsSubSection === 'staff_shifts' && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-[#1C8DCD]" />
                      <span>Clinic Staff Duty Shifts Roster (Receptionists, Branch Admins & Nurses)</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Assign Morning (7:00 AM – 2:00 PM), Evening (2:00 PM – 8:00 PM), Full Day (7:00 AM – 8:00 PM), or Custom duty shifts to clinic staff across all locations.
                    </p>
                  </div>

                  <select
                    value={scheduleBranchFilter}
                    onChange={(e) => setScheduleBranchFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="ALL">All Locations</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2.5">
                  {(users || [])
                    .filter((u) => u.role !== 'DOCTOR')
                    .filter((u) => scheduleBranchFilter === 'ALL' || !u.branch_id || u.branch_id === scheduleBranchFilter)
                    .map((usr) => {
                      const stSched = getStaffSchedEntry(usr);
                      const usrBranch = branches.find((b) => b.id === usr.branch_id);
                      const matchedTpl = shiftTemplates.find((t) => t.id === stSched.shift_id);

                      return (
                        <div
                          key={usr.id}
                          className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                        >
                          <div className="lg:col-span-4">
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                                {usr.full_name}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-extrabold text-[10px]">
                                {usr.role}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500">
                              @{usr.username} • {usrBranch ? usrBranch.name : 'HQ / All Branches'}
                            </span>
                          </div>

                          <div className="lg:col-span-3">
                            <select
                              value={stSched.shift_id}
                              onChange={(e) => handleAssignStaffShiftTemplate(usr, e.target.value)}
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white cursor-pointer"
                            >
                              {shiftTemplates.map((tpl) => (
                                <option key={tpl.id} value={tpl.id}>
                                  {tpl.short_label} ({formatTime12h(tpl.start_time)} – {formatTime12h(tpl.end_time)})
                                </option>
                              ))}
                              <option value="CUSTOM">Custom Timing</option>
                            </select>
                          </div>

                          <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                            <input
                              type="time"
                              value={stSched.start_time}
                              onChange={(e) =>
                                updateStaffSched(usr, {
                                  shift_id: 'CUSTOM',
                                  shift_label: 'Custom Shift',
                                  start_time: e.target.value
                                })
                              }
                              className="px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-[11px]"
                            />
                            <input
                              type="time"
                              value={stSched.end_time}
                              onChange={(e) =>
                                updateStaffSched(usr, {
                                  shift_id: 'CUSTOM',
                                  shift_label: 'Custom Shift',
                                  end_time: e.target.value
                                })
                              }
                              className="px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-[11px]"
                            />
                          </div>

                          <div className="lg:col-span-3 flex items-center justify-between gap-1">
                            {WEEKDAY_META.map((d) => {
                              const active = stSched.working_days.includes(d.key);
                              return (
                                <button
                                  key={d.key}
                                  type="button"
                                  onClick={() => handleToggleStaffDay(usr, d.key)}
                                  className={`flex-1 py-1.5 rounded-lg font-extrabold text-[10px] border cursor-pointer transition ${
                                    active
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-slate-200/70 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 line-through'
                                  }`}
                                  title={`${d.label} (${matchedTpl?.short_label || 'Shift'})`}
                                >
                                  {d.short.slice(0, 2)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* SUB-SECTION C: CREATE & MANAGE SHIFT TEMPLATES */}
            {timingsSubSection === 'shift_templates' && (
              <div className="space-y-4 text-xs">
                {/* Create New Shift Card */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <Plus className="w-4 h-4 text-[#1C8DCD]" />
                        <span>Create New Shift Template (For Doctors & Staff)</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Create reusable shift definitions such as Morning (7:00 AM – 2:00 PM), Evening (2:00 PM – 8:00 PM), Full Day (7:00 AM – 8:00 PM), or Ramadan / Weekend shifts.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setNewShiftName('Morning Shift');
                          setNewShiftStart('07:00');
                          setNewShiftEnd('14:00');
                          setNewShiftColor('#0284C7');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold text-[11px] cursor-pointer"
                      >
                        7 AM – 2 PM
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewShiftName('Evening Shift');
                          setNewShiftStart('14:00');
                          setNewShiftEnd('20:00');
                          setNewShiftColor('#7C3AED');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-bold text-[11px] cursor-pointer"
                      >
                        2 PM – 8 PM
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewShiftName('Full Day Shift');
                          setNewShiftStart('07:00');
                          setNewShiftEnd('20:00');
                          setNewShiftColor('#059669');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold text-[11px] cursor-pointer"
                      >
                        7 AM – 8 PM
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                        Shift Name
                      </label>
                      <input
                        type="text"
                        value={newShiftName}
                        onChange={(e) => setNewShiftName(e.target.value)}
                        placeholder="e.g. Morning Shift / Split Shift / Ramadan Shift"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                        Start ({formatTime12h(newShiftStart)})
                      </label>
                      <input
                        type="time"
                        value={newShiftStart}
                        onChange={(e) => setNewShiftStart(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                        End ({formatTime12h(newShiftEnd)})
                      </label>
                      <input
                        type="time"
                        value={newShiftEnd}
                        onChange={(e) => setNewShiftEnd(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={newShiftColor}
                        onChange={(e) => setNewShiftColor(e.target.value)}
                        className="w-10 h-10 rounded-xl border border-slate-300 cursor-pointer p-0.5 shrink-0"
                        title="Shift Badge Color"
                      />
                      <button
                        type="button"
                        onClick={handleAddShiftTemplate}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#1C8DCD] hover:bg-sky-700 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Shift</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Existing Shift Templates List */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Configured Shift Templates ({shiftTemplates.length})
                  </h4>
                  <div className="space-y-2.5">
                    {shiftTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                        style={{ borderLeft: `5px solid ${tpl.color || '#0284C7'}` }}
                      >
                        <div className="sm:col-span-4">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">Shift Label</label>
                          <input
                            type="text"
                            value={tpl.short_label || ''}
                            onChange={(e) => handleUpdateShiftTemplateField(tpl.id, 'short_label', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-extrabold text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                            Start ({formatTime12h(tpl.start_time)})
                          </label>
                          <input
                            type="time"
                            value={tpl.start_time}
                            onChange={(e) => handleUpdateShiftTemplateField(tpl.id, 'start_time', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                            End ({formatTime12h(tpl.end_time)})
                          </label>
                          <input
                            type="time"
                            value={tpl.end_time}
                            onChange={(e) => handleUpdateShiftTemplateField(tpl.id, 'end_time', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-3 sm:pt-4">
                          <input
                            type="color"
                            value={tpl.color || '#0284C7'}
                            onChange={(e) => handleUpdateShiftTemplateField(tpl.id, 'color', e.target.value)}
                            className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5"
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteShiftTemplate(tpl.id)}
                            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 border border-rose-200 dark:border-rose-800 cursor-pointer"
                            title="Delete Shift Template"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* SUB-SECTION D: GLOBAL CLINIC OPERATING HOURS & BREAK PROTECTION */}
            {timingsSubSection === 'clinic_hours' && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                        Master Clinic Operating Span & Global Break Protection
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Define overall building open/close hours (e.g. 7:00 AM to 8:00 PM) and optional clinic-wide lunch/sanitization break
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Enable Global Break Window:
                    </span>
                    <button
                      type="button"
                      onClick={() => setBreakEnabled(!breakEnabled)}
                      className={`w-11 h-6 rounded-full transition-colors flex items-center px-0.5 cursor-pointer ${
                        breakEnabled ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transform transition-transform ${
                          breakEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Operating Hours Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Clinic Opening Time ({formatTime12h(clinicOpenTime)})
                    </label>
                    <input
                      type="time"
                      value={clinicOpenTime}
                      onChange={(e) => setClinicOpenTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Clinic Closing Time ({formatTime12h(clinicCloseTime)})
                    </label>
                    <input
                      type="time"
                      value={clinicCloseTime}
                      onChange={(e) => setClinicCloseTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Base Calendar Slot Duration
                    </label>
                    <select
                      value={slotIntervalMins}
                      onChange={(e) => setSlotIntervalMins(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                    >
                      <option value={15}>15 Minutes per Slot</option>
                      <option value={30}>30 Minutes per Slot (Standard)</option>
                      <option value={45}>45 Minutes per Slot</option>
                      <option value={60}>60 Minutes per Slot</option>
                    </select>
                  </div>
                </div>

                {/* Break Schedule */}
                {breakEnabled && (
                  <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 space-y-3 text-xs">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold">
                      <Clock className="w-4 h-4" />
                      <span>Configured Global Break Window (Calendar Slots Automatically Blocked)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold uppercase text-amber-900 dark:text-amber-300 mb-1">
                          Break Start Time
                        </label>
                        <input
                          type="time"
                          value={breakStartTime}
                          onChange={(e) => setBreakStartTime(e.target.value)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-800 rounded-xl font-bold text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-bold uppercase text-amber-900 dark:text-amber-300 mb-1">
                          Break End Time
                        </label>
                        <input
                          type="time"
                          value={breakEndTime}
                          onChange={(e) => setBreakEndTime(e.target.value)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-800 rounded-xl font-bold text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-bold uppercase text-amber-900 dark:text-amber-300 mb-1">
                          Break Description
                        </label>
                        <input
                          type="text"
                          value={breakLabel}
                          onChange={(e) => setBreakLabel(e.target.value)}
                          placeholder="e.g. Lunch & Sanitization Break"
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-800 rounded-xl font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-300 flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-amber-600" />
                        <span>Calendar protection active:</span>
                      </span>
                      <span>
                        {formatTime12h(breakStartTime)} to {formatTime12h(breakEndTime)} ({breakLabel})
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        {/* 4. SUB-TAB: GULF & INDIA LOCALIZATION */}
        {subTab === 'localization' && (
          <form onSubmit={handleSaveAll} className="space-y-4">
            
            {/* Presets */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Regional & Localization Presets (Gulf & India)
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any country preset to instantly configure Timezone, Currency with 3 decimals (BHD/KWD/OMR), and Date formats:
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
                {REGIONAL_PRESETS.map((p) => {
                  const isSelected = currencyCode === p.code;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => handleApplyRegionalPreset(p)}
                      className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 shadow-xs ring-1 ring-blue-500'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-extrabold text-xs">{p.country}</span>
                      <span className="text-[11px] text-blue-600 dark:text-blue-400 font-bold mt-1">
                        {p.symbol} ({p.decimals} dec)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Currency & Date Details */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Custom Currency, Decimal Precision & Timezone
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Currency Code
                  </label>
                  <input
                    type="text"
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Display Symbol
                  </label>
                  <input
                    type="text"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Decimals
                  </label>
                  <select
                    value={currencyDecimals}
                    onChange={(e) => setCurrencyDecimals(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  >
                    <option value={3}>3 Decimals (BHD, KWD, OMR)</option>
                    <option value={2}>2 Decimals (SAR, AED, INR)</option>
                    <option value={0}>0 Decimals</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Time Zone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-medium text-slate-900 dark:text-white"
                  >
                    <option value="Asia/Bahrain">Bahrain (Asia/Bahrain GMT+3)</option>
                    <option value="Asia/Riyadh">Saudi Arabia (Asia/Riyadh GMT+3)</option>
                    <option value="Asia/Dubai">UAE (Asia/Dubai GMT+4)</option>
                    <option value="Asia/Kuwait">Kuwait (Asia/Kuwait GMT+3)</option>
                    <option value="Asia/Muscat">Oman (Asia/Muscat GMT+4)</option>
                    <option value="Asia/Qatar">Qatar (Asia/Qatar GMT+3)</option>
                    <option value="Asia/Kolkata">India IST (Asia/Kolkata GMT+5:30)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Date Format
                  </label>
                  <select
                    value={dateFormat}
                    onChange={(e) => setDateFormat(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-medium text-slate-900 dark:text-white"
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 15/09/2026)</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-09-15)</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 09/15/2026)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer"
                >
                  Save Localization Settings
                </button>
              </div>
            </div>
          </form>
        )}

        {/* 5. SUB-TAB: SMART CARD HARDWARE & DRIVERS */}
        {subTab === 'hardware' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Smart Card Reader Drivers & Local Windows Service</span>
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 rounded-full">
                      Bahrain & GCC
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Setup guide, driver installer paths, Windows Service daemon, and live hardware diagnostics
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2.5 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 border ${
                  cardReaderStatus === 'CONNECTED' 
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700' 
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${cardReaderStatus === 'CONNECTED' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  <span>Daemon: {cardReaderStatus}</span>
                </span>

                <button
                  type="button"
                  onClick={handleTestReader}
                  disabled={testingReader}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingReader ? 'animate-spin' : ''}`} />
                  <span>Test Connection</span>
                </button>
              </div>
            </div>

            {/* Live Diagnostic Results Banner if tested */}
            {readerTestResult && (
              <div className={`p-4 rounded-2xl border text-xs space-y-2.5 transition-all ${
                readerTestResult.overall
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {readerTestResult.overall ? (
                      <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    )}
                    <span className="font-extrabold text-sm">
                      {readerTestResult.overall 
                        ? 'Smart Card Local Service is Operational & Ready' 
                        : 'Local Service Connection Warning'}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono opacity-70">
                    Checked {new Date().toLocaleTimeString()}
                  </span>
                </div>

                <p className="text-[11px] leading-relaxed">
                  {readerTestResult.message}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-emerald-200/60 dark:border-emerald-800/60 text-[11px]">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white/70 dark:bg-slate-900/60">
                    <span className="font-bold">REST API (Port 5050):</span>
                    <span className={`font-extrabold ${readerTestResult.rest.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {readerTestResult.rest.ok ? '✓ Online & Ready' : '✗ Offline'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white/70 dark:bg-slate-900/60">
                    <span className="font-bold">WebSocket (Port 5060):</span>
                    <span className={`font-extrabold ${readerTestResult.ws.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {readerTestResult.ws.ok ? '✓ Connected' : '○ Standby'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Standalone 2026 Bridge ZIP Package (Recommended for Any PC) */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-purple-600/10 dark:from-blue-950/40 dark:via-indigo-950/40 dark:to-purple-950/40 border border-blue-200 dark:border-blue-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Bahrain Smart Card Bridge 2026 Standalone Package (.ZIP)
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                    ★ Recommended
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed max-w-2xl">
                  Contains the complete, pre-configured 32-bit Smart Card Server supporting <strong>both Old CPR Cards (Front Chip)</strong> and <strong>New 2025/2026 Smart Cards (Back Chip - Version 6)</strong> with 1-click launcher.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  <span>Package: Bahrain_Smart_Card_Bridge_v2026.zip (59.2 MB)</span>
                  <span>•</span>
                  <span>Port: 5050 (REST & HTML Diagnostics)</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('E:\\Al Rabeesh Software\\downloads\\Bahrain_Smart_Card_Bridge_v2026.zip', 'zipPath', 'Package File Path')}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer"
                >
                  {copiedKey === 'zipPath' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'zipPath' ? 'Path Copied' : 'Copy Local Path'}</span>
                </button>

                <a
                  href="/downloads/Bahrain_Smart_Card_Bridge_v2026.zip"
                  download="Bahrain_Smart_Card_Bridge_v2026.zip"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Download ZIP Package</span>
                </a>

                <a
                  href="http://localhost:5050/"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 shadow-xs transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                  <span>Open Diagnostic (Port 5050)</span>
                </a>
              </div>
            </div>

            {/* 4-Step Installation Procedure for Any Other Computer */}
            <div>
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Laptop className="w-4 h-4 text-blue-600" />
                <span>How to Install & Enable on Another Computer (Reception / Doctor PC)</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Step 1: Extract Zip */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-black text-xs text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                        Step 1: Extract Package
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                        Files
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                      Download and extract <strong className="text-slate-800 dark:text-slate-100">Bahrain_Smart_Card_Bridge_v2026.zip</strong> to <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded">C:\Al Rabeesh Software\</code>.
                    </p>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700 text-[10px] text-slate-500 font-mono">
                    Includes: Bridge.exe + DLLs
                  </div>
                </div>

                {/* Step 2: Plug USB Reader */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-black text-xs text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        Step 2: Plug USB Reader
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                        Hardware
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                      Plug your USB Smart Card Reader into the PC. Windows 10/11 will automatically configure the built-in CCID smartcard driver.
                    </p>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700 text-[10px] text-slate-500">
                    Auto-detected by Windows
                  </div>
                </div>

                {/* Step 3: Run Launcher */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-black text-xs text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                        Step 3: Run Launcher
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        Port 5050
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                      Right-click <strong className="text-slate-800 dark:text-slate-100">Start_Bahrain_Card_Bridge.bat</strong> ➔ <strong>Run as administrator</strong>. It configures Port 5050 permissions and starts the bridge.
                    </p>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                    ✓ Self-Configuring
                  </div>
                </div>

                {/* Step 4: Auto-Start on Boot */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-black text-xs text-purple-600 dark:text-purple-400 uppercase tracking-wider">
                        Step 4: Auto-Start on Boot
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                        Startup
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                      Press <kbd className="bg-slate-200 dark:bg-slate-700 px-1 rounded text-[10px]">Win+R</kbd>, type <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded text-[10px]">shell:startup</code>, and create a shortcut to <strong className="text-slate-800 dark:text-slate-100">Start_Bahrain_Card_Bridge.bat</strong>.
                    </p>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700 text-[10px] text-purple-600 dark:text-purple-400 font-bold">
                    ✓ Runs every morning
                  </div>
                </div>
              </div>
            </div>

            {/* CPR Card Insertion & Orientation Guide */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 font-bold text-xs">
                  🪪
                </div>
                <div>
                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                    Supported Bahrain National CPR Card Types:
                  </span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    • <strong>Standard Old CPR Cards:</strong> Gold chip on front ➔ Insert chip facing UP.
                    <br />
                    • <strong>New 2025/2026 Version 6 Cards:</strong> Gold chip on back ➔ Insert chip touching reader pins.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                  Dual-Card Engine
                </span>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                  Full Photo & Address
                </span>
              </div>
            </div>

            {/* Secondary Reference / Legacy Official Installers */}
            <div className="pt-1">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-slate-500" />
                <span>Legacy Official CIO Drivers (Optional References)</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      Official eRevealer Setup (50.6 MB)
                    </span>
                    <span className="text-[10px] text-slate-500">eRevealerSetup 5.4.0.4.exe</span>
                  </div>
                  <a
                    href="/downloads/eRevealerSetup 5.4.0.4.exe"
                    download="eRevealerSetup 5.4.0.4.exe"
                    className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold text-[10px] flex items-center gap-1 transition"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </a>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      Official SCardReadServer Setup (6.1 MB)
                    </span>
                    <span className="text-[10px] text-slate-500">SCardReadServer.exe</span>
                  </div>
                  <a
                    href="/downloads/SCardReadServer.exe"
                    download="SCardReadServer.exe"
                    className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold text-[10px] flex items-center gap-1 transition"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Endpoints */}
            <div className="pt-2">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-slate-500" />
                <span>Connection Endpoints & Ports</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Local WebSocket Endpoint (Port 5060)
                  </label>
                  <input
                    type="text"
                    value={readerWsUrl}
                    onChange={(e) => setReaderWsUrl(e.target.value)}
                    placeholder="ws://localhost:5060/SCardRead"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-mono text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    RESTful Fallback URL (Port 5050)
                  </label>
                  <input
                    type="text"
                    value={readerRestUrl}
                    onChange={(e) => setReaderRestUrl(e.target.value)}
                    placeholder="http://localhost:5050/api/operation/ReadCard"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Help box */}
            <div className="p-3.5 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/60 flex items-start gap-2.5">
              <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                <span className="font-bold text-slate-900 dark:text-slate-100 block">
                  Quick Troubleshooting for Reception & IT Staff:
                </span>
                <p>
                  • If reader shows <span className="font-bold text-amber-600">DISCONNECTED</span>, ensure the USB cable is firmly plugged into the PC and the Windows Service <code className="bg-white dark:bg-slate-800 px-1 py-0.5 rounded font-mono">CIO GCC CardRead Server</code> is Started.
                </p>
                <p>
                  • To manually restart the service, run command: <code className="bg-white dark:bg-slate-800 px-1 py-0.5 rounded font-mono">net start "CIO GCC CardRead Server"</code> in Administrator Command Prompt.
                </p>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-1.5 mt-2">
                  <span className="font-bold flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Important for Cloud / HTTPS Browser Access ({typeof window !== 'undefined' ? window.location.origin : 'https://alrabeesh.sandslab.com'}):</span>
                  </span>
                  <p className="text-[11px] leading-relaxed">
                    Chrome and Edge security policies block HTTPS pages from connecting to local PC USB hardware (Port 5050). 
                    <br />
                    <strong>To allow hardware access:</strong> Click the <strong>🔒 Lock / Tune icon</strong> in the browser address bar ➔ Click <strong>Site settings</strong> ➔ Change <strong>Insecure content</strong> to <strong>Allow</strong> ➔ Refresh the page.
                  </p>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* 6. SUB-TAB: DATABASE & CLOUD SYNC */}
        {subTab === 'database' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-purple-600" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Local Offline Storage (IndexedDB / SQLite Sync)
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncNow}
                  disabled={isSyncing}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 font-bold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Trigger Sync ({pendingSyncCount} pending)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON Backup</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 pt-2 text-center">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Patients</span>
                <span className="text-lg font-extrabold text-blue-600">{stats.patients}</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Appointments</span>
                <span className="text-lg font-extrabold text-indigo-600">{stats.appointments}</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Vitals Logs</span>
                <span className="text-lg font-extrabold text-emerald-600">{stats.vitals}</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Attachments</span>
                <span className="text-lg font-extrabold text-purple-600">{stats.attachments}</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Doctors</span>
                <span className="text-lg font-extrabold text-amber-600">{stats.doctors}</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Services</span>
                <span className="text-lg font-extrabold text-rose-600">{stats.services}</span>
              </div>
            </div>

            {/* Fresh Multi-Branch Demo Data Reset Action Card */}
            <div className="p-4 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-extrabold text-xs text-rose-900 dark:text-rose-200 block flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Reset Database & Seed Clean Multi-Branch Demo Data</span>
                </span>
                <span className="text-[11px] text-rose-700 dark:text-rose-400 block mt-0.5">
                  Wipes old test data and cleanly loads 4 Branches, 8 Doctors, 13 Staff Users, 8 Patients with Branch Prefixes, and Today's Bookings.
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                disabled={isResetting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-500/20 transition shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
                <span>Reset to Fresh Demo Data</span>
              </button>
            </div>

          </div>
        )}

        {/* CLINICAL MASTERS (ALLERGIES, MEDICAL ALERTS, INSURANCE COMPANIES & DEFAULT DOCTOR IMAGE) */}
        {subTab === 'clinical_masters' && (() => {
          const allergiesList = getAllergiesMasterList(settings);
          const alertsList = getMedicalAlertsMasterList(settings);
          const insuranceList = getInsuranceCompaniesMasterList(settings);

          const handleAddInsuranceMaster = async (e) => {
            e.preventDefault();
            const val = newInsuranceCompanyInput.trim();
            if (!val) return;
            if (insuranceList.some((x) => x.toLowerCase() === val.toLowerCase())) {
              showToast(`"${val}" already exists in Insurance Companies Master.`, 'info');
              return;
            }
            await updateSettings({ insurance_companies_master: [...insuranceList, val] });
            setNewInsuranceCompanyInput('');
            showToast(`Added "${val}" to Insurance Companies Master.`, 'success');
          };

          const handleDeleteInsuranceMaster = async (company) => {
            await updateSettings({
              insurance_companies_master: insuranceList.filter((x) => x !== company)
            });
            showToast(`Removed "${company}" from Insurance Companies Master.`, 'info');
          };

          const handleAddAllergyMaster = async (e) => {
            e.preventDefault();
            const val = newAllergyTagInput.trim();
            if (!val) return;
            if (allergiesList.some((x) => x.toLowerCase() === val.toLowerCase())) {
              showToast(`"${val}" already exists in Drug & Dental Allergies Master.`, 'info');
              return;
            }
            await updateSettings({ allergies_master: [...allergiesList, val] });
            setNewAllergyTagInput('');
            showToast(`Added "${val}" to Drug & Dental Allergies Master.`, 'success');
          };

          const handleDeleteAllergyMaster = async (tag) => {
            await updateSettings({
              allergies_master: allergiesList.filter((x) => x !== tag)
            });
            showToast(`Removed "${tag}" from Allergies Master.`, 'info');
          };

          const handleAddAlertMaster = async (e) => {
            e.preventDefault();
            const val = newAlertTagInput.trim();
            if (!val) return;
            if (alertsList.some((x) => x.toLowerCase() === val.toLowerCase())) {
              showToast(`"${val}" already exists in Medical Alerts Master.`, 'info');
              return;
            }
            await updateSettings({ medical_alerts_master: [...alertsList, val] });
            setNewAlertTagInput('');
            showToast(`Added "${val}" to Medical Alerts / Chronic Illness Master.`, 'success');
          };

          const handleDeleteAlertMaster = async (tag) => {
            await updateSettings({
              medical_alerts_master: alertsList.filter((x) => x !== tag)
            });
            showToast(`Removed "${tag}" from Medical Alerts Master.`, 'info');
          };

          const handleDefaultDoctorUpload = (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) {
              showToast('Please select a valid image file (PNG, JPG, WebP, GIF)', 'error');
              return;
            }
            if (file.size > 5 * 1024 * 1024) {
              showToast('Image size exceeds 5MB limit.', 'error');
              return;
            }
            const reader = new FileReader();
            reader.onload = async (ev) => {
              await updateSettings({ default_doctor_photo_url: ev.target.result });
              setDefaultDocUrlInput('');
              showToast('Default Doctor Profile Image saved!', 'success');
            };
            reader.readAsDataURL(file);
          };

          return (
            <div className="space-y-5">
              {/* 1. Default Doctor Profile Image (Super Admin / Admin Setting) */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                        Default Doctor Profile Image (Assigned by Super Admin / Admin)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Automatically assigned whenever a new Doctor Profile is created instead of a third-party URL.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  {settings.default_doctor_photo_url ? (
                    <img
                      src={settings.default_doctor_photo_url}
                      alt="Default Doctor"
                      className="w-20 h-20 rounded-2xl object-cover border-2 border-indigo-400 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-8 h-8" />
                    </div>
                  )}

                  <div className="flex-1 w-full space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer shadow-xs">
                        <UploadCloud className="w-4 h-4" />
                        <span>Upload Default Doctor Image</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                          onChange={handleDefaultDoctorUpload}
                          className="hidden"
                        />
                      </label>
                      {settings.default_doctor_photo_url && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateSettings({ default_doctor_photo_url: '' });
                            setDefaultDocUrlInput('');
                            showToast('Default Doctor Image cleared.', 'info');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-900 text-xs font-bold cursor-pointer"
                        >
                          Clear Default Image
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                      <input
                        type="text"
                        value={defaultDocUrlInput}
                        onChange={(e) => setDefaultDocUrlInput(e.target.value)}
                        placeholder="Or paste custom image URL (e.g. /logo.png or https://...)"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSettings({ default_doctor_photo_url: defaultDocUrlInput.trim() });
                          showToast('Default Doctor Image URL saved!', 'success');
                        }}
                        className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        Save URL
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Two-Column Clinical Tag Masters: Known Drug & Dental Allergies + Medical Alerts / Chronic Illness */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Known Drug & Dental Allergies Master */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-rose-200 dark:border-rose-900/60 shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-rose-100 dark:border-rose-950">
                    <div>
                      <h3 className="font-extrabold text-sm text-rose-900 dark:text-rose-200">
                        Known Drug &amp; Dental Allergies Master ({allergiesList.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Available as multi-select tags in Patient Registration &amp; CPR Intake
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateSettings({ allergies_master: [...DEFAULT_ALLERGIES_MASTER] });
                        showToast('Allergies Master restored to clinic defaults.', 'info');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer hover:bg-slate-200"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  <form onSubmit={handleAddAllergyMaster} className="flex gap-2">
                    <input
                      type="text"
                      value={newAllergyTagInput}
                      onChange={(e) => setNewAllergyTagInput(e.target.value)}
                      placeholder="Add new allergy tag (e.g. Metronidazole, Clindamycin)..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Tag</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-2">
                    {allergiesList.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteAllergyMaster(tag)}
                          className="text-rose-500 hover:text-rose-800 cursor-pointer"
                          title={`Remove ${tag}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Medical Alerts / Chronic Illness Master */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-amber-200 dark:border-amber-900/60 shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-amber-100 dark:border-amber-950">
                    <div>
                      <h3 className="font-extrabold text-sm text-amber-900 dark:text-amber-200">
                        Medical Alerts / Chronic Illness Master ({alertsList.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Available as multi-select tags in Patient Registration &amp; CPR Intake
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateSettings({ medical_alerts_master: [...DEFAULT_MEDICAL_ALERTS_MASTER] });
                        showToast('Medical Alerts Master restored to clinic defaults.', 'info');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer hover:bg-slate-200"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  <form onSubmit={handleAddAlertMaster} className="flex gap-2">
                    <input
                      type="text"
                      value={newAlertTagInput}
                      onChange={(e) => setNewAlertTagInput(e.target.value)}
                      placeholder="Add new medical alert (e.g. Chemotherapy, Organ Transplant)..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Tag</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-2">
                    {alertsList.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteAlertMaster(tag)}
                          className="text-amber-600 hover:text-amber-900 cursor-pointer"
                          title={`Remove ${tag}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Insurance Companies Master */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-purple-200 dark:border-purple-900/60 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-purple-100 dark:border-purple-950">
                  <div>
                    <h3 className="font-extrabold text-sm text-purple-900 dark:text-purple-200 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-purple-600" />
                      <span>Insurance Companies Master ({insuranceList.length})</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Populates the Insurance Company dropdown in Patient Registration &amp; Split Payment Collections
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateSettings({ insurance_companies_master: [...DEFAULT_INSURANCE_COMPANIES_MASTER] });
                      showToast('Insurance Companies Master restored to Bahrain defaults.', 'info');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer hover:bg-slate-200"
                  >
                    Reset Defaults
                  </button>
                </div>

                <form onSubmit={handleAddInsuranceMaster} className="flex gap-2 max-w-2xl">
                  <input
                    type="text"
                    value={newInsuranceCompanyInput}
                    onChange={(e) => setNewInsuranceCompanyInput(e.target.value)}
                    placeholder="Add new insurance company (e.g. AXA Gulf, Allianz, BNH Insurance)..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Company</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {insuranceList.map((company) => (
                    <span
                      key={company}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 text-xs font-bold"
                    >
                      <span>{company}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteInsuranceMaster(company)}
                        className="text-purple-500 hover:text-purple-900 cursor-pointer"
                        title={`Remove ${company}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

      </div>

      {/* RESET CONFIRMATION MODAL */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 dark:border-rose-900/60 space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Reset Database to Fresh Demo Data?
                </h3>
                <p className="text-xs text-slate-500">
                  This will reload clean multi-branch records across all 4 branches.
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
              <p>You will get clean, organized demo data containing:</p>
              <ul className="list-disc list-inside space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <li><strong className="text-slate-900 dark:text-white">4 Branches:</strong> Manama, Riffa, Seef, Muharraq</li>
                <li><strong className="text-slate-900 dark:text-white">8 Doctors:</strong> 2 dedicated specialists per branch</li>
                <li><strong className="text-slate-900 dark:text-white">13 Staff Accounts:</strong> Super Admin, Branch Admins, Receptionists</li>
                <li><strong className="text-slate-900 dark:text-white">8 Sample Patients:</strong> With unique branch file numbers (ARB-MNM, ARB-RFA, etc.)</li>
                <li><strong className="text-slate-900 dark:text-white">Today's Schedule:</strong> Realistic bookings on each branch's chairs</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setIsResetting(true);
                  setShowResetConfirm(false);
                  await resetToFreshDemoData();
                  await loadStats();
                  setIsResetting(false);
                }}
                className="px-5 py-2 font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md shadow-rose-500/20 cursor-pointer"
              >
                Yes, Reset Database Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
