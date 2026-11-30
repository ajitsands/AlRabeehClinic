import React from 'react';

// Crisp Medical Molar Tooth SVG Icon (Dental)
export function ToothIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7.5 3C5 3 3.5 5.2 3.5 8c0 2.4 1.1 4.2 1.8 6.3.6 1.9.9 5.7 2.6 5.7 1.4 0 1.8-3.2 2.7-4.5.4-.6.9-.9 1.4-.9s1 .3 1.4.9c.9 1.3 1.3 4.5 2.7 4.5 1.7 0 2-3.8 2.6-5.7.7-2.1 1.8-3.9 1.8-6.3 0-2.8-1.5-5-4-5-1.6 0-2.8.8-4.5.8S9.1 3 7.5 3z" />
    </svg>
  );
}

// Crisp Orthodontic Brackets & Archwire SVG Icon (Ortho)
export function OrthoBracesIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2 12h20" />
      <rect x="4.5" y="8.5" width="4" height="7" rx="1" />
      <rect x="10" y="8.5" width="4" height="7" rx="1" />
      <rect x="15.5" y="8.5" width="4" height="7" rx="1" />
    </svg>
  );
}

// Crisp Male Mars Symbol SVG Icon
export function MaleIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="10" cy="14" r="5.5" />
      <path d="M14 10l6-6" />
      <path d="M15 4h5v5" />
    </svg>
  );
}

// Crisp Female Venus Symbol SVG Icon
export function FemaleIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="9" r="5.5" />
      <path d="M12 14.5v6.5" />
      <path d="M9 18h6" />
    </svg>
  );
}

const KNOWN_FEMALE_FIRST_NAMES = new Set([
  'sarah', 'sara', 'noor', 'nour', 'reem', 'layla', 'laila', 'fatima', 'fatema',
  'mariam', 'maryam', 'zainab', 'zaynab', 'huda', 'dana', 'aisha', 'ayesha',
  'amna', 'amina', 'zahra', 'salma', 'mona', 'maha', 'noura', 'latifa', 'shaikha', 'yasmin'
]);

// Resolve Doctor's Department: 'DENTAL' | 'ORTHO' | 'BOTH'
export function resolveDoctorDepartment(doctor) {
  if (!doctor) return 'DENTAL';
  const explicit = String(doctor.department || '').toUpperCase().trim();
  if (explicit === 'BOTH' || explicit === 'DENTAL_ORTHO') return 'BOTH';

  const spec = String(doctor.specialty || '').toLowerCase();
  const hasOrtho = spec.includes('ortho') || spec.includes('aligner') || spec.includes('braces');
  const hasDental =
    spec.includes('dental') ||
    spec.includes('endodon') ||
    spec.includes('rct') ||
    spec.includes('implant') ||
    spec.includes('restorative') ||
    spec.includes('cosmetic') ||
    spec.includes('prosthodon') ||
    spec.includes('pediatric') ||
    spec.includes('oral surgery') ||
    spec.includes('general');

  if (explicit === 'ORTHO' && hasDental) return 'BOTH';
  if (explicit === 'ORTHO') return 'ORTHO';
  if (explicit === 'DENTAL' && hasOrtho) return 'BOTH';
  if (hasOrtho && hasDental) return 'BOTH';
  if (hasOrtho) return 'ORTHO';
  return 'DENTAL';
}

// Resolve Doctor or Patient Gender: 'MALE' | 'FEMALE'
export function resolvePersonGender(person) {
  if (!person) return 'MALE';
  const g = String(person.gender || '').toUpperCase().trim();
  if (g === 'FEMALE' || g === 'F') return 'FEMALE';
  if (g === 'MALE' || g === 'M') return 'MALE';

  // Fallback from name (strip "Dr." prefix) for legacy doctor rows without explicit gender
  const rawName = String(person.name || person.full_name_en || person.full_name || '')
    .replace(/^dr\.?\s+/i, '')
    .trim();
  const firstToken = rawName.split(/\s+/)[0]?.toLowerCase() || '';
  if (KNOWN_FEMALE_FIRST_NAMES.has(firstToken)) {
    return 'FEMALE';
  }
  return 'MALE';
}

