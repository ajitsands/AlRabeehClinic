import Dexie from 'dexie';

export const CURRENT_APP_VERSION = '1.19.0';

// Derive a clean corporate Doctor username (e.g. "Dr. Salman Al-Khalifa" -> "dr_salman")
export function deriveDoctorUsername(fullName = '') {
  const cleaned = String(fullName || '').replace(/^dr\.?\s+/i, '').trim();
  const firstToken = (cleaned.split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (firstToken) return `dr_${firstToken}`;
  const fullSlug = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
  return fullSlug ? `dr_${fullSlug.slice(0, 14)}` : `dr_${Date.now().toString().slice(-4)}`;
}

export const ALL_WEEK_DAYS = ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'];

export const DEFAULT_SHIFT_TEMPLATES = [
  {
    id: 'shift-morning',
    name: 'Morning Shift (7:00 AM – 2:00 PM)',
    short_label: 'Morning Shift',
    start_time: '07:00',
    end_time: '14:00',
    color: '#0284C7',
    applies_to: 'BOTH'
  },
  {
    id: 'shift-evening',
    name: 'Evening Shift (2:00 PM – 8:00 PM)',
    short_label: 'Evening Shift',
    start_time: '14:00',
    end_time: '20:00',
    color: '#7C3AED',
    applies_to: 'BOTH'
  },
  {
    id: 'shift-fullday',
    name: 'Full Day Shift (7:00 AM – 8:00 PM)',
    short_label: 'Full Day Shift',
    start_time: '07:00',
    end_time: '20:00',
    color: '#059669',
    applies_to: 'BOTH'
  },
  {
    id: 'shift-regular',
    name: 'Regular Day Shift (9:00 AM – 5:30 PM)',
    short_label: 'Regular Shift',
    start_time: '09:00',
    end_time: '17:30',
    color: '#D97706',
    applies_to: 'BOTH'
  }
];

export const DEFAULT_DOCTOR_SCHEDULES = {
  'doc-mnm-1': {
    doctor_id: 'doc-mnm-1',
    shift_id: 'shift-morning',
    shift_label: 'Morning Shift',
    start_time: '07:00',
    end_time: '14:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: false,
    custom_break_start: '12:00',
    custom_break_end: '12:30',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-mnm-2': {
    doctor_id: 'doc-mnm-2',
    shift_id: 'shift-evening',
    shift_label: 'Evening Shift',
    start_time: '14:00',
    end_time: '20:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: false,
    custom_break_start: '17:00',
    custom_break_end: '17:30',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-rfa-1': {
    doctor_id: 'doc-rfa-1',
    shift_id: 'shift-morning',
    shift_label: 'Morning Shift',
    start_time: '07:00',
    end_time: '14:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: false,
    custom_break_start: '12:00',
    custom_break_end: '12:30',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-rfa-2': {
    doctor_id: 'doc-rfa-2',
    shift_id: 'shift-fullday',
    shift_label: 'Full Day Shift',
    start_time: '07:00',
    end_time: '20:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: true,
    custom_break_start: '13:00',
    custom_break_end: '14:00',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-sef-1': {
    doctor_id: 'doc-sef-1',
    shift_id: 'shift-morning',
    shift_label: 'Morning Shift',
    start_time: '07:00',
    end_time: '14:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: false,
    custom_break_start: '12:00',
    custom_break_end: '12:30',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-sef-2': {
    doctor_id: 'doc-sef-2',
    shift_id: 'shift-evening',
    shift_label: 'Evening Shift',
    start_time: '14:00',
    end_time: '20:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: false,
    custom_break_start: '17:00',
    custom_break_end: '17:30',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-muh-1': {
    doctor_id: 'doc-muh-1',
    shift_id: 'shift-fullday',
    shift_label: 'Full Day Shift',
    start_time: '07:00',
    end_time: '20:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: true,
    custom_break_start: '13:00',
    custom_break_end: '14:00',
    blocked_dates: [],
    is_schedule_active: true
  },
  'doc-muh-2': {
    doctor_id: 'doc-muh-2',
    shift_id: 'shift-evening',
    shift_label: 'Evening Shift',
    start_time: '14:00',
    end_time: '20:00',
    working_days: [...ALL_WEEK_DAYS],
    custom_break_enabled: false,
    custom_break_start: '17:00',
    custom_break_end: '17:30',
    blocked_dates: [],
    is_schedule_active: true
  }
};

export const DEFAULT_STAFF_SCHEDULES = {
  'usr-superadmin': { user_id: 'usr-superadmin', shift_id: 'shift-fullday', shift_label: 'Full Day Shift', start_time: '07:00', end_time: '20:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-admin-mnm': { user_id: 'usr-admin-mnm', shift_id: 'shift-morning', shift_label: 'Morning Shift', start_time: '07:00', end_time: '14:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-rec-mnm': { user_id: 'usr-rec-mnm', shift_id: 'shift-fullday', shift_label: 'Full Day Shift', start_time: '07:00', end_time: '20:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-admin-rfa': { user_id: 'usr-admin-rfa', shift_id: 'shift-morning', shift_label: 'Morning Shift', start_time: '07:00', end_time: '14:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-rec-rfa': { user_id: 'usr-rec-rfa', shift_id: 'shift-evening', shift_label: 'Evening Shift', start_time: '14:00', end_time: '20:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-admin-sef': { user_id: 'usr-admin-sef', shift_id: 'shift-morning', shift_label: 'Morning Shift', start_time: '07:00', end_time: '14:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-rec-sef': { user_id: 'usr-rec-sef', shift_id: 'shift-fullday', shift_label: 'Full Day Shift', start_time: '07:00', end_time: '20:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-admin-muh': { user_id: 'usr-admin-muh', shift_id: 'shift-evening', shift_label: 'Evening Shift', start_time: '14:00', end_time: '20:00', working_days: [...ALL_WEEK_DAYS] },
  'usr-rec-muh': { user_id: 'usr-rec-muh', shift_id: 'shift-morning', shift_label: 'Morning Shift', start_time: '07:00', end_time: '14:00', working_days: [...ALL_WEEK_DAYS] }
};

export const db = new Dexie('AlRabeeshDentalDB');

// Version 1 (Legacy)
db.version(1).stores({
  patients: 'id, file_number, cpr_number, phone, full_name_en, full_name_ar, created_at, updated_at',
  vitals: 'id, patient_id, recorded_at, created_at',
  attachments: 'id, patient_id, appointment_id, category, created_at',
  doctors: 'id, name, specialty, chair_number, is_active',
  appointments: 'id, patient_id, doctor_id, appointment_date, start_time, status, updated_at',
  services: 'id, name, category, required_slots, is_active',
  settings: 'id',
  outbox_sync: '++auto_id, id, entityType, entityId, operation, timestamp, status'
});

// Version 2 (Multi-Branch)
db.version(2).stores({
  branches: 'id, code, name, prefix, is_active',
  users: 'id, username, full_name, role, branch_id, is_active',
  patients: 'id, file_number, cpr_number, phone, full_name_en, full_name_ar, home_branch_id, created_at, updated_at',
  vitals: 'id, patient_id, recorded_at, created_at',
  attachments: 'id, patient_id, appointment_id, category, created_at',
  doctors: 'id, name, specialty, chair_number, primary_branch_id, is_active',
  appointments: 'id, patient_id, doctor_id, branch_id, appointment_date, start_time, status, updated_at',
  services: 'id, name, category, required_slots, is_active',
  settings: 'id',
  outbox_sync: '++auto_id, id, entityType, entityId, operation, timestamp, status'
});

// Version 3 (v1.0.0 SLA Upgrade: Dental & Ortho Case Files, Multi-Sitting Treatment Plans, Follow-ups, Collections, Immutable Audit Logs & Version Timeline)
db.version(3).stores({
  branches: 'id, code, name, prefix, is_active',
  users: 'id, username, full_name, role, branch_id, is_active',
  patients: 'id, file_number, cpr_number, phone, full_name_en, full_name_ar, home_branch_id, created_at, updated_at',
  vitals: 'id, patient_id, recorded_at, created_at',
  attachments: 'id, patient_id, appointment_id, category, created_at',
  doctors: 'id, name, specialty, chair_number, primary_branch_id, is_active',
  appointments: 'id, patient_id, doctor_id, branch_id, appointment_date, start_time, status, updated_at',
  services: 'id, name, category, department, required_slots, is_active',
  case_files: 'id, case_number, patient_id, doctor_id, branch_id, specialty, status, created_at, updated_at',
  treatment_plans: 'id, plan_number, case_file_id, patient_id, doctor_id, branch_id, specialty, approval_status, clinical_status, created_at, updated_at',
  treatment_sittings: 'id, treatment_plan_id, case_file_id, patient_id, doctor_id, branch_id, specialty, sitting_number, status, scheduled_date, completed_date, updated_at',
  follow_ups: 'id, patient_id, case_file_id, treatment_plan_id, sitting_id, doctor_id, branch_id, specialty, due_date, status, call_outcome, updated_at',
  collections: 'id, receipt_number, patient_id, case_file_id, treatment_plan_id, sitting_id, doctor_id, branch_id, specialty, payment_date, payment_method, admin_approval, created_at, updated_at',
  audit_logs: 'id, timestamp, user_id, username, user_role, branch_id, action, entity_type, entity_id, app_version',
  version_releases: 'id, version, major, minor, patch, release_type, released_at',
  settings: 'id',
  outbox_sync: '++auto_id, id, entityType, entityId, operation, timestamp, status'
});

// ============================================================================
// AUTOMATIC SYSTEM-WIDE AUDIT LOGGER & DEXIE HOOKS
// Captures every CREATE, UPDATE (with Before/After diff), DELETE, and AUTH event
// ============================================================================

let auditActorContext = {
  id: 'system',
  username: 'system',
  full_name: 'System Engine',
  role: 'SYSTEM',
  branch_id: null,
  branch_name: 'HQ / System',
  app_version: CURRENT_APP_VERSION
};

let auditHooksSuppressed = false;
let onAuditLoggedCallback = null;

export function setAuditActorContext(actor) {
  if (!actor) return;
  auditActorContext = {
    ...auditActorContext,
    ...actor
  };
}

export function setAuditSyncCallback(cb) {
  onAuditLoggedCallback = cb;
}

export function setAuditHooksSuppressed(flag) {
  auditHooksSuppressed = Boolean(flag);
}

function sanitizeAuditObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const clone = Array.isArray(obj) ? [...obj] : { ...obj };
  for (const key of Object.keys(clone)) {
    const val = clone[key];
    if (key === 'password_hash' || key === 'password') {
      clone[key] = '••••••••';
    } else if (typeof val === 'string' && val.length > 350 && (val.startsWith('data:') || key.includes('base64') || key === 'photo_url')) {
      clone[key] = `[BINARY_ASSET_${val.length}_CHARS]`;
    } else if (Array.isArray(val)) {
      clone[key] = val.map((item) => (typeof item === 'object' ? sanitizeAuditObject(item) : item));
    } else if (val && typeof val === 'object') {
      clone[key] = sanitizeAuditObject(val);
    }
  }
  return clone;
}

function computeChangedFields(beforeObj, afterObj) {
  if (!beforeObj || !afterObj) return [];
  const ignoredKeys = new Set(['updated_at', 'sync_version']);
  const allKeys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]);
  const diffs = [];

  for (const key of allKeys) {
    if (ignoredKeys.has(key)) continue;
    const oldVal = beforeObj[key];
    const newVal = afterObj[key];
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      diffs.push({
        field: key,
        before: oldVal !== undefined ? oldVal : null,
        after: newVal !== undefined ? newVal : null
      });
    }
  }
  return diffs;
}

function summarizeRecordLabel(entityType, record) {
  if (!record) return entityType;
  switch (entityType) {
    case 'patients':
      return `${record.full_name_en || 'Patient'} (${record.file_number || record.id})`;
    case 'appointments':
      return `Appt ${record.appointment_date || ''} ${record.start_time || ''} [${record.status || 'SCHEDULED'}]`;
    case 'case_files':
      return `${record.case_number || record.id} (${record.specialty || 'DENTAL'}) — ${record.chief_complaint || 'Case File'}`;
    case 'treatment_plans':
      return `${record.plan_number || record.id} — ${record.title || 'Treatment Plan'} [${record.approval_status || 'SUGGESTED'}]`;
    case 'treatment_sittings':
      return `Sitting #${record.sitting_number || 1}/${record.total_sittings || 1} — ${record.stage_title || record.procedure_name || 'Sitting'} [${record.status || 'PENDING'}]`;
    case 'follow_ups':
      return `Follow-Up (${record.due_date || ''}) — ${record.reason || record.status || 'Recall'}`;
    case 'collections':
      return `Receipt ${record.receipt_number || record.id} — BD ${Number(record.amount || 0).toFixed(3)} (${record.payment_method || 'CASH'})`;
    case 'doctors':
      return `Doctor: ${record.name || record.id} (${record.chair_number || ''})`;
    case 'services':
      return `Service: ${record.name || record.id} (BD ${Number(record.price || 0).toFixed(3)})`;
    case 'branches':
      return `Branch: ${record.name || record.id} (${record.code || ''})`;
    case 'users':
      return `Staff User: ${record.full_name || record.username || record.id} [${record.role || ''}]`;
    case 'vitals':
      return `Clinical Vitals Log (BP ${record.bp_systolic || '-'}/${record.bp_diastolic || '-'}, Pain: ${record.pain_scale ?? 0}/10)`;
    case 'attachments':
      return `Attachment: ${record.original_name || record.file_name || record.id} (${record.category || 'FILE'})`;
    case 'version_releases':
      return `Release v${record.version} (${record.release_type || 'RELEASE'}) — ${record.title || ''}`;
    case 'settings':
      return `System Configuration (${record.clinic_name || 'Global Settings'})`;
    default:
      return record.name || record.title || record.id || entityType;
  }
}

export async function recordSystemAuditLog({
  action,
  entity_type,
  entity_id,
  summary,
  before_data = null,
  after_data = null,
  changed_fields = null,
  actorOverride = null
}) {
  try {
    const actor = actorOverride ? { ...auditActorContext, ...actorOverride } : auditActorContext;
    const cleanBefore = before_data ? sanitizeAuditObject(before_data) : null;
    const cleanAfter = after_data ? sanitizeAuditObject(after_data) : null;
    const diffs = changed_fields || (action === 'UPDATE' && cleanBefore && cleanAfter ? computeChangedFields(cleanBefore, cleanAfter) : []);

    // Skip noisy no-op updates where no real field changed
    if (action === 'UPDATE' && cleanBefore && cleanAfter && diffs.length === 0) {
      return null;
    }

    const entry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      user_id: actor.id || 'system',
      username: actor.username || 'system',
      user_full_name: actor.full_name || 'System',
      user_role: actor.role || 'SYSTEM',
      branch_id: actor.branch_id || null,
      branch_name: actor.branch_name || 'HQ / All Branches',
      action, // 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'FAILED_LOGIN' | 'APPROVE' | 'PAYMENT'
      entity_type,
      entity_id: String(entity_id || 'N/A'),
      summary: summary || `${action} on ${entity_type}`,
      changed_fields: diffs,
      before_data: cleanBefore,
      after_data: cleanAfter,
      app_version: actor.app_version || CURRENT_APP_VERSION
    };

    await db.audit_logs.put(entry);
    if (typeof onAuditLoggedCallback === 'function') {
      onAuditLoggedCallback(entry);
    }
    return entry;
  } catch (err) {
    console.warn('Audit log write warning:', err);
    return null;
  }
}

// Attach automatic Dexie CRUD hooks to all audited tables
const AUDITED_TABLES = [
  'branches',
  'users',
  'patients',
  'vitals',
  'attachments',
  'doctors',
  'appointments',
  'services',
  'case_files',
  'treatment_plans',
  'treatment_sittings',
  'follow_ups',
  'collections',
  'version_releases',
  'settings'
];

AUDITED_TABLES.forEach((tableName) => {
  const table = db[tableName];
  if (!table) return;

  table.hook('creating', function (primKey, obj) {
    if (auditHooksSuppressed) return;
    const snapshot = sanitizeAuditObject(obj);
    const id = primKey || obj?.id;
    const actorSnap = { ...auditActorContext };
    setTimeout(() => {
      recordSystemAuditLog({
        action: 'CREATE',
        entity_type: tableName,
        entity_id: id,
        summary: `Created ${summarizeRecordLabel(tableName, snapshot)}`,
        before_data: null,
        after_data: snapshot,
        actorOverride: actorSnap
      });
    }, 0);
  });

  table.hook('updating', function (modifications, primKey, obj) {
    if (auditHooksSuppressed) return;
    const beforeSnap = sanitizeAuditObject(obj);
    const mergedAfter = sanitizeAuditObject({ ...obj, ...modifications });
    const id = primKey || obj?.id;
    const actorSnap = { ...auditActorContext };
    setTimeout(() => {
      recordSystemAuditLog({
        action: 'UPDATE',
        entity_type: tableName,
        entity_id: id,
        summary: `Updated ${summarizeRecordLabel(tableName, mergedAfter)}`,
        before_data: beforeSnap,
        after_data: mergedAfter,
        actorOverride: actorSnap
      });
    }, 0);
  });

  table.hook('deleting', function (primKey, obj) {
    if (auditHooksSuppressed) return;
    const beforeSnap = sanitizeAuditObject(obj);
    const id = primKey || obj?.id;
    const actorSnap = { ...auditActorContext };
    setTimeout(() => {
      recordSystemAuditLog({
        action: 'DELETE',
        entity_type: tableName,
        entity_id: id,
        summary: `Deleted ${summarizeRecordLabel(tableName, beforeSnap)}`,
        before_data: beforeSnap,
        after_data: null,
        actorOverride: actorSnap
      });
    }, 0);
  });
});

// ============================================================================
// DEFAULT VERSION 1.0.0 RELEASE RECORD & CLINICAL SEED DATA
// ============================================================================

export const INITIAL_VERSION_RELEASES = [
  {
    id: 'rel-1.19.0',
    version: '1.19.0',
    major: 1,
    minor: 19,
    patch: 0,
    release_type: 'MINOR',
    title: 'Admin Default Doctor Image, Allergies & Medical Alerts Tag Masters (Select2 Multi-Select) & Patient Insurance Info',
    released_at: '2026-12-17T13:26:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Doctors Management (Admin Default Doctor Image)',
      'Settings — Clinical Masters & Defaults',
      'Patient Registration & CPR Intake (Multi-Tag Select2 & Insurance Yes/No)'
    ],
    changes: [
      { type: 'MINOR', text: 'Replaced hardcoded default Unsplash URL on new Doctor Profiles with an Admin/Super Admin configurable Default Doctor Profile Image (uploadable in Doctors Management and Settings -> Clinical Masters & Defaults).' },
      { type: 'MINOR', text: 'Added Clinical Masters in Settings for Known Drug & Dental Allergies and Medical Alerts / Chronic Illness, wired to Select2-style multi-tag dropdowns in Patient Registration (with ability to select multiple tags and add new master tags on the fly).' },
      { type: 'MINOR', text: 'Added Medical / Dental Insurance (Yes / No) toggle in Patient Registration & CPR Intake; selecting Yes opens Insurance Company, Policy/Member No., Plan Class, and Expiry Date fields, displayed on Patient Profile and Directory Cards.' }
    ]
  },
  {
    id: 'rel-1.18.0',
    version: '1.18.0',
    major: 1,
    minor: 18,
    patch: 0,
    release_type: 'MINOR',
    title: 'Flexible Patient Payment Plans per Treatment Plan (Equal Monthly & Custom Installment Amounts)',
    released_at: '2026-12-16T16:12:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Dental & Ortho Case Files (Treatment Plan Payment Plans)',
      'Collections & Receipts (Installment Tracking & Auto-Fill)'
    ],
    changes: [
      { type: 'MINOR', text: 'Added Flexible Patient Payment Plan creation for any Approved Treatment Plan with 2 modes: (1) Equal Monthly Division (optional First/Down Payment + remaining equally divided across N months) and (2) Custom Monthly Amounts (select N months and set custom BHD amounts per month such as BD 150, BD 200, etc.).' },
      { type: 'MINOR', text: 'Added live installment progress tracking (Paid / Partial / Overdue / Scheduled), automatic 3-decimal BHD balance validation with 1-click Auto-Balance, and 1-click "Collect Next Installment" pre-fill across both Case Files and Collections & Receipts.' }
    ]
  },
  {
    id: 'rel-1.17.0',
    version: '1.17.0',
    major: 1,
    minor: 17,
    patch: 0,
    release_type: 'MINOR',
    title: 'Optional Doctor Appointment Booking Tab Inside Patient Registration & CPR Intake',
    released_at: '2026-12-16T12:51:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Patient Registration & Bahrain Smart CPR Intake',
      'Multi-Doctor Appointment Calendar'
    ],
    changes: [
      { type: 'MINOR', text: 'Added a 2-tab workflow inside the Patient Registration & CPR Intake modal: "1. Patient Profile & CPR Intake" and "2. Book Doctor Appointment (Optional)".' },
      { type: 'MINOR', text: 'Booking an appointment is strictly optional (off by default); when enabled, staff can select a Doctor, Date, Start Time, Duration, Service, and Chief Complaint with live doctor schedule & slot-collision checking, saving both the Patient File and the Doctor Appointment in one step.' }
    ]
  },
  {
    id: 'rel-1.16.0',
    version: '1.16.0',
    major: 1,
    minor: 16,
    patch: 0,
    release_type: 'MINOR',
    title: 'Extended Patient Registration & CPR Intake Fields (Passport, Company, Occupation, WhatsApp, Discount Card & Select2 Country)',
    released_at: '2026-12-16T12:38:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Patient Registration & Bahrain Smart CPR Intake',
      'Patient Directory & Patient Clinical Profile'
    ],
    changes: [
      { type: 'MINOR', text: 'Added Passport Number (auto-filled from Bahrain Smart CPR scan when present), WhatsApp Number (with 1-click "Same as Mobile"), Company, Occupation / Position, and Discount Card (Yes / No toggle + optional Card Ref #) to Patient Registration & Edit.' },
      { type: 'MINOR', text: 'Added a Select2-style searchable Country dropdown (supporting country & nationality search) that defaults to "N/A" whenever not selected or unavailable on Smart CPR.' },
      { type: 'MINOR', text: 'Updated Patient File Profile Banner, Patient Directory Cards, and Global Patient Search to display and search all new demographic parameters.' }
    ]
  },
  {
    id: 'rel-1.15.2',
    version: '1.15.2',
    major: 1,
    minor: 15,
    patch: 2,
    release_type: 'PATCH',
    title: 'Role-Aware Cash Collection Date Filters (Today Default for Receptionist • Day/Week/Month/Date-Between for Admin)',
    released_at: '2026-12-02T15:11:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Collections & Receipts Ledger',
      'Admin & Super Admin Date-Wise / Week-Wise / Month-Wise Summary'
    ],
    changes: [
      { type: 'PATCH', text: 'Defaulted Collections & Receipts to Today\'s Transactions for Receptionists (with Date Between From–To lookup) so the daily cash drawer, 5-method breakup, and Receipt Register reflect today\'s collections by default.' },
      { type: 'PATCH', text: 'Enabled Admin and Super Admin to view All Collections with 1-click Today, This Week, This Month, All Collections, and custom Date Between filters, plus a dedicated Date-Wise / Week-Wise / Month-Wise Collection Summary table with drill-down to exact receipts.' }
    ]
  },
  {
    id: 'rel-1.15.1',
    version: '1.15.1',
    major: 1,
    minor: 15,
    patch: 1,
    release_type: 'PATCH',
    title: 'Official Single-Page A5 Receipt Format & Isolated Print Engine',
    released_at: '2026-12-02T15:02:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Official A5 Payment Receipt Engine (Portrait & Landscape)',
      'Collections & Receipts',
      'Case Files & Patient Clinical Sidebar'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Fixed receipt printing so clicking "Print A5 Receipt" prints strictly a clean 1-page Official A5 Receipt Voucher (@page size: A5) via an isolated print engine — eliminating background dashboard UI, dark modal overlays, toast popups, and multi-page spillover.' },
      { type: 'PATCH', text: 'Added bilingual Al Rabeeh Medical Group A5 letterhead, BHD Amount-in-Words, itemized Split Payment & Insurance status table, Plan Balance summary, Cashier/Patient signature lines, A5 Portrait (148×210mm) / A5 Landscape (210×148mm) toggle, and 1-click A5 Receipt printing from Collections, Case Files, and Patient Sidebar.' }
    ]
  },
  {
    id: 'rel-1.15.0',
    version: '1.15.0',
    major: 1,
    minor: 15,
    patch: 0,
    release_type: 'MINOR',
    title: 'Split Payment Collection Breakup & 3-Stage Insurance Verification + Reconciliation',
    released_at: '2026-12-02T12:20:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Collections, Split Receipts & Insurance Reconciliation',
      'Dental & Ortho Case Files (Collect & Bill Sitting)',
      'Patient Clinical Sidebar & Executive Overview KPIs'
    ],
    changes: [
      { type: 'MINOR', text: 'Added 5-method Collection Breakup (Cash, Cheque, Bank Transfer, QR Pay, and Insurance Pay) with interactive filter cards and live totals across Collections & Receipts.' },
      { type: 'MINOR', text: 'Implemented Multi-Method Split Payment collection in both Collections & Receipts and Case Files & Sittings so patients can pay a single receipt across multiple modes simultaneously (e.g. Cash + QR Pay + Insurance Pay).' },
      { type: 'MINOR', text: 'Implemented 3-Stage Insurance Pay Verification & Reconciliation: (1) Pending Verification, (2) Verified & Confirmed by User -> moves into Confirmed Insurance Amount while keeping Customer Outstanding open and showing "Insurance Amount Not Received Till Date", and (3) Reconciled -> clears Customer Outstanding only after Insurance payout is reconciled.' }
    ]
  },
  {
    id: 'rel-1.14.0',
    version: '1.14.0',
    major: 1,
    minor: 14,
    patch: 0,
    release_type: 'MINOR',
    title: 'Follow-Ups Date-Between (Today Default), Caller Assignment/Reassignment, Doctor Today Schedule & Global Patient Search',
    released_at: '2026-12-02T05:34:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Follow-ups & Recall Command Center',
      'Doctor Login Workspace (Overview, Calendar & Case Files)',
      'Global Patient Search & 360° History Lookup'
    ],
    changes: [
      { type: 'MINOR', text: 'Upgraded Follow-ups & Recall with Date-Between search (defaulting to Today\'s Calls), independent Dental & Ortho filters, strict Priority + Date + Time sorting, Caller ownership scopes ("My Assigned & Appts Taken", "Others", "Unassigned", "All Callers"), and Single/Bulk Customer-to-Caller Assign & Reassign controls with full Audit Logging.' },
      { type: 'MINOR', text: 'Added Doctor Login defaults across Overview Dashboard, Multi-Doctor Calendar, and Case Files so Doctors immediately see Today\'s Chair & Sitting Schedules and their Assigned Patient Cases by default, with toggles to view Others/All.' },
      { type: 'MINOR', text: 'Added Global "Search Any Patient" (Top Bar button + Ctrl+K shortcut) accessible to ALL users, showing 360° Patient History (Case Files, Treatment Plans, Appointments, Receipts, Follow-Ups, Vitals & X-Rays) while preserving all 24h edit windows, Admin unlocks, and audit tracking.' }
    ]
  },
  {
    id: 'rel-1.13.4',
    version: '1.13.4',
    major: 1,
    minor: 13,
    patch: 4,
    release_type: 'PATCH',
    title: 'Global Top-Bar Book Slot & Scan CPR Navigation Fix Across All Screens',
    released_at: '2026-12-02T04:49:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Top Clinical Navigation Bar',
      'Multi-Doctor Calendar & Chairs'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Fixed the top-bar "+ Book Slot" button so clicking it from any screen automatically navigates to Calendar & Chairs and opens the Book Chair Slot modal immediately (instead of only opening when already on Calendar & Chairs).' },
      { type: 'BUG_FIX', text: 'Applied the same cross-screen navigation fix to top-bar Smart CPR intake so scanning a card from any module opens the Patient Registration modal inside Patients & CPR.' }
    ]
  },
  {
    id: 'rel-1.13.3',
    version: '1.13.3',
    major: 1,
    minor: 13,
    patch: 3,
    release_type: 'PATCH',
    title: 'Click Patient Name to Open Patient File & Back-to-Origin Navigation',
    released_at: '2026-11-30T20:38:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Follow-ups & Recall',
      'Patient File Workspace',
      'Dental & Orthodontic Case Files'
    ],
    changes: [
      { type: 'MINOR', text: 'Patient names in the Follow-ups table, Priority Call Queue cards, Unscheduled Plans Pool and Call Timeline are now clickable and open the Patient File directly.' },
      { type: 'MINOR', text: 'Patient File shows a "Back to Follow-ups & Recall" (or "Back to Case Files") button that returns to the exact screen it was opened from.' }
    ]
  },
  {
    id: 'rel-1.13.2',
    version: '1.13.2',
    major: 1,
    minor: 13,
    patch: 2,
    release_type: 'PATCH',
    title: 'Wider Create Patient Follow-Up Reminder & Log Recall Outcome Popups',
    released_at: '2026-11-30T20:07:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Follow-ups & Recall Modals'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Expanded the Create Patient Follow-Up Reminder popup from max-w-xl to max-w-4xl (and Log Patient Recall Outcome popup to max-w-3xl) and constrained the Quick Presets selector width so "Priority Reason for Calling *" never wraps or compresses horizontally.' }
    ]
  },
  {
    id: 'rel-1.13.1',
    version: '1.13.1',
    major: 1,
    minor: 13,
    patch: 1,
    release_type: 'PATCH',
    title: 'Sequential Sitting Completion Enforcement & Chronological Between-Date Sitting Insertion',
    released_at: '2026-11-30T20:01:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Dental & Orthodontic Case Files (Multi-Sitting Engine)',
      'Treatment Plan Schedule & Follow-Ups Sync'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Blocked completing or confirming any sitting while any earlier sequential or previous-dated sitting in the same Treatment Plan is still unfinished (PENDING, SCHEDULED, IN_PROGRESS, or MISSED), across both the Sitting Update Modal and Collect & Bill Sitting Modal.' },
      { type: 'BUG_FIX', text: 'Implemented automatic chronological sitting re-sequencing (orderPlanSittingsChronologically & resequencePlanSittingsAndSync) so scheduling or inserting a sitting between existing dates places it between those dates (e.g. 30/11/2026 between 28/11/2026 and 05/12/2026 becomes Sitting #4, shifting 05/12/2026 to Sitting #5) instead of appending after the last sitting.' },
      { type: 'MINOR', text: 'Upgraded "+ Insert Sitting" with a dedicated Chronological Sitting Insertion Modal showing live position preview, plus "Next Eligible to Complete" / "Complete Sitting #X First" indicators on every sitting row.' }
    ]
  },
  {
    id: 'rel-1.13.0',
    version: '1.13.0',
    major: 1,
    minor: 13,
    patch: 0,
    release_type: 'MINOR',
    title: 'Master Treatment Plans & Pricing Catalog, Add/Edit/Disable Plans, Per-Sitting Due Dates & Unscheduled Plans Pool',
    released_at: '2026-11-30T19:40:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Plans & Services Master Catalog',
      'Dental & Orthodontic Case Files',
      'Follow-ups & Recall Command Center',
      'Clinical Overview Dashboard'
    ],
    changes: [
      { type: 'MINOR', text: 'Upgraded "Plans & Services" Master Catalog with full Add, Edit, and Enable/Disable management for Treatment Plans (Total Price in BHD, Number of Sittings 1–36, Default Interval Days, and Stage Titles) as well as Single Services.' },
      { type: 'MINOR', text: 'Added Edit Plan, Enable/Disable Plan, and Per-Sitting Due Date assignment (Auto-Fill Interval or Leave Unscheduled) in Case Manager, automatically syncing all scheduled sitting due dates and full Plan Schedule Overview to Caller Follow-Ups.' },
      { type: 'MINOR', text: 'Added actionable "Unscheduled Treatment Plans — Action Required" lists for Doctors & Admins in Case Manager/Dashboard plus a dedicated Receptionist "Unscheduled Plans Pool" KPI & Action Queue in Follow-Ups & Recall showing all plans lying without a schedule.' }
    ]
  },
  {
    id: 'rel-1.12.0',
    version: '1.12.0',
    major: 1,
    minor: 12,
    patch: 0,
    release_type: 'MINOR',
    title: 'Wide Case File Modal, Light-Theme 4-Card Auto-Moving Priority Queue & Priority Calling Reasons',
    released_at: '2026-11-30T12:28:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Dental & Orthodontic Case Files Modal',
      'Follow-ups & Recall Priority Queue',
      'Searchable Patient Selector'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Widened the Open New Dental / Orthodontic Case File modal (max-w-5xl) and fixed SearchablePatientSelect min-width overflow so Patient, Specialty Department, and Attending Doctor fields never overlap or truncate.' },
      { type: 'MINOR', text: 'Converted the Receptionist Priority Call Queue to a clean Light Theme displaying up to 4 cards at a time (with batch pagination), automatically moving logged/rescheduled/booked calls out of the active queue so the next call slides in, and automatically returning callbacks to #1 when their scheduled time arrives.' },
      { type: 'MINOR', text: 'Added Priority Level (High / Normal / Low) and explicit "Reason for Priority for Calling" (auto-computed + editable presets/text) across Priority Cards, Follow-Up Table rows, Call Timeline, and Log/Create Recall modals.' }
    ]
  },
  {
    id: 'rel-1.11.0',
    version: '1.11.0',
    major: 1,
    minor: 11,
    patch: 0,
    release_type: 'MINOR',
    title: 'Receptionist Call Command Dashboard, Live Missed/Priority Queue, Status Breakdown & Call Timeline Modal',
    released_at: '2026-11-30T12:10:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Follow-ups & Recall Command Center'
    ],
    changes: [
      { type: 'MINOR', text: 'Added top-of-page Receptionist Call Command KPIs: Calls Made Today, Follow-Up Calls Today, Missed / Time-Over Calls (split by Time-Over Today vs Previous Days), and Booked & Confirmed.' },
      { type: 'MINOR', text: 'Added interactive Status Breakdown filter pills across all outcomes (Not Called, No Answer 1, No Answer 2, Busy Line, Call Later, WhatsApp Sent, Confirmed Coming, Booked) plus a live "Who to Call Next" Priority Queue ranked by urgency so zero calls are missed.' },
      { type: 'MINOR', text: 'Added a dedicated "Timeline" button on every follow-up row opening a full chronological Call Timeline Modal with every call attempt, outcome, receptionist note, and scheduled callback.' }
    ]
  },
  {
    id: 'rel-1.10.0',
    version: '1.10.0',
    major: 1,
    minor: 10,
    patch: 0,
    release_type: 'MINOR',
    title: 'Next Call Date, Time to Call & Callback History in Follow-Ups & Recall Queue',
    released_at: '2026-11-30T11:57:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Follow-ups & Recall Queue',
      'Single-Patient Clinical Sidebar'
    ],
    changes: [
      { type: 'MINOR', text: 'Added Next Date of Call and Time to Call inputs (with 12-hour formatted display and +30 Mins, +1 Hour, +2 Hours, Tomorrow 10 AM/5 PM, and +3 Days quick callback presets) in both the Log Patient Recall Outcome modal and Create Follow-Up Reminder modal.' },
      { type: 'MINOR', text: 'Added per-follow-up Call Attempt History tracking, chronological sorting by Next Call Date & Time, overdue-time highlighting, and live Recall Call Time display inside the Single-Patient Left Sidebar.' }
    ]
  },
  {
    id: 'rel-1.9.0',
    version: '1.9.0',
    major: 1,
    minor: 9,
    patch: 0,
    release_type: 'MINOR',
    title: 'Focused Single-Patient Clinical Left Sidebar (Next Appointment, Visit Timeline, Payments & Recent Attachments)',
    released_at: '2026-11-30T10:56:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Dental & Orthodontic Case Files',
      'Patient File Workspace (Patients & CPR)',
      'Single-Patient Clinical Sidebar'
    ],
    changes: [
      { type: 'MINOR', text: 'Separated the All Case Files Directory from the focused Single-Patient Case File workspace so other patients\' files are never displayed on the left side when viewing a particular patient.' },
      { type: 'MINOR', text: 'Added a dedicated Single-Patient Left Sidebar displaying: (1) Next Appointment Date, (2) Last Visit Timeline, (3) Payment History with financial summary, and (4) Just-Added Attachment Details right below with instant preview.' }
    ]
  },
  {
    id: 'rel-1.8.0',
    version: '1.8.0',
    major: 1,
    minor: 8,
    patch: 0,
    release_type: 'MINOR',
    title: 'Patient Portrait & Live Clinical / X-Ray Images Filmstrip Inside Patient Dental Chart',
    released_at: '2026-11-30T10:36:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Full Patient Dental Chart (Original + 3D)',
      'Dental & Orthodontic Case Files'
    ],
    changes: [
      { type: 'MINOR', text: 'Added Patient Portrait avatars across Case File sidebar cards, the Case File Header Banner, and the Full Patient Dental Chart header.' },
      { type: 'MINOR', text: 'Added an interactive Patient Portrait, Intraoral Photos & X-Ray Images reference filmstrip and full-screen clinical lightbox viewer (Zoom, Rotate 90°, X-Ray Negative Invert, Previous/Next navigation, and 1-click Upload) directly inside the Dental Chart.' }
    ]
  },
  {
    id: 'rel-1.7.0',
    version: '1.7.0',
    major: 1,
    minor: 7,
    patch: 0,
    release_type: 'MINOR',
    title: 'Unified Vitals, X-Rays & Document Uploads Inside Patient File & Case File',
    released_at: '2026-11-29T23:05:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Patient File Workspace (Patients & CPR)',
      'Dental & Orthodontic Case Files',
      'Horizontal Navigation Menu'
    ],
    changes: [
      { type: 'MINOR', text: 'Consolidated Vitals & X-Rays directly inside the Patient File (removing the standalone top menu item) with live X-Ray/Vitals badges on every Patient Card and 1-click access to Vitals, OPG/IOPA/CBCT X-Rays, and multi-format clinical files.' },
      { type: 'MINOR', text: 'Added direct "Upload X-Ray / File" and "Log Vitals" actions plus an integrated Vitals, X-Rays & Uploads workspace right inside every Case File, automatically syncing files with the Patient File and recording uploads in the Case Transaction Log.' }
    ]
  },
  {
    id: 'rel-1.6.0',
    version: '1.6.0',
    major: 1,
    minor: 6,
    patch: 0,
    release_type: 'MINOR',
    title: 'Multi-Select Doctor Filter Dropdown with All / Dental / Ortho Presets in Calendar View',
    released_at: '2026-11-29T22:48:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Multi-Doctor Appointment Calendar'
    ],
    changes: [
      { type: 'MINOR', text: 'Upgraded the Calendar View Doctor Selection dropdown from single-select to full Multi-Select with "All Doctors" master checkbox, individual doctor checkboxes, instant search, Dental/Ortho/Clear quick presets, 1-click "Only" focus, and removable active-doctor filter chips.' }
    ]
  },
  {
    id: 'rel-1.5.1',
    version: '1.5.1',
    major: 1,
    minor: 5,
    patch: 1,
    release_type: 'BUG_FIX',
    title: 'Clean Clinical Popup Alert/Confirm/Prompt Modals & Doctor Account Login Fix',
    released_at: '2026-11-29T22:33:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Global Clinical Popup Alerts & Dialogs',
      'Doctor Authentication & Bidirectional Account Sync',
      'Cloud Sync Password Preservation'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Replaced all native browser alert/confirm/prompt dialogs with a unified, clean Clinical Popup Message & Confirmation/Reason Modal system.' },
      { type: 'BUG_FIX', text: 'Fixed Doctor login by adding bidirectional Doctor ↔ User account synchronization, seeding missing Doctor/Receptionist accounts on existing databases, preserving password_hash during server sync, and adding Username/Password management on Doctor Profiles.' }
    ]
  },
  {
    id: 'rel-1.5.0',
    version: '1.5.0',
    major: 1,
    minor: 5,
    patch: 0,
    release_type: 'MINOR',
    title: 'Full Patient Original Anatomical & 3D Dental Chart, Sitting Billing/24h Lock & Admin Unlock Engine',
    released_at: '2026-11-29T22:15:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Case Files — Full Patient Dental Chart (Original + 3D Jaw)',
      'Multi-Sitting Lock & Delete Governance',
      'Admin Unlock Override & Case Transaction Audit Log',
      'Billing & Collections Lock Integration'
    ],
    changes: [
      { type: 'MINOR', text: 'Added Full Patient Dental Chart inside Case Files featuring Original Anatomical Crown/Root/5-Surface View + Interactive 360° 3D Rotatable Jaw View for marking Root Canal, Caries, Fillings, Crowns, Implants, Extractions, and Ortho Brackets by specific tooth surface/area.' },
      { type: 'MINOR', text: 'Implemented Doctor Delete-Before-Billing for unconfirmed sittings within 24 hours, plus automatic locking upon Billing, Procedure Confirmation, or after 24 hours.' },
      { type: 'MINOR', text: 'Added Admin Override & "Open / Unlock for Doctor" authorization workflow, recording every chart, sitting, billing, and unlock transaction with exact Date, Time, Actor, and Before/After changes.' }
    ]
  },
  {
    id: 'rel-1.4.0',
    version: '1.4.0',
    major: 1,
    minor: 4,
    patch: 0,
    release_type: 'MINOR',
    title: 'Dental / Ortho / Both & Male / Female Visual Identity Icons Across Cards & Calendar',
    released_at: '2026-11-29T21:41:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Patient Directory Cards & Search',
      'Doctors Management & Profiles',
      'Multi-Doctor Appointment Calendar'
    ],
    changes: [
      { type: 'MINOR', text: 'Added automatic Dental, Ortho, or Both (Dental & Ortho) specialty icon badges on every Patient Card based on their bookings, case files, and treatment plans, plus a Specialty filter.' },
      { type: 'MINOR', text: 'Added Dental, Ortho, or Both department icons on Doctor Profiles and Multi-Doctor Calendar column headers & appointment blocks.' },
      { type: 'MINOR', text: 'Added distinct Male (♂) and Female (♀) gender icon badges for both Doctors and Patients across Patient Cards, Doctor Cards, Search Selectors, and Calendar.' }
    ]
  },
  {
    id: 'rel-1.3.1',
    version: '1.3.1',
    major: 1,
    minor: 3,
    patch: 1,
    release_type: 'BUG_FIX',
    title: 'Settings Sub-Navigation Horizontal Scroller & Overflow Controls',
    released_at: '2026-11-29T21:32:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Settings Sub-Menu Navigation'
    ],
    changes: [
      { type: 'BUG_FIX', text: 'Added a visible styled horizontal scrollbar, Left/Right quick-scroll arrow buttons, mouse-wheel horizontal scrolling, and auto-scroll-into-view when Settings sub-tabs overflow horizontally.' }
    ]
  },
  {
    id: 'rel-1.3.0',
    version: '1.3.0',
    major: 1,
    minor: 3,
    patch: 0,
    release_type: 'MINOR',
    title: 'Doctor & Staff Shift Templates with Strict Calendar Off-Shift Slot Blocking',
    released_at: '2026-11-29T21:08:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Settings — Operating Hours, Breaks & Doctor Schedules',
      'Multi-Doctor Appointment Calendar',
      'Staff & Doctor Shift Roster',
      'Follow-Up Sitting Scheduler'
    ],
    changes: [
      { type: 'MINOR', text: 'Added Shift Master & Doctor/Staff Schedules under Settings → Operating Hours & Breaks (Morning 7:00 AM – 2:00 PM, Evening 2:00 PM – 8:00 PM, Full Day 7:00 AM – 8:00 PM, plus custom shifts).' },
      { type: 'MINOR', text: 'Implemented strict Calendar Off-Shift, Weekly Off-Day, Doctor Break, and Leave Date slot blocking across all users for new bookings, drag-and-drop rescheduling, reschedule modals, and follow-up bookings.' },
      { type: 'MINOR', text: 'Added Staff Shift Roster management for Receptionists, Branch Admins, and Clinical Support Staff across all branches.' }
    ]
  },
  {
    id: 'rel-1.2.0',
    version: '1.2.0',
    major: 1,
    minor: 2,
    patch: 0,
    release_type: 'MINOR',
    title: 'Global Menu, Header & Footer Solid/Gradient Background & Font Color Engine',
    released_at: '2026-11-29T01:12:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Settings & Global Appearance',
      'Navigation & Brand Identity',
      'Multi-Location Cloud Sync'
    ],
    changes: [
      { type: 'MINOR', text: 'Added full Settings customizer for Navigation Menu, Top Header, and Footer Background Colors (Solid & Linear Gradient options) and Font Colors.' },
      { type: 'MINOR', text: 'Synchronized global UI brand color settings via IndexedDB & MySQL server sync so saved colors apply across all clinic locations.' },
      { type: 'BUG_FIX', text: 'Added explicit class-based dark-mode CSS variant so Light Theme remains strictly active by default regardless of OS dark-mode preference.' }
    ]
  },
  {
    id: 'rel-1.1.0',
    version: '1.1.0',
    major: 1,
    minor: 1,
    patch: 0,
    release_type: 'MINOR',
    title: 'Light-Theme Default Login Portal & Al Rabeeh Brand Blue (#1C8DCD) Navigation Bar',
    released_at: '2026-11-29T01:05:00+05:30',
    released_by: 'SaNDS Lab Engineering',
    modules_impacted: [
      'Authentication & RBAC',
      'Navigation & Brand Identity',
      'Audit & Version Control'
    ],
    changes: [
      { type: 'MINOR', text: 'Updated Login Screen to default to Light Theme on startup with a 1-click user toggle for optional Dark Mode.' },
      { type: 'MINOR', text: 'Standardized the primary horizontal navigation menu bar background strictly to official Al Rabeeh Brand Blue (#1C8DCD) across both Light and Dark modes.' }
    ]
  },
  {
    id: 'rel-1.0.0',
    version: '1.0.0',
    major: 1,
    minor: 0,
    patch: 0,
    release_type: 'MAJOR', // 'MAJOR' | 'MINOR' | 'BUG_FIX'
    title: 'Al Rabeeh Dental & Orthodontic EMRS — Initial Master Production Release',
    released_at: '2026-11-29T00:40:00.000Z',
    released_by: 'SaNDS Lab Engineering & Dr. Tariq Al Rabeeh',
    modules_impacted: [
      'Authentication & RBAC',
      'Bahrain Smart CPR Integration',
      'Multi-Branch & 6-Clinic Network',
      'Dental & Ortho Case Files',
      'Multi-Sitting Treatment Plans (RCT & Braces)',
      'Follow-ups & Recall Engine',
      'Approved Plan Collections & Receipts',
      'Super Admin Immutable Audit Logs',
      'Semantic Version Release Timeline'
    ],
    changes: [
      { type: 'MAJOR', text: 'Implemented secure Role-Based Login Screen & Session Authentication across Super Admin, Branch Admin, Doctor, and Receptionist roles.' },
      { type: 'MAJOR', text: 'Engineered Dental & Orthodontic Case File Workspace with interactive 32-Tooth FDI Odontogram (#11–#48) & Arch selection.' },
      { type: 'MAJOR', text: 'Added Doctor Suggested & Approved Treatment Plans with Multi-Sitting Clinical Tracker (e.g., 3–4 Sittings for Root Canal, 12–24 Sittings for Ortho Braces/Aligners).' },
      { type: 'MAJOR', text: 'Integrated Follow-ups & Recall Tracker and Approved Plan Collections & Receipt Ledger (3-decimal BHD, Cash/BenefitPay/Credimax/Cheque/EazyPay).' },
      { type: 'MAJOR', text: 'Activated system-wide Immutable Audit Trail logging every Create, Edit/Update (Before/After diff), Delete, and Login/Logout for Super Admin oversight.' },
      { type: 'MINOR', text: 'Preserved verified Bahrain & GCC Smart Card USB Hardware Integration (Front-Chip & Back-Chip CPR Cards) and Offline-First IndexedDB + MySQL Sync.' }
    ]
  }
];

// Seed Fresh Multi-Branch Clinic Data (v1.0.0)
export async function seedFreshMultiBranchData() {
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0];
  const nextWeek = new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0];
  const overdueDate = new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0];

  setAuditHooksSuppressed(true);
  try {
    // 1. Clear existing tables
    await Promise.all([
      db.branches.clear(),
      db.users.clear(),
      db.doctors.clear(),
      db.services.clear(),
      db.patients.clear(),
      db.appointments.clear(),
      db.vitals.clear(),
      db.attachments.clear(),
      db.case_files.clear(),
      db.treatment_plans.clear(),
      db.treatment_sittings.clear(),
      db.follow_ups.clear(),
      db.collections.clear(),
      db.version_releases.clear(),
      db.settings.clear(),
      db.outbox_sync.clear()
    ]);

    // 2. Seed Al Rabeeh Clinic Branches (6 SLA Bahrain Branches + Flagship Centers)
    await db.branches.bulkPut([
      {
        id: 'branch-mnm',
        code: 'MNM',
        name: 'Al Rabeeh Hamad Town / Manama HQ',
        prefix: 'ARB-MNM',
        phone: '+973 1722 3344',
        address: 'Building 124, Road 3801, Hamad Town / Manama, Bahrain',
        color: '#0a2540',
        country: 'Bahrain',
        currency_code: 'BHD',
        currency_symbol: 'BD',
        currency_decimals: 3,
        timezone: 'Asia/Bahrain',
        date_format: 'DD/MM/YYYY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'branch-muh',
        code: 'MUH',
        name: 'Al Rabeeh Muharraq Branch',
        prefix: 'ARB-MUH',
        phone: '+973 1734 1122',
        address: 'Road 2104, Block 221, Muharraq, Bahrain',
        color: '#ea580c',
        country: 'Bahrain',
        currency_code: 'BHD',
        currency_symbol: 'BD',
        currency_decimals: 3,
        timezone: 'Asia/Bahrain',
        date_format: 'DD/MM/YYYY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'branch-rfa',
        code: 'ISA',
        name: 'Al Rabeeh Isa Town & Riffa Branch',
        prefix: 'ARB-ISA',
        phone: '+973 1777 5566',
        address: 'Villa 45, Avenue 12, Isa Town, Bahrain',
        color: '#059669',
        country: 'Bahrain',
        currency_code: 'BHD',
        currency_symbol: 'BD',
        currency_decimals: 3,
        timezone: 'Asia/Bahrain',
        date_format: 'DD/MM/YYYY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'branch-sef',
        code: 'BUD',
        name: 'Al Rabeeh Budaiya & Seef Branch',
        prefix: 'ARB-BUD',
        phone: '+973 1758 9900',
        address: 'Budaiya Highway Medical Plaza, Bahrain',
        color: '#0284c7',
        country: 'Bahrain',
        currency_code: 'BHD',
        currency_symbol: 'BD',
        currency_decimals: 3,
        timezone: 'Asia/Bahrain',
        date_format: 'DD/MM/YYYY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'branch-gal',
        code: 'GAL',
        name: 'Al Rabeeh Galali Branch',
        prefix: 'ARB-GAL',
        phone: '+973 1733 4488',
        address: 'Galali Commercial Avenue, Block 253, Bahrain',
        color: '#7c3aed',
        country: 'Bahrain',
        currency_code: 'BHD',
        currency_symbol: 'BD',
        currency_decimals: 3,
        timezone: 'Asia/Bahrain',
        date_format: 'DD/MM/YYYY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'branch-sit',
        code: 'SIT',
        name: 'Al Rabeeh Sitra Branch',
        prefix: 'ARB-SIT',
        phone: '+973 1773 9911',
        address: 'Sitra Mall Road, Block 601, Sitra, Bahrain',
        color: '#d97706',
        country: 'Bahrain',
        currency_code: 'BHD',
        currency_symbol: 'BD',
        currency_decimals: 3,
        timezone: 'Asia/Bahrain',
        date_format: 'DD/MM/YYYY',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]);

    // 3. Seed Users & Staff Roles with Passwords for Login Screen
    await db.users.bulkPut([
      {
        id: 'usr-superadmin',
        username: 'superadmin',
        password_hash: 'admin123',
        full_name: 'Dr. Tariq Al Rabeeh (Executive Super Admin)',
        role: 'SUPER_ADMIN',
        branch_id: null,
        email: 'director@alrabeeh.bh',
        phone: '+973 3900 0001',
        is_active: true
      },
      {
        id: 'usr-admin-mnm',
        username: 'admin_manama',
        password_hash: 'admin123',
        full_name: 'Fatima Al-Sayed (Branch Admin)',
        role: 'BRANCH_ADMIN',
        branch_id: 'branch-mnm',
        email: 'manama.admin@alrabeeh.bh',
        phone: '+973 3911 1111',
        is_active: true
      },
      {
        id: 'usr-rec-mnm',
        username: 'reception_manama',
        password_hash: 'rec123',
        full_name: 'Ali Al-Balooshi (Front Desk Reception)',
        role: 'RECEPTIONIST',
        branch_id: 'branch-mnm',
        email: 'manama.reception@alrabeeh.bh',
        phone: '+973 1722 3344',
        is_active: true
      },
      {
        id: 'usr-doc-salman',
        username: 'dr_salman',
        password_hash: 'doc123',
        full_name: 'Dr. Salman Al-Khalifa',
        specialty: 'Endodontics, RCT & Implantology',
        role: 'DOCTOR',
        branch_id: 'branch-mnm',
        email: 'dr.salman@alrabeeh.bh',
        phone: '+973 3922 1100',
        is_active: true
      },
      {
        id: 'usr-doc-sarah',
        username: 'dr_sarah',
        password_hash: 'doc123',
        full_name: 'Dr. Sarah Al-Mahmood',
        specialty: 'Orthodontics & Invisible Aligners',
        role: 'DOCTOR',
        branch_id: 'branch-mnm',
        email: 'dr.sarah@alrabeeh.bh',
        phone: '+973 3933 2211',
        is_active: true
      },
      {
        id: 'usr-admin-rfa',
        username: 'admin_riffa',
        password_hash: 'admin123',
        full_name: 'Khalid Al-Dosari (Isa Town Admin)',
        role: 'BRANCH_ADMIN',
        branch_id: 'branch-rfa',
        email: 'isatown.admin@alrabeeh.bh',
        phone: '+973 3922 2222',
        is_active: true
      },
      {
        id: 'usr-rec-rfa',
        username: 'reception_riffa',
        password_hash: 'rec123',
        full_name: 'Huda Al-Nuaimi (Isa Town Reception)',
        role: 'RECEPTIONIST',
        branch_id: 'branch-rfa',
        email: 'isatown.reception@alrabeeh.bh',
        phone: '+973 1777 5566',
        is_active: true
      },
      {
        id: 'usr-doc-noor',
        username: 'dr_noor',
        password_hash: 'doc123',
        full_name: 'Dr. Noor Al-Hassan',
        specialty: 'Endodontics & Root Canal Specialist',
        role: 'DOCTOR',
        branch_id: 'branch-rfa',
        email: 'dr.noor@alrabeeh.bh',
        phone: '+973 3944 3322',
        is_active: true
      },
      {
        id: 'usr-doc-tariq',
        username: 'dr_tariq',
        password_hash: 'doc123',
        full_name: 'Dr. Tariq Al-Ghatam',
        specialty: 'General Dental Surgeon & Restorative Care',
        role: 'DOCTOR',
        branch_id: 'branch-rfa',
        email: 'dr.tariq@alrabeeh.bh',
        phone: '+973 3955 4433',
        is_active: true
      },
      {
        id: 'usr-admin-sef',
        username: 'admin_seef',
        password_hash: 'admin123',
        full_name: 'Mariam Bucheeri (Budaiya Branch Admin)',
        role: 'BRANCH_ADMIN',
        branch_id: 'branch-sef',
        email: 'budaiya.admin@alrabeeh.bh',
        phone: '+973 3933 3333',
        is_active: true
      },
      {
        id: 'usr-rec-sef',
        username: 'reception_seef',
        password_hash: 'rec123',
        full_name: 'Dana Al-Ghatam (Budaiya Front Desk)',
        role: 'RECEPTIONIST',
        branch_id: 'branch-sef',
        email: 'budaiya.reception@alrabeeh.bh',
        phone: '+973 1758 9900',
        is_active: true
      },
      {
        id: 'usr-doc-reem',
        username: 'dr_reem',
        password_hash: 'doc123',
        full_name: 'Dr. Reem Al-Kooheji',
        specialty: 'Cosmetic Dentistry & Prosthodontics',
        role: 'DOCTOR',
        branch_id: 'branch-sef',
        email: 'dr.reem@alrabeeh.bh',
        phone: '+973 3966 5544',
        is_active: true
      },
      {
        id: 'usr-doc-adel',
        username: 'dr_adel',
        password_hash: 'doc123',
        full_name: 'Dr. Adel Bukamal',
        specialty: 'Orthodontics & Dentofacial Orthopedics',
        role: 'DOCTOR',
        branch_id: 'branch-sef',
        email: 'dr.adel@alrabeeh.bh',
        phone: '+973 3977 6655',
        is_active: true
      },
      {
        id: 'usr-admin-muh',
        username: 'admin_muharraq',
        password_hash: 'admin123',
        full_name: 'Zainab Al-Majed (Muharraq Branch Admin)',
        role: 'BRANCH_ADMIN',
        branch_id: 'branch-muh',
        email: 'muharraq.admin@alrabeeh.bh',
        phone: '+973 3944 4444',
        is_active: true
      },
      {
        id: 'usr-rec-muh',
        username: 'reception_muharraq',
        password_hash: 'rec123',
        full_name: 'Ahmed Al-Kaabi (Muharraq Front Desk)',
        role: 'RECEPTIONIST',
        branch_id: 'branch-muh',
        email: 'muharraq.reception@alrabeeh.bh',
        phone: '+973 1734 1122',
        is_active: true
      },
      {
        id: 'usr-doc-layla',
        username: 'dr_layla',
        password_hash: 'doc123',
        full_name: 'Dr. Layla Al-Jowder',
        specialty: 'Pediatric Dentistry & Preventive Care',
        role: 'DOCTOR',
        branch_id: 'branch-muh',
        email: 'dr.layla@alrabeeh.bh',
        phone: '+973 3988 7766',
        is_active: true
      },
      {
        id: 'usr-doc-hamad',
        username: 'dr_hamad',
        password_hash: 'doc123',
        full_name: 'Dr. Hamad Al-Thawadi',
        specialty: 'Oral Surgery & Endodontics',
        role: 'DOCTOR',
        branch_id: 'branch-muh',
        email: 'dr.hamad@alrabeeh.bh',
        phone: '+973 3999 8877',
        is_active: true
      }
    ]);

    // 4. Seed Doctors
    await db.doctors.bulkPut([
      {
        id: 'doc-mnm-1',
        name: 'Dr. Salman Al-Khalifa',
        gender: 'MALE',
        specialty: 'Endodontics, RCT & Implantology',
        department: 'DENTAL',
        qualification: 'BDS, MSc Endodontics & Oral Surgery (UK)',
        room_number: 'Room 101',
        chair_number: 'Chair 1 (Dental & RCT)',
        primary_branch_id: 'branch-mnm',
        branches_assigned: ['branch-mnm'],
        phone: '+973 3922 1100',
        email: 'dr.salman@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=200&auto=format&fit=crop&q=80',
        color_tag: '#0a2540',
        start_time: '07:00',
        end_time: '14:00',
        shift_id: 'shift-morning',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-mnm-2',
        name: 'Dr. Sarah Al-Mahmood',
        gender: 'FEMALE',
        specialty: 'Orthodontics & Invisible Aligners',
        department: 'ORTHO',
        qualification: 'DDS, Orthodontics Board Certified',
        room_number: 'Room 102',
        chair_number: 'Chair 2 (Orthodontics)',
        primary_branch_id: 'branch-mnm',
        branches_assigned: ['branch-mnm'],
        phone: '+973 3933 2211',
        email: 'dr.sarah@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1594824813598-a1c6a6f65152?w=200&auto=format&fit=crop&q=80',
        color_tag: '#ea580c',
        start_time: '14:00',
        end_time: '20:00',
        shift_id: 'shift-evening',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-rfa-1',
        name: 'Dr. Noor Al-Hassan',
        gender: 'FEMALE',
        specialty: 'Endodontics & Root Canal Specialist',
        department: 'DENTAL',
        qualification: 'BDS, Endodontics Master (Cairo)',
        room_number: 'Room 201',
        chair_number: 'Chair 1 (Endo & RCT)',
        primary_branch_id: 'branch-rfa',
        branches_assigned: ['branch-rfa'],
        phone: '+973 3944 3322',
        email: 'dr.noor@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=200&auto=format&fit=crop&q=80',
        color_tag: '#059669',
        start_time: '07:00',
        end_time: '14:00',
        shift_id: 'shift-morning',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-rfa-2',
        name: 'Dr. Tariq Al-Ghatam',
        gender: 'MALE',
        specialty: 'General Dental & Orthodontic Care',
        department: 'BOTH',
        qualification: 'BDS, Restorative & Ortho Fellow (UK)',
        room_number: 'Room 202',
        chair_number: 'Chair 2 (Dental & Ortho)',
        primary_branch_id: 'branch-rfa',
        branches_assigned: ['branch-rfa'],
        phone: '+973 3955 4433',
        email: 'dr.tariq@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=200&auto=format&fit=crop&q=80',
        color_tag: '#0284c7',
        start_time: '07:00',
        end_time: '20:00',
        shift_id: 'shift-fullday',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-sef-1',
        name: 'Dr. Reem Al-Kooheji',
        gender: 'FEMALE',
        specialty: 'Cosmetic Dentistry & Prosthodontics',
        department: 'DENTAL',
        qualification: 'BDS, AACD Cosmetic Fellow (USA)',
        room_number: 'Room 301',
        chair_number: 'Chair 1 (Aesthetics)',
        primary_branch_id: 'branch-sef',
        branches_assigned: ['branch-sef'],
        phone: '+973 3966 5544',
        email: 'dr.reem@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1594824813585-802526e033d5?w=200&auto=format&fit=crop&q=80',
        color_tag: '#7c3aed',
        start_time: '07:00',
        end_time: '14:00',
        shift_id: 'shift-morning',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-sef-2',
        name: 'Dr. Adel Bukamal',
        gender: 'MALE',
        specialty: 'Orthodontics & Dentofacial Orthopedics',
        department: 'ORTHO',
        qualification: 'MDS Orthodontics (UK)',
        room_number: 'Room 302',
        chair_number: 'Chair 2 (Ortho)',
        primary_branch_id: 'branch-sef',
        branches_assigned: ['branch-sef'],
        phone: '+973 3977 6655',
        email: 'dr.adel@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=200&auto=format&fit=crop&q=80',
        color_tag: '#ea580c',
        start_time: '14:00',
        end_time: '20:00',
        shift_id: 'shift-evening',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-muh-1',
        name: 'Dr. Layla Al-Jowder',
        gender: 'FEMALE',
        specialty: 'Pediatric Dental & Interceptive Orthodontics',
        department: 'BOTH',
        qualification: 'MDS Pediatric & Ortho Care',
        room_number: 'Room 401',
        chair_number: 'Chair 1 (Dental & Ortho)',
        primary_branch_id: 'branch-muh',
        branches_assigned: ['branch-muh'],
        phone: '+973 3988 7766',
        email: 'dr.layla@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=200&auto=format&fit=crop&q=80',
        color_tag: '#d97706',
        start_time: '07:00',
        end_time: '20:00',
        shift_id: 'shift-fullday',
        slot_duration_mins: 30,
        is_active: true
      },
      {
        id: 'doc-muh-2',
        name: 'Dr. Hamad Al-Thawadi',
        gender: 'MALE',
        specialty: 'Oral Surgery & Endodontics',
        department: 'DENTAL',
        qualification: 'BDS, Laser & Surgical Fellow',
        room_number: 'Room 402',
        chair_number: 'Chair 2 (Surgical)',
        primary_branch_id: 'branch-muh',
        branches_assigned: ['branch-muh'],
        phone: '+973 3999 8877',
        email: 'dr.hamad@alrabeeh.bh',
        photo_url: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=200&auto=format&fit=crop&q=80',
        color_tag: '#0a2540',
        start_time: '14:00',
        end_time: '20:00',
        shift_id: 'shift-evening',
        slot_duration_mins: 30,
        is_active: true
      }
    ]);

    // 5. Seed Dental & Ortho Services Catalog (with Default Sitting Counts!)
    await db.services.bulkPut([
      {
        id: 'srv-1',
        name: 'Comprehensive Dental Examination & Consultation',
        category: 'Diagnostic',
        department: 'DENTAL',
        default_duration_mins: 30,
        required_slots: 1,
        default_sittings: 1,
        price: 15.000,
        description: 'Complete oral cavity examination, digital X-rays evaluation, and case diagnosis.',
        is_active: true
      },
      {
        id: 'srv-2',
        name: 'Scaling, Polishing & Ultrasonic Deep Cleaning',
        category: 'Preventive',
        department: 'DENTAL',
        default_duration_mins: 30,
        required_slots: 1,
        default_sittings: 1,
        price: 25.000,
        description: 'Ultrasonic tartar removal, plaque removal, and fluoride polish.',
        is_active: true
      },
      {
        id: 'srv-3',
        name: 'Root Canal Treatment (Multi-Sitting Molar RCT)',
        category: 'Endodontics',
        department: 'DENTAL',
        default_duration_mins: 60,
        required_slots: 2,
        default_sittings: 4,
        price: 120.000,
        description: 'Complete 3–4 sitting rotary endodontic protocol: Access & Extirpation, BMP, Obturation, and Core Build-up.',
        is_active: true
      },
      {
        id: 'srv-4',
        name: 'Composite Aesthetic Filling (Per Tooth)',
        category: 'Restorative',
        department: 'DENTAL',
        default_duration_mins: 30,
        required_slots: 1,
        default_sittings: 1,
        price: 20.000,
        description: 'Tooth-colored composite resin restoration with light curing.',
        is_active: true
      },
      {
        id: 'srv-5',
        name: 'Surgical Tooth / Impacted Molar Extraction',
        category: 'Oral Surgery',
        department: 'DENTAL',
        default_duration_mins: 60,
        required_slots: 2,
        default_sittings: 2,
        price: 45.000,
        description: 'Complex wisdom tooth extraction + suture removal review sitting.',
        is_active: true
      },
      {
        id: 'srv-6',
        name: 'Titanium Dental Implant Placement (Multi-Stage)',
        category: 'Implantology',
        department: 'DENTAL',
        default_duration_mins: 90,
        required_slots: 3,
        default_sittings: 3,
        price: 280.000,
        description: '3-Sitting Implantology: Surgical Fixture, Healing Abutment, and Final Crown Torque.',
        is_active: true
      },
      {
        id: 'srv-7',
        name: 'Zirconia / Porcelain Dental Crown (CAD/CAM)',
        category: 'Prosthodontics',
        department: 'DENTAL',
        default_duration_mins: 60,
        required_slots: 2,
        default_sittings: 2,
        price: 110.000,
        description: '2-Sitting Crown: Tooth Prep & 3D Intraoral Impression + Final Cementation.',
        is_active: true
      },
      {
        id: 'srv-8',
        name: 'Comprehensive Orthodontic Metal Braces (Full Arch)',
        category: 'Orthodontics',
        department: 'ORTHO',
        default_duration_mins: 30,
        required_slots: 1,
        default_sittings: 12,
        price: 650.000,
        description: 'Full orthodontic fixed metal braces package including bonding and monthly archwire adjustment sittings.',
        is_active: true
      },
      {
        id: 'srv-9',
        name: 'Ceramic / Clear Invisible Aligner Orthodontics',
        category: 'Orthodontics',
        department: 'ORTHO',
        default_duration_mins: 30,
        required_slots: 1,
        default_sittings: 10,
        price: 950.000,
        description: 'Digital clear aligner / aesthetic ceramic braces multi-sitting orthodontic correction.',
        is_active: true
      },
      {
        id: 'srv-10',
        name: 'In-Office Zoom Laser Teeth Whitening',
        category: 'Cosmetic',
        department: 'DENTAL',
        default_duration_mins: 60,
        required_slots: 2,
        default_sittings: 1,
        price: 85.000,
        description: 'Advanced dental bleaching for 6–8 shades lighter smile.',
        is_active: true
      }
    ]);

    // 6. Seed Patients
    await db.patients.bulkPut([
      {
        id: 'pat-mnm-1',
        file_number: 'ARB-MNM-26-0001',
        cpr_number: '880512341',
        full_name_en: 'Mohammed Ebrahim Al-Ghatam',
        full_name_ar: 'محمد إبراهيم الغتم',
        phone: '+973 3988 7766',
        email: 'm.ghatam@example.com',
        dob: '1988-05-12',
        gender: 'MALE',
        nationality: 'Bahraini',
        blood_group: 'O+',
        address: 'Road 3801, Block 338, Adliya, Manama',
        emergency_contact_name: 'Fatima Al-Ghatam (Wife)',
        emergency_contact_phone: '+973 3911 2233',
        photo_base64: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
        allergies: 'Penicillin',
        medical_alerts: 'Hypertension (Medicated)',
        home_branch_id: 'branch-mnm',
        created_at_branch_id: 'branch-mnm',
        source: 'CARD_READER',
        dental_chart: [
          {
            id: 'dc-seed-46-rct',
            tooth: '46',
            procedure_id: 'RCT',
            procedure_label: 'Root Canal Treatment (RCT)',
            areas: ['ROOT', 'O', 'D'],
            status: 'IN_PROGRESS',
            confirmed_locked: false,
            notes: '4 Canals (MB, ML, DB, DL) — Disto-Occlusal pulp exposure, rotary F2/F3.',
            doctor_name: 'Dr. Salman Al-Khalifa',
            case_number: 'CF-MNM-26-0001',
            created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
            updated_at: new Date().toISOString()
          },
          {
            id: 'dc-seed-46-crown',
            tooth: '46',
            procedure_id: 'CROWN',
            procedure_label: 'Zirconia / PFM Crown',
            areas: ['FULL'],
            status: 'PLANNED',
            confirmed_locked: false,
            notes: 'Planned Post-Endo Zirconia CAD/CAM Crown (Shade A2).',
            doctor_name: 'Dr. Salman Al-Khalifa',
            case_number: 'CF-MNM-26-0001',
            created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
            updated_at: new Date().toISOString()
          },
          {
            id: 'dc-seed-36-fill',
            tooth: '36',
            procedure_id: 'FILLING',
            procedure_label: 'Composite / Amalgam Filling',
            areas: ['O', 'M'],
            status: 'EXISTING',
            confirmed_locked: true,
            notes: 'Existing Mesio-Occlusal composite restoration.',
            doctor_name: 'Dr. Salman Al-Khalifa',
            created_at: new Date(Date.now() - 86400000 * 14).toISOString(),
            updated_at: new Date(Date.now() - 86400000 * 14).toISOString()
          }
        ],
        created_at: new Date(Date.now() - 86400000 * 14).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'pat-mnm-2',
        file_number: 'ARB-MNM-26-0002',
        cpr_number: '920945672',
        full_name_en: 'Maryam Yousif Bucheeri',
        full_name_ar: 'مريم يوسف بوجيري',
        phone: '+973 3944 1122',
        email: 'maryam.bucheeri@example.com',
        dob: '1992-09-24',
        gender: 'FEMALE',
        nationality: 'Bahraini',
        blood_group: 'A+',
        address: 'Villa 18, Road 210, Juffair, Manama',
        emergency_contact_name: 'Yousif Bucheeri (Father)',
        emergency_contact_phone: '+973 3922 4455',
        photo_base64: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
        allergies: 'None',
        medical_alerts: 'None',
        home_branch_id: 'branch-mnm',
        created_at_branch_id: 'branch-mnm',
        source: 'CARD_READER',
        dental_chart: ['13', '12', '11', '21', '22', '23', '33', '32', '31', '41', '42', '43'].map((t) => ({
          id: `dc-seed-ortho-${t}`,
          tooth: t,
          procedure_id: 'ORTHO_BRACKET',
          procedure_label: 'Ortho Bracket & Archwire',
          areas: ['B'],
          status: 'IN_PROGRESS',
          confirmed_locked: false,
          notes: 'MBT Fixed Metal Bracket + 0.016x0.022 NiTi Archwire',
          doctor_name: 'Dr. Sarah Al-Mahmood',
          case_number: 'CF-MNM-26-0002',
          created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
          updated_at: new Date().toISOString()
        })),
        created_at: new Date(Date.now() - 86400000 * 25).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'pat-rfa-1',
        file_number: 'ARB-ISA-26-0001',
        cpr_number: '871134561',
        full_name_en: 'Jasim Hamad Al-Dosari',
        full_name_ar: 'جاسم حمد الدوسري',
        phone: '+973 3655 4433',
        email: 'jasim.dosari@example.com',
        dob: '1987-11-14',
        gender: 'MALE',
        nationality: 'Bahraini',
        blood_group: 'B+',
        address: 'Villa 450, Road 925, Isa Town',
        emergency_contact_name: 'Hamad Al-Dosari (Father)',
        emergency_contact_phone: '+973 3322 1100',
        photo_base64: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
        allergies: 'None',
        medical_alerts: 'Type 2 Diabetes',
        home_branch_id: 'branch-rfa',
        created_at_branch_id: 'branch-rfa',
        source: 'CARD_READER',
        created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'pat-muh-1',
        file_number: 'ARB-MUH-26-0001',
        cpr_number: '040623451', // Preserves leading zero!
        full_name_en: 'Ali Hasan Al-Jowder',
        full_name_ar: 'علي حسن الجودر',
        phone: '+973 3918 2736',
        email: 'ali.jowder@example.com',
        dob: '2004-06-20',
        gender: 'MALE',
        nationality: 'Bahraini',
        blood_group: 'O+',
        address: 'Road 2101, Block 221, Muharraq',
        emergency_contact_name: 'Hasan Al-Jowder (Father)',
        emergency_contact_phone: '+973 3933 7744',
        photo_base64: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        allergies: 'None',
        medical_alerts: 'None',
        home_branch_id: 'branch-muh',
        created_at_branch_id: 'branch-muh',
        source: 'CARD_READER',
        created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
        updated_at: new Date().toISOString()
      }
    ]);

    // 7. Seed Today's Appointments
    await db.appointments.bulkPut([
      {
        id: 'app-mnm-1',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        service_id: 'srv-3',
        branch_id: 'branch-mnm',
        appointment_date: today,
        start_time: '09:30',
        end_time: '10:30',
        slot_count: 2,
        duration_mins: 60,
        status: 'IN_CHAIR',
        chief_complaint: 'RCT Sitting 3 of 4 — Master Cone & Obturation on Tooth #46.',
        notes: 'Linked to Case CF-MNM-26-0001 / Plan TP-MNM-26-0001.',
        estimated_fee: 30.000,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'app-mnm-2',
        patient_id: 'pat-mnm-2',
        doctor_id: 'doc-mnm-2',
        service_id: 'srv-8',
        branch_id: 'branch-mnm',
        appointment_date: today,
        start_time: '15:00',
        end_time: '15:30',
        slot_count: 1,
        duration_mins: 30,
        status: 'CHECKED_IN',
        chief_complaint: 'Ortho Braces Sitting 3 of 12 — Upper/Lower Archwire Progression.',
        notes: 'Linked to Ortho Case CF-MNM-26-0002.',
        estimated_fee: 50.000,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]);

    // 8. Seed Sample Dental (4-Sitting RCT) & Ortho (12-Sitting Braces) Case Files, Approved Plans, Sittings, Follow-ups & Collections
    await db.case_files.bulkPut([
      {
        id: 'cf-mnm-1',
        case_number: 'CF-MNM-26-0001',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        doctor_name: 'Dr. Salman Al-Khalifa',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        chief_complaint: 'Severe nocturnal throbbing pain and hot sensitivity on lower right first molar (#46).',
        clinical_diagnosis: 'Acute Irreversible Pulpitis with Symptomatic Apical Periodontitis — Tooth #46 (K04.02)',
        selected_teeth: ['46'],
        tooth_conditions: { '46': 'Deep Disto-Occlusal Caries Reaching Pulp — Requires 4-Sitting RCT + Zirconia Crown' },
        ortho_appliance_type: null,
        medical_notes: 'Patient allergic to Penicillin (prescribe Clindamycin if antibiotic needed). Hypertension controlled.',
        status: 'IN_TREATMENT',
        created_by: 'Dr. Salman Al-Khalifa',
        created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'cf-mnm-2',
        case_number: 'CF-MNM-26-0002',
        patient_id: 'pat-mnm-2',
        doctor_id: 'doc-mnm-2',
        doctor_name: 'Dr. Sarah Al-Mahmood',
        branch_id: 'branch-mnm',
        specialty: 'ORTHO',
        chief_complaint: 'Anterior crowding and Class II Division 1 malocclusion seeking fixed braces.',
        clinical_diagnosis: 'Angle Class II Malocclusion with 6mm Overjet & Upper Anterior Crowding',
        selected_teeth: ['13', '12', '11', '21', '22', '23', '33', '32', '31', '41', '42', '43'],
        tooth_conditions: { '11': 'Labial Inclination', '21': 'Mesial Rotation', 'FULL_ARCH': 'Upper & Lower Fixed Metal Orthodontics' },
        ortho_appliance_type: 'METAL_BRACES',
        medical_notes: 'OPG & Lateral Cephalogram verified. Non-extraction 12-sitting orthodontic protocol.',
        status: 'IN_TREATMENT',
        created_by: 'Dr. Sarah Al-Mahmood',
        created_at: new Date(Date.now() - 86400000 * 25).toISOString(),
        updated_at: new Date().toISOString()
      }
    ]);

    await db.treatment_plans.bulkPut([
      {
        id: 'tp-mnm-1',
        plan_number: 'TP-MNM-26-0001',
        case_file_id: 'cf-mnm-1',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        doctor_name: 'Dr. Salman Al-Khalifa',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        title: '4-Sitting Molar Root Canal Treatment + Post-Endo Zirconia Crown (#46)',
        procedures: [
          {
            id: 'proc-1',
            service_id: 'srv-3',
            name: 'Root Canal Treatment (4-Sitting Molar Protocol)',
            tooth_numbers: ['46'],
            sittings_count: 4,
            gross_fee: 120.000,
            discount: 10.000,
            net_fee: 110.000
          },
          {
            id: 'proc-2',
            service_id: 'srv-7',
            name: 'Zirconia CAD/CAM Crown Restoration',
            tooth_numbers: ['46'],
            sittings_count: 1,
            gross_fee: 110.000,
            discount: 0.000,
            net_fee: 110.000
          }
        ],
        total_sittings: 4,
        completed_sittings: 2,
        gross_amount: 230.000,
        discount_amount: 10.000,
        approved_amount: 220.000,
        paid_amount: 110.000,
        balance_amount: 110.000,
        approval_status: 'APPROVED',
        approved_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        approved_by_name: 'Dr. Salman Al-Khalifa (Patient Signed)',
        patient_consent_signed: true,
        clinical_status: 'IN_PROGRESS',
        notes: '50% collected during initial sittings; balance 110.000 BHD payable upon Obturation & Crown delivery.',
        created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'tp-mnm-2',
        plan_number: 'TP-MNM-26-0002',
        case_file_id: 'cf-mnm-2',
        patient_id: 'pat-mnm-2',
        doctor_id: 'doc-mnm-2',
        doctor_name: 'Dr. Sarah Al-Mahmood',
        branch_id: 'branch-mnm',
        specialty: 'ORTHO',
        title: 'Comprehensive Upper & Lower Fixed Metal Braces (12-Sitting Plan)',
        procedures: [
          {
            id: 'proc-ortho-1',
            service_id: 'srv-8',
            name: 'Comprehensive Orthodontic Metal Braces (Full Arch — 12 Sittings)',
            tooth_numbers: ['UPPER_LOWER_ARCH'],
            sittings_count: 12,
            gross_fee: 650.000,
            discount: 50.000,
            net_fee: 600.000
          }
        ],
        total_sittings: 12,
        completed_sittings: 2,
        gross_amount: 650.000,
        discount_amount: 50.000,
        approved_amount: 600.000,
        paid_amount: 250.000,
        balance_amount: 350.000,
        approval_status: 'APPROVED',
        approved_at: new Date(Date.now() - 86400000 * 24).toISOString(),
        approved_by_name: 'Dr. Sarah Al-Mahmood (Ortho Agreement Signed)',
        patient_consent_signed: true,
        clinical_status: 'IN_PROGRESS',
        notes: 'BD 200.000 down payment + BD 50.000 monthly installment per sitting.',
        created_at: new Date(Date.now() - 86400000 * 24).toISOString(),
        updated_at: new Date().toISOString()
      }
    ]);

    // Seed Multi-Sittings for both RCT (4 sittings) and Ortho (first 6 sittings shown + expandable up to 12)
    const rctSittings = [
      {
        id: 'sit-rct-1',
        treatment_plan_id: 'tp-mnm-1',
        case_file_id: 'cf-mnm-1',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        sitting_number: 1,
        total_sittings: 4,
        tooth_numbers: '46',
        stage_title: 'Sitting 1: Access Cavity, Pulp Extirpation & Working Length',
        status: 'COMPLETED',
        scheduled_date: new Date(Date.now() - 86400000 * 10).toISOString().split('T')[0],
        completed_date: new Date(Date.now() - 86400000 * 10).toISOString().split('T')[0],
        doctor_clinical_notes: 'Local anesthesia inferior alveolar nerve block. Rubber dam isolation. 4 canals located (MB, ML, DB, DL). Electronic apex locator WL confirmed.',
        next_sitting_date: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0],
        performed_by_doctor_name: 'Dr. Salman Al-Khalifa',
        planned_installment: 60.000,
        updated_at: new Date().toISOString()
      },
      {
        id: 'sit-rct-2',
        treatment_plan_id: 'tp-mnm-1',
        case_file_id: 'cf-mnm-1',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        sitting_number: 2,
        total_sittings: 4,
        tooth_numbers: '46',
        stage_title: 'Sitting 2: Rotary Biomechanical Preparation (BMP) & Intracanal Medicament',
        status: 'COMPLETED',
        scheduled_date: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0],
        completed_date: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0],
        doctor_clinical_notes: 'ProTaper Gold rotary shaping up to F2/F3. Copious NaOCl + EDTA irrigation. Non-setting Ca(OH)2 placed; Cavit temporary seal. Patient asymptomatic.',
        next_sitting_date: today,
        performed_by_doctor_name: 'Dr. Salman Al-Khalifa',
        planned_installment: 50.000,
        updated_at: new Date().toISOString()
      },
      {
        id: 'sit-rct-3',
        treatment_plan_id: 'tp-mnm-1',
        case_file_id: 'cf-mnm-1',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        sitting_number: 3,
        total_sittings: 4,
        tooth_numbers: '46',
        stage_title: 'Sitting 3: Master Cone Radiograph & Bioceramic Obturation',
        status: 'IN_PROGRESS',
        scheduled_date: today,
        completed_date: null,
        doctor_clinical_notes: 'Master gutta-percha cone fit verification X-ray in progress.',
        next_sitting_date: nextWeek,
        performed_by_doctor_name: 'Dr. Salman Al-Khalifa',
        planned_installment: 55.000,
        updated_at: new Date().toISOString()
      },
      {
        id: 'sit-rct-4',
        treatment_plan_id: 'tp-mnm-1',
        case_file_id: 'cf-mnm-1',
        patient_id: 'pat-mnm-1',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        sitting_number: 4,
        total_sittings: 4,
        tooth_numbers: '46',
        stage_title: 'Sitting 4: Fiber Post / Composite Core Build-Up & Zirconia Crown Prep',
        status: 'PENDING',
        scheduled_date: nextWeek,
        completed_date: null,
        doctor_clinical_notes: '',
        next_sitting_date: null,
        performed_by_doctor_name: 'Dr. Salman Al-Khalifa',
        planned_installment: 55.000,
        updated_at: new Date().toISOString()
      }
    ];

    const orthoStages = [
      'Bonding Upper & Lower Brackets + 0.012 NiTi Initial Archwire',
      'Leveling & Alignment — 0.014 CuNiTi Wire Progression',
      'Alignment Review — 0.016 x 0.022 NiTi Rectangular Wire',
      'Working Archwire — 0.017 x 0.025 SS & Canine Lacebacks',
      'Anterior En-Masse Space Closure & Power Chain',
      'Class II Intermaxillary Elastics & Overjet Correction',
      'Midline & Occlusal Plane Detailing Check',
      'Panoramic Root Parallelism Verification & Bracket Reposition',
      'Finishing & Torque Expression Sitting',
      'Settling Elastics & Intercuspation Sitting',
      'Debonding, Enamel Polishing & Essix / Fixed Lingual Retainer Scan',
      'Final Retainer Delivery & 6-Month Stability Recall Setup'
    ];

    const orthoSittings = orthoStages.map((title, idx) => {
      const num = idx + 1;
      const isDone = num <= 2;
      const isToday = num === 3;
      return {
        id: `sit-ortho-${num}`,
        treatment_plan_id: 'tp-mnm-2',
        case_file_id: 'cf-mnm-2',
        patient_id: 'pat-mnm-2',
        doctor_id: 'doc-mnm-2',
        branch_id: 'branch-mnm',
        specialty: 'ORTHO',
        sitting_number: num,
        total_sittings: 12,
        tooth_numbers: 'UPPER_LOWER_ARCH',
        stage_title: `Sitting ${num}: ${title}`,
        status: isDone ? 'COMPLETED' : isToday ? 'SCHEDULED' : 'PENDING',
        scheduled_date: isDone
          ? new Date(Date.now() - 86400000 * (30 * (3 - num))).toISOString().split('T')[0]
          : isToday
            ? today
            : null,
        completed_date: isDone
          ? new Date(Date.now() - 86400000 * (30 * (3 - num))).toISOString().split('T')[0]
          : null,
        doctor_clinical_notes: num === 1
          ? 'MBT 0.022 slot metal brackets bonded U/L 5-5. Oral hygiene kit & orthodontic wax provided.'
          : num === 2
            ? 'Good bracket retention. Upgraded to 0.014 NiTi. Upper crowding beginning to unravel.'
            : '',
        next_sitting_date: isToday ? new Date(Date.now() + 86400000 * 28).toISOString().split('T')[0] : null,
        performed_by_doctor_name: 'Dr. Sarah Al-Mahmood',
        planned_installment: num === 1 ? 200.000 : 40.000,
        updated_at: new Date().toISOString()
      };
    });

    await db.treatment_sittings.bulkPut([...rctSittings, ...orthoSittings]);

    // 9. Seed Follow-ups Linked to Approved Treatment Plans & Sittings
    await db.follow_ups.bulkPut([
      {
        id: 'fup-1',
        patient_id: 'pat-mnm-1',
        case_file_id: 'cf-mnm-1',
        treatment_plan_id: 'tp-mnm-1',
        sitting_id: 'sit-rct-4',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        due_date: nextWeek,
        reason: 'RCT Sitting 4 of 4 (Core Build-Up & Zirconia Crown Prep — Tooth #46) + Balance BD 55.000',
        status: 'PENDING',
        call_outcome: 'NOT_CALLED',
        doctor_notes: 'Ensure obturation is symptom-free for 5 days before crown prep.',
        reception_notes: '',
        updated_at: new Date().toISOString()
      },
      {
        id: 'fup-2',
        patient_id: 'pat-mnm-2',
        case_file_id: 'cf-mnm-2',
        treatment_plan_id: 'tp-mnm-2',
        sitting_id: 'sit-ortho-3',
        doctor_id: 'doc-mnm-2',
        branch_id: 'branch-mnm',
        specialty: 'ORTHO',
        due_date: today,
        reason: 'Ortho Sitting 3 of 12 (0.016x0.022 NiTi Wire Review) + Monthly Installment BD 50.000',
        status: 'BOOKED',
        call_outcome: 'CONFIRMED_COMING',
        doctor_notes: 'Check upper lateral incisor bracket torque.',
        reception_notes: 'Confirmed via WhatsApp — patient arrived at clinic.',
        updated_at: new Date().toISOString()
      },
      {
        id: 'fup-3',
        patient_id: 'pat-rfa-1',
        case_file_id: null,
        treatment_plan_id: null,
        sitting_id: null,
        doctor_id: 'doc-rfa-1',
        branch_id: 'branch-rfa',
        specialty: 'DENTAL',
        due_date: overdueDate,
        reason: 'Overdue RCT Sitting 2 Continuation — Tooth #24 (Unbooked Patient Leakage)',
        status: 'OVERDUE',
        call_outcome: 'NO_ANSWER_1',
        doctor_notes: 'Temporary dressing in #24; needs urgent canal obturation to prevent coronal leakage.',
        reception_notes: 'Called once at 11:15 AM, no answer. Follow up again today.',
        updated_at: new Date().toISOString()
      }
    ]);

    // 10. Seed Collections Linked to Approved Treatment Plans
    await db.collections.bulkPut([
      {
        id: 'col-1',
        receipt_number: 'RCP-MNM-26-0001',
        patient_id: 'pat-mnm-1',
        case_file_id: 'cf-mnm-1',
        treatment_plan_id: 'tp-mnm-1',
        sitting_id: 'sit-rct-1',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        payment_date: new Date(Date.now() - 86400000 * 10).toISOString().split('T')[0],
        payment_method: 'BENEFIT_PAY',
        amount: 60.000,
        reference_no: 'BP-9928471',
        collected_by_id: 'usr-rec-mnm',
        collected_by_name: 'Ali Al-Balooshi (Front Desk Reception)',
        admin_approval: 'APPROVED',
        notes: 'RCT Sitting 1 advance payment against Approved Plan TP-MNM-26-0001.',
        created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'col-2',
        receipt_number: 'RCP-MNM-26-0002',
        patient_id: 'pat-mnm-1',
        case_file_id: 'cf-mnm-1',
        treatment_plan_id: 'tp-mnm-1',
        sitting_id: 'sit-rct-2',
        doctor_id: 'doc-mnm-1',
        branch_id: 'branch-mnm',
        specialty: 'DENTAL',
        payment_date: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0],
        payment_method: 'CREDIMAX',
        amount: 50.000,
        reference_no: 'CMX-448120',
        collected_by_id: 'usr-rec-mnm',
        collected_by_name: 'Ali Al-Balooshi (Front Desk Reception)',
        admin_approval: 'APPROVED',
        notes: 'RCT Sitting 2 installment collected.',
        created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'col-3',
        receipt_number: 'RCP-MNM-26-0003',
        patient_id: 'pat-mnm-2',
        case_file_id: 'cf-mnm-2',
        treatment_plan_id: 'tp-mnm-2',
        sitting_id: 'sit-ortho-1',
        doctor_id: 'doc-mnm-2',
        branch_id: 'branch-mnm',
        specialty: 'ORTHO',
        payment_date: new Date(Date.now() - 86400000 * 24).toISOString().split('T')[0],
        payment_method: 'CASH',
        amount: 200.000,
        reference_no: 'CASH-MNM-01',
        collected_by_id: 'usr-rec-mnm',
        collected_by_name: 'Ali Al-Balooshi (Front Desk Reception)',
        admin_approval: 'APPROVED',
        notes: 'Ortho Bonding Down Payment (Sitting 1 of 12).',
        created_at: new Date(Date.now() - 86400000 * 24).toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'col-4',
        receipt_number: 'RCP-MNM-26-0004',
        patient_id: 'pat-mnm-2',
        case_file_id: 'cf-mnm-2',
        treatment_plan_id: 'tp-mnm-2',
        sitting_id: 'sit-ortho-2',
        doctor_id: 'doc-mnm-2',
        branch_id: 'branch-mnm',
        specialty: 'ORTHO',
        payment_date: new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0],
        payment_method: 'BENEFIT_PAY',
        amount: 50.000,
        reference_no: 'BP-8837120',
        collected_by_id: 'usr-rec-mnm',
        collected_by_name: 'Ali Al-Balooshi (Front Desk Reception)',
        admin_approval: 'APPROVED',
        notes: 'Ortho Monthly Wire Tightening Installment (Sitting 2 of 12).',
        created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
        updated_at: new Date().toISOString()
      }
    ]);

    // 11. Seed Initial Version Release v1.0.0
    await db.version_releases.bulkPut(INITIAL_VERSION_RELEASES);

    // 12. Seed Clinic Settings
    await db.settings.put({
      id: 'clinic_settings',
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
      menu_bg_mode: 'solid',
      menu_bg_color: '#1C8DCD',
      menu_bg_color_end: '#0A2540',
      menu_gradient_dir: '135deg',
      menu_text_color: '#FFFFFF',
      header_bg_mode: 'solid',
      header_bg_color: '#FFFFFF',
      header_bg_color_end: '#F0F9FF',
      header_gradient_dir: '90deg',
      header_text_color: '#0F172A',
      footer_bg_mode: 'solid',
      footer_bg_color: '#FFFFFF',
      footer_bg_color_end: '#F8FAFC',
      footer_gradient_dir: '90deg',
      footer_text_color: '#475569',
      updated_at: new Date().toISOString()
    });
  } finally {
    setAuditHooksSuppressed(false);
  }

  // Log initial baseline system event
  await recordSystemAuditLog({
    action: 'CREATE',
    entity_type: 'version_releases',
    entity_id: 'rel-1.0.0',
    summary: 'Initialized Al Rabeeh Dental & Orthodontic EMRS Baseline v1.0.0 with Dental/Ortho Multi-Sitting & Audit Engine'
  });
}