// Resolve Service Department: 'DENTAL' | 'ORTHO'
export function resolveServiceDepartment(service) {
  if (!service) return null;
  const dept = String(service.department || '').toUpperCase().trim();
  if (dept === 'ORTHO') return 'ORTHO';
  if (dept === 'DENTAL') return 'DENTAL';
  const text = `${service.category || ''} ${service.name || ''}`.toLowerCase();
  if (text.includes('ortho') || text.includes('braces') || text.includes('aligner') || text.includes('archwire')) {
    return 'ORTHO';
  }
  return 'DENTAL';
}

// Resolve a single Appointment's Department ('DENTAL' | 'ORTHO' | 'BOTH')
export function resolveAppointmentDepartment(appointment, servicesMap = {}, doctorsMap = {}) {
  if (!appointment) return 'DENTAL';
  if (appointment.service_id && servicesMap[appointment.service_id]) {
    const srvDept = resolveServiceDepartment(servicesMap[appointment.service_id]);
    if (srvDept) return srvDept;
  }
  const explicitSpec = String(appointment.specialty || '').toUpperCase().trim();
  if (explicitSpec === 'ORTHO' || explicitSpec === 'DENTAL' || explicitSpec === 'BOTH') {
    return explicitSpec;
  }
  const complaint = `${appointment.chief_complaint || ''} ${appointment.notes || ''}`.toLowerCase();
  if (complaint.includes('ortho') || complaint.includes('braces') || complaint.includes('aligner') || complaint.includes('archwire')) {
    return 'ORTHO';
  }
  if (appointment.doctor_id && doctorsMap[appointment.doctor_id]) {
    return resolveDoctorDepartment(doctorsMap[appointment.doctor_id]);
  }
  return 'DENTAL';
}

// Compute live Patient -> Department ('DENTAL' | 'ORTHO' | 'BOTH' | 'NONE') map across all bookings & cases
export function buildPatientDepartmentMap({
  patients = [],
  appointments = [],
  services = [],
  doctors = [],
  caseFiles = [],
  treatmentPlans = []
}) {
  const servicesMap = {};
  services.forEach((s) => { if (s?.id) servicesMap[s.id] = s; });

  const doctorsMap = {};
  doctors.forEach((d) => { if (d?.id) doctorsMap[d.id] = d; });

  const flagsByPatient = {};
  const ensure = (pid) => {
    if (!flagsByPatient[pid]) {
      flagsByPatient[pid] = { dental: false, ortho: false };
    }
    return flagsByPatient[pid];
  };

  const applyDept = (pid, dept) => {
    if (!pid || !dept) return;
    const f = ensure(pid);
    if (dept === 'BOTH') {
      f.dental = true;
      f.ortho = true;
    } else if (dept === 'ORTHO') {
      f.ortho = true;
    } else if (dept === 'DENTAL') {
      f.dental = true;
    }
  };

  // 1. Active (non-cancelled) appointments first
  const activeApps = appointments.filter((a) => a && a.status !== 'CANCELLED');
  activeApps.forEach((app) => {
    const dept = resolveAppointmentDepartment(app, servicesMap, doctorsMap);
    applyDept(app.patient_id, dept);
  });

  // 2. Clinical Case Files & Treatment Plans
  caseFiles.forEach((cf) => {
    if (!cf?.patient_id) return;
    applyDept(cf.patient_id, String(cf.specialty || 'DENTAL').toUpperCase());
  });

  treatmentPlans.forEach((tp) => {
    if (!tp?.patient_id) return;
    applyDept(tp.patient_id, String(tp.specialty || 'DENTAL').toUpperCase());
  });

  // 3. Fallback: if a patient ONLY had cancelled appointments and no active ones, still reflect their booking type
  appointments.forEach((app) => {
    if (!app?.patient_id) return;
    const existing = flagsByPatient[app.patient_id];
    if (!existing || (!existing.dental && !existing.ortho)) {
      const dept = resolveAppointmentDepartment(app, servicesMap, doctorsMap);
      applyDept(app.patient_id, dept);
    }
  });

  // 4. Optional explicit patient.primary_department fallback
  const result = {};
  patients.forEach((p) => {
    if (!p?.id) return;
    const f = flagsByPatient[p.id];
    if (f && f.dental && f.ortho) {
      result[p.id] = 'BOTH';
    } else if (f && f.ortho) {
      result[p.id] = 'ORTHO';
    } else if (f && f.dental) {
      result[p.id] = 'DENTAL';
    } else if (p.primary_department) {
      result[p.id] = String(p.primary_department).toUpperCase();
    } else {
      result[p.id] = 'NONE';
    }
  });

  return result;
}

// Visual Badge for Dental / Ortho / Both
export function DepartmentBadge({ department = 'DENTAL', size = 'sm', showNone = false, compact = false }) {
  const dept = String(department || 'NONE').toUpperCase();
  const isXs = size === 'xs';
  const padCls = isXs ? 'px-1.5 py-0.5 text-[9px] gap-1' : 'px-2 py-0.5 text-[10px] gap-1';
  const iconCls = isXs ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0';

  if (dept === 'BOTH') {
    return (
      <span
        className={`inline-flex items-center font-extrabold rounded-lg bg-gradient-to-r from-sky-600 to-orange-500 text-white shadow-2xs border border-white/20 whitespace-nowrap ${padCls}`}
        title="Belongs to Both Dental & Orthodontics"
      >
        <ToothIcon className={iconCls} />
        <span>+</span>
        <OrthoBracesIcon className={iconCls} />
        <span>{compact ? 'Both' : 'Dental & Ortho'}</span>
      </span>
    );
  }

  if (dept === 'ORTHO') {
    return (
      <span
        className={`inline-flex items-center font-extrabold rounded-lg bg-orange-100 dark:bg-orange-950/80 text-orange-800 dark:text-orange-200 border border-orange-300 dark:border-orange-800 whitespace-nowrap ${padCls}`}
        title="Orthodontics (Ortho)"
      >
        <OrthoBracesIcon className={`${iconCls} text-orange-600 dark:text-orange-400`} />
        <span>Ortho</span>
      </span>
    );
  }

  if (dept === 'DENTAL') {
    return (
      <span
        className={`inline-flex items-center font-extrabold rounded-lg bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-200 border border-sky-300 dark:border-sky-800 whitespace-nowrap ${padCls}`}
        title="General & Specialty Dental"
      >
        <ToothIcon className={`${iconCls} text-sky-600 dark:text-sky-400`} />
        <span>Dental</span>
      </span>
    );
  }

  if (!showNone) return null;

  return (
    <span
      className={`inline-flex items-center font-bold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 whitespace-nowrap ${padCls}`}
      title="Registered patient — no Dental or Ortho booking yet"
    >
      <span>No Booking Yet</span>
    </span>
  );
}

// Visual Badge for Male / Female
export function GenderBadge({ gender = 'MALE', size = 'sm', compact = false }) {
  const isFemale = String(gender || '').toUpperCase().startsWith('F');
  const isXs = size === 'xs';
  const padCls = isXs ? 'px-1.5 py-0.5 text-[9px] gap-0.5' : 'px-2 py-0.5 text-[10px] gap-1';
  const iconCls = isXs ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0';

  if (isFemale) {
    return (
      <span
        className={`inline-flex items-center font-extrabold rounded-lg bg-pink-100 dark:bg-pink-950/75 text-pink-800 dark:text-pink-200 border border-pink-300 dark:border-pink-800 whitespace-nowrap ${padCls}`}
        title="Female"
      >
        <FemaleIcon className={`${iconCls} text-pink-600 dark:text-pink-400`} />
        <span>{compact ? 'F' : 'Female'}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center font-extrabold rounded-lg bg-indigo-100 dark:bg-indigo-950/75 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-800 whitespace-nowrap ${padCls}`}
      title="Male"
    >
      <MaleIcon className={`${iconCls} text-indigo-600 dark:text-indigo-400`} />
      <span>{compact ? 'M' : 'Male'}</span>
    </span>
  );
}