// Graceful initialization & upgrade for existing browser databases
export async function initializeDatabase() {
  const branchCount = await db.branches.count();
  if (branchCount === 0) {
    await seedFreshMultiBranchData();
    return;
  }

  setAuditHooksSuppressed(true);
  try {
    // 1. Ensure all existing users have valid login passwords AND ensure all Doctor & Receptionist login accounts exist
    const existingUsers = await db.users.toArray();
    for (const u of existingUsers) {
      if (!u.password_hash || !String(u.password_hash).trim()) {
        const defaultPass = u.role === 'DOCTOR' ? 'doc123' : u.role === 'RECEPTIONIST' ? 'rec123' : 'admin123';
        await db.users.update(u.id, { password_hash: defaultPass });
      }
    }

    const coreStaffSeeds = [
      { id: 'usr-superadmin', username: 'superadmin', password_hash: 'admin123', full_name: 'Dr. Tariq Al Rabeeh (Executive Super Admin)', role: 'SUPER_ADMIN', branch_id: null, email: 'director@alrabeeh.bh', phone: '+973 3900 0001', is_active: true },
      { id: 'usr-admin-mnm', username: 'admin_manama', password_hash: 'admin123', full_name: 'Fatima Al-Sayed (Branch Admin)', role: 'BRANCH_ADMIN', branch_id: 'branch-mnm', email: 'manama.admin@alrabeeh.bh', phone: '+973 3911 1111', is_active: true },
      { id: 'usr-rec-mnm', username: 'reception_manama', password_hash: 'rec123', full_name: 'Ali Al-Balooshi (Front Desk Reception)', role: 'RECEPTIONIST', branch_id: 'branch-mnm', email: 'manama.reception@alrabeeh.bh', phone: '+973 1722 3344', is_active: true },
      { id: 'usr-doc-salman', username: 'dr_salman', password_hash: 'doc123', full_name: 'Dr. Salman Al-Khalifa', specialty: 'Endodontics, RCT & Implantology', role: 'DOCTOR', branch_id: 'branch-mnm', email: 'dr.salman@alrabeeh.bh', phone: '+973 3922 1100', is_active: true },
      { id: 'usr-doc-sarah', username: 'dr_sarah', password_hash: 'doc123', full_name: 'Dr. Sarah Al-Mahmood', specialty: 'Orthodontics & Invisible Aligners', role: 'DOCTOR', branch_id: 'branch-mnm', email: 'dr.sarah@alrabeeh.bh', phone: '+973 3933 2211', is_active: true }
    ];

    const latestUsers = await db.users.toArray();
    for (const seedUsr of coreStaffSeeds) {
      const alreadyExists = latestUsers.some(
        (u) => u.id === seedUsr.id || u.username?.toLowerCase() === seedUsr.username.toLowerCase()
      );
      if (!alreadyExists) {
        await db.users.put(seedUsr);
        latestUsers.push(seedUsr);
      }
    }

    // Ensure every Doctor in db.doctors has a working DOCTOR login account in db.users
    const existingDocsList = await db.doctors.toArray();
    for (const doc of existingDocsList) {
      const matchedDocUser = latestUsers.find(
        (u) =>
          u.id === doc.id ||
          u.id === doc.id.replace('doc-', 'usr-') ||
          (doc.email && u.email?.toLowerCase() === doc.email.toLowerCase()) ||
          u.full_name?.toLowerCase().trim() === doc.name?.toLowerCase().trim()
      );
      if (!matchedDocUser) {
        let baseUsername = deriveDoctorUsername(doc.name);
        if (latestUsers.some((u) => u.username?.toLowerCase() === baseUsername)) {
          baseUsername = `${baseUsername}_${doc.id.slice(-3).replace(/[^a-z0-9]/gi, '') || '1'}`.toLowerCase();
        }
        const autoDocUser = {
          id: doc.id.startsWith('doc-') ? doc.id.replace('doc-', 'usr-') : `usr-${doc.id}`,
          username: baseUsername,
          password_hash: 'doc123',
          full_name: doc.name,
          specialty: doc.specialty || 'Dental Surgeon',
          role: 'DOCTOR',
          branch_id: doc.primary_branch_id || 'branch-mnm',
          email: doc.email || '',
          phone: doc.phone || '',
          is_active: doc.is_active !== false
        };
        await db.users.put(autoDocUser);
        latestUsers.push(autoDocUser);
      }
    }

    // 2. Ensure all built-in Version Release Timeline entries (v1.0.0, v1.1.0, v1.2.0, v1.3.0, etc.) exist
    for (const rel of INITIAL_VERSION_RELEASES) {
      const existingRel = await db.version_releases.get(rel.id);
      if (!existingRel) {
        await db.version_releases.put(rel);
      }
    }

    // 2b. Ensure Shift Templates, Doctor Schedules & Staff Schedules exist on existing databases (v1.3.0 Upgrade)
    const curSettings = await db.settings.get('clinic_settings');
    if (curSettings) {
      const patchSettings = {};
      let needsPatch = false;

      if (!Array.isArray(curSettings.shift_templates) || curSettings.shift_templates.length === 0) {
        patchSettings.shift_templates = DEFAULT_SHIFT_TEMPLATES;
        needsPatch = true;
      }
      if (!curSettings.doctor_schedules || Object.keys(curSettings.doctor_schedules).length === 0) {
        patchSettings.doctor_schedules = DEFAULT_DOCTOR_SCHEDULES;
        needsPatch = true;
      }
      if (!curSettings.staff_schedules || Object.keys(curSettings.staff_schedules).length === 0) {
        patchSettings.staff_schedules = DEFAULT_STAFF_SCHEDULES;
        needsPatch = true;
      }
      if (curSettings.clinic_open_time === '09:00' && curSettings.clinic_close_time === '17:30') {
        patchSettings.clinic_open_time = '07:00';
        patchSettings.clinic_close_time = '20:00';
        needsPatch = true;
      }

      if (needsPatch) {
        await db.settings.update('clinic_settings', {
          ...patchSettings,
          app_version: CURRENT_APP_VERSION
        });

        // Also sync seeded default shifts onto existing doctor rows if they still have legacy 09:00–17:30 defaults
        const activeSchedules = patchSettings.doctor_schedules || curSettings.doctor_schedules || {};
        const existingDocs = await db.doctors.toArray();
        for (const doc of existingDocs) {
          const sched = activeSchedules[doc.id];
          if (sched && (!doc.shift_id && doc.start_time === '09:00' && doc.end_time === '17:30')) {
            await db.doctors.update(doc.id, {
              start_time: sched.start_time,
              end_time: sched.end_time,
              shift_id: sched.shift_id
            });
          }
        }
      }
    }

    // 3. Seed sample Dental RCT & Ortho Multi-Sitting Case Files if none exist yet
    const caseCount = await db.case_files.count();
    if (caseCount === 0) {
      const pts = await db.patients.toArray();
      const docs = await db.doctors.toArray();
      const pat1 = pts[0];
      const pat2 = pts[1] || pts[0];
      const docDental = docs.find((d) => !d.specialty?.toLowerCase().includes('ortho')) || docs[0];
      const docOrtho = docs.find((d) => d.specialty?.toLowerCase().includes('ortho')) || docs[1] || docs[0];
      const today = new Date().toISOString().split('T')[0];
      const nextWeek = new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0];

      if (pat1 && docDental) {
        await db.case_files.put({
          id: 'cf-seed-1',
          case_number: 'CF-ARB-26-0001',
          patient_id: pat1.id,
          doctor_id: docDental.id,
          doctor_name: docDental.name,
          branch_id: pat1.home_branch_id || 'branch-mnm',
          specialty: 'DENTAL',
          chief_complaint: 'Severe throbbing pain in lower molar (#46) — requires multi-sitting Root Canal.',
          clinical_diagnosis: 'Acute Irreversible Pulpitis — Tooth #46',
          selected_teeth: ['46'],
          tooth_conditions: { '46': '4-Sitting Rotary RCT + Zirconia Crown' },
          status: 'IN_TREATMENT',
          created_by: docDental.name,
          created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
          updated_at: new Date().toISOString()
        });

        await db.treatment_plans.put({
          id: 'tp-seed-1',
          plan_number: 'TP-ARB-26-0001',
          case_file_id: 'cf-seed-1',
          patient_id: pat1.id,
          doctor_id: docDental.id,
          doctor_name: docDental.name,
          branch_id: pat1.home_branch_id || 'branch-mnm',
          specialty: 'DENTAL',
          title: '4-Sitting Molar Root Canal Treatment + Zirconia Crown (#46)',
          procedures: [
            { id: 'p1', name: 'Root Canal Treatment (4 Sittings)', tooth_numbers: ['46'], sittings_count: 4, gross_fee: 120, discount: 10, net_fee: 110 },
            { id: 'p2', name: 'Zirconia CAD/CAM Crown', tooth_numbers: ['46'], sittings_count: 1, gross_fee: 110, discount: 0, net_fee: 110 }
          ],
          total_sittings: 4,
          completed_sittings: 2,
          gross_amount: 230.000,
          discount_amount: 10.000,
          approved_amount: 220.000,
          paid_amount: 110.000,
          balance_amount: 110.000,
          approval_status: 'APPROVED',
          approved_at: new Date(Date.now() - 86400000 * 7).toISOString(),
          approved_by_name: docDental.name,
          patient_consent_signed: true,
          clinical_status: 'IN_PROGRESS',
          created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
          updated_at: new Date().toISOString()
        });

        await db.treatment_sittings.bulkPut([
          {
            id: 'sit-seed-1',
            treatment_plan_id: 'tp-seed-1',
            case_file_id: 'cf-seed-1',
            patient_id: pat1.id,
            doctor_id: docDental.id,
            branch_id: pat1.home_branch_id || 'branch-mnm',
            specialty: 'DENTAL',
            sitting_number: 1,
            total_sittings: 4,
            tooth_numbers: '46',
            stage_title: 'Sitting 1: Access Opening, Pulp Extirpation & WL',
            status: 'COMPLETED',
            scheduled_date: new Date(Date.now() - 86400000 * 7).toISOString().split('T')[0],
            completed_date: new Date(Date.now() - 86400000 * 7).toISOString().split('T')[0],
            doctor_clinical_notes: '4 canals located under rubber dam. WL established.',
            performed_by_doctor_name: docDental.name,
            planned_installment: 60.000,
            updated_at: new Date().toISOString()
          },
          {
            id: 'sit-seed-2',
            treatment_plan_id: 'tp-seed-1',
            case_file_id: 'cf-seed-1',
            patient_id: pat1.id,
            doctor_id: docDental.id,
            branch_id: pat1.home_branch_id || 'branch-mnm',
            specialty: 'DENTAL',
            sitting_number: 2,
            total_sittings: 4,
            tooth_numbers: '46',
            stage_title: 'Sitting 2: Rotary Biomechanical Prep (BMP) & Ca(OH)2 Dressing',
            status: 'COMPLETED',
            scheduled_date: new Date(Date.now() - 86400000 * 3).toISOString().split('T')[0],
            completed_date: new Date(Date.now() - 86400000 * 3).toISOString().split('T')[0],
            doctor_clinical_notes: 'Shaped to F2/F3, irrigated with NaOCl, intracanal medicament placed.',
            performed_by_doctor_name: docDental.name,
            planned_installment: 50.000,
            updated_at: new Date().toISOString()
          },
          {
            id: 'sit-seed-3',
            treatment_plan_id: 'tp-seed-1',
            case_file_id: 'cf-seed-1',
            patient_id: pat1.id,
            doctor_id: docDental.id,
            branch_id: pat1.home_branch_id || 'branch-mnm',
            specialty: 'DENTAL',
            sitting_number: 3,
            total_sittings: 4,
            tooth_numbers: '46',
            stage_title: 'Sitting 3: Master Cone Trial & Bioceramic Obturation',
            status: 'IN_PROGRESS',
            scheduled_date: today,
            completed_date: null,
            doctor_clinical_notes: 'Scheduled for obturation today.',
            performed_by_doctor_name: docDental.name,
            planned_installment: 55.000,
            updated_at: new Date().toISOString()
          },
          {
            id: 'sit-seed-4',
            treatment_plan_id: 'tp-seed-1',
            case_file_id: 'cf-seed-1',
            patient_id: pat1.id,
            doctor_id: docDental.id,
            branch_id: pat1.home_branch_id || 'branch-mnm',
            specialty: 'DENTAL',
            sitting_number: 4,
            total_sittings: 4,
            tooth_numbers: '46',
            stage_title: 'Sitting 4: Core Build-Up & Zirconia Crown Preparation',
            status: 'PENDING',
            scheduled_date: nextWeek,
            completed_date: null,
            doctor_clinical_notes: '',
            performed_by_doctor_name: docDental.name,
            planned_installment: 55.000,
            updated_at: new Date().toISOString()
          }
        ]);

        await db.follow_ups.put({
          id: 'fup-seed-1',
          patient_id: pat1.id,
          case_file_id: 'cf-seed-1',
          treatment_plan_id: 'tp-seed-1',
          sitting_id: 'sit-seed-4',
          doctor_id: docDental.id,
          branch_id: pat1.home_branch_id || 'branch-mnm',
          specialty: 'DENTAL',
          due_date: nextWeek,
          reason: 'RCT Sitting 4 of 4 (Core Build-Up & Crown Prep #46) + Balance Collection',
          status: 'PENDING',
          call_outcome: 'NOT_CALLED',
          doctor_notes: 'Confirm patient asymptomatic post-obturation.',
          reception_notes: '',
          updated_at: new Date().toISOString()
        });

        await db.collections.put({
          id: 'col-seed-1',
          receipt_number: 'RCP-ARB-26-0001',
          patient_id: pat1.id,
          case_file_id: 'cf-seed-1',
          treatment_plan_id: 'tp-seed-1',
          sitting_id: 'sit-seed-1',
          doctor_id: docDental.id,
          branch_id: pat1.home_branch_id || 'branch-mnm',
          specialty: 'DENTAL',
          payment_date: today,
          payment_method: 'BENEFIT_PAY',
          amount: 110.000,
          reference_no: 'BP-100291',
          collected_by_name: 'Front Desk Reception',
          admin_approval: 'APPROVED',
          notes: 'Initial 50% collection for Approved RCT & Crown Plan.',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
      }

      if (pat2 && docOrtho) {
        await db.case_files.put({
          id: 'cf-seed-2',
          case_number: 'CF-ARB-26-0002',
          patient_id: pat2.id,
          doctor_id: docOrtho.id,
          doctor_name: docOrtho.name,
          branch_id: pat2.home_branch_id || 'branch-mnm',
          specialty: 'ORTHO',
          chief_complaint: 'Upper & lower crowding — Fixed Orthodontic Braces (12 Sittings).',
          clinical_diagnosis: 'Class II Malocclusion with Anterior Crowding',
          selected_teeth: ['13', '12', '11', '21', '22', '23'],
          ortho_appliance_type: 'METAL_BRACES',
          status: 'IN_TREATMENT',
          created_by: docOrtho.name,
          created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
          updated_at: new Date().toISOString()
        });

        await db.treatment_plans.put({
          id: 'tp-seed-2',
          plan_number: 'TP-ARB-26-0002',
          case_file_id: 'cf-seed-2',
          patient_id: pat2.id,
          doctor_id: docOrtho.id,
          doctor_name: docOrtho.name,
          branch_id: pat2.home_branch_id || 'branch-mnm',
          specialty: 'ORTHO',
          title: 'Comprehensive Fixed Metal Braces (12-Sitting Protocol)',
          procedures: [
            { id: 'po1', name: 'Fixed Metal Braces (Upper & Lower Arch)', tooth_numbers: ['FULL_ARCH'], sittings_count: 12, gross_fee: 650, discount: 50, net_fee: 600 }
          ],
          total_sittings: 12,
          completed_sittings: 2,
          gross_amount: 650.000,
          discount_amount: 50.000,
          approved_amount: 600.000,
          paid_amount: 250.000,
          balance_amount: 350.000,
          approval_status: 'APPROVED',
          approved_at: new Date(Date.now() - 86400000 * 20).toISOString(),
          approved_by_name: docOrtho.name,
          patient_consent_signed: true,
          clinical_status: 'IN_PROGRESS',
          created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
          updated_at: new Date().toISOString()
        });
      }
    }
  } finally {
    setAuditHooksSuppressed(false);
  }
}
