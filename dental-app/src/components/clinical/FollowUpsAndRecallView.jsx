import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import {
  useApp,
  generateClinicTimeSlots,
  getEffectiveCalendarBounds,
  getDoctorSlotBlockStatus,
  validateDoctorBookingRange,
  formatTime12h
} from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import SearchablePatientSelect from '../common/SearchablePatientSelect';
import {
  computeUnscheduledPlanItems,
  generateAutoSittingDates,
  syncPlanSittingsAndFollowUps,
  resequencePlanSittingsAndSync
} from '../../utils/treatmentPlanScheduleUtils';
import {
  PhoneCall,
  PhoneMissed,
  PhoneForwarded,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  Search,
  X,
  History,
  Flame,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Flag,
  Layers,
  Users,
  UserPlus,
  Filter
} from 'lucide-react';

const PRIORITY_CARDS_PER_PAGE = 4;

const PRIORITY_REASON_PRESETS = [
  'Missed / Unbooked Multi-Sitting Stage',
  'Pending Treatment Balance Collection',
  'Post-RCT / Surgical Pain & Recovery Check',
  'Patient Requested Specific Callback Time',
  'Repeat No-Answer — Urgent Reach Before Slot Releases',
  'Orthodontic Archwire / Aligner Progression Due',
  'Doctor Urgent Clinical Follow-Up Instruction'
];

function getLocalDateTimePlusMinutes(minsToAdd = 30) {
  const dt = new Date(Date.now() + minsToAdd * 60 * 1000);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

function getLocalDatePlusDays(daysToAdd = 1) {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysToAdd);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalDateStr(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseMinutesOfDay(hhmm) {
  if (!hhmm || !String(hhmm).includes(':')) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

// Build complete chronological call timeline (Newest first), gracefully including pre-existing single-call records
export function buildFollowUpCallTimeline(f) {
  if (!f) return [];
  const rawHistory = Array.isArray(f.call_history) ? [...f.call_history] : [];

  if (
    rawHistory.length === 0 &&
    ((f.call_outcome && f.call_outcome !== 'NOT_CALLED') || (f.reception_notes && f.reception_notes.trim()))
  ) {
    rawHistory.push({
      id: `legacy-call-${f.id}`,
      called_at: f.last_called_at || f.updated_at || new Date().toISOString(),
      called_by: f.called_by || 'Reception Desk',
      outcome: f.call_outcome || 'CALLED',
      notes: f.reception_notes || '',
      priority_level: f.priority_level || 'NORMAL',
      priority_reason: f.priority_reason || '',
      next_call_date: f.next_call_date || f.due_date || null,
      next_call_time: f.next_call_time || null
    });
  }

  return rawHistory.sort((a, b) => String(b.called_at || '').localeCompare(String(a.called_at || '')));
}

// Evaluate Receptionist Call Priority, Auto-Queue Movement & Reason for Priority
function evaluateFollowUpPriority(f, todayStr, currentHHMM, planObj, formatCurrencyFn) {
  const normalizedOutcome = f.status === 'BOOKED' ? 'BOOKED_APPOINTMENT' : (f.call_outcome || 'NOT_CALLED');
  const isResolved =
    f.status === 'BOOKED' ||
    f.status === 'COMPLETED' ||
    normalizedOutcome === 'BOOKED_APPOINTMENT';

  const effectiveDate = f.next_call_date || f.due_date || '';
  const effectiveTime = f.next_call_time || '';
  const priorityLevel = f.priority_level || 'NORMAL'; // 'HIGH' | 'NORMAL' | 'LOW'

  const nowMins = parseMinutesOfDay(currentHHMM);
  const callMins = parseMinutesOfDay(effectiveTime);

  const isPrevDayMissed = Boolean(!isResolved && effectiveDate && effectiveDate < todayStr);
  const isTimeOverToday = Boolean(
    !isResolved &&
    effectiveDate === todayStr &&
    callMins !== null &&
    nowMins !== null &&
    callMins <= nowMins
  );
  const isMissed = isPrevDayMissed || isTimeOverToday;

  // Check if this item was ALREADY called/logged today and scheduled for a future time/date:
  // If so, it automatically moves OUT of the active "Who to Call Next" deck until its callback time arrives!
  const wasCalledToday = Boolean(f.last_called_at && toLocalDateStr(f.last_called_at) === todayStr);
  const isScheduledInFuture =
    Boolean(effectiveDate && effectiveDate > todayStr) ||
    Boolean(effectiveDate === todayStr && callMins !== null && nowMins !== null && callMins > nowMins);

  const isConfirmedNoPendingCallback =
    normalizedOutcome === 'CONFIRMED_COMING' && (!f.next_call_date || isScheduledInFuture);

  const isMovedOutAfterLog =
    isResolved || isConfirmedNoPendingCallback || (wasCalledToday && isScheduledInFuture);

  // Derive clear human-readable "Reason for Priority for Calling"
  const computePriorityReason = () => {
    if (f.priority_reason && f.priority_reason.trim()) {
      return f.priority_reason.trim();
    }
    const parts = [];
    if (isPrevDayMissed) {
      parts.push('Missed recall from previous day');
    } else if (isTimeOverToday) {
      parts.push('Scheduled callback time passed');
    } else if (normalizedOutcome === 'NO_ANSWER_2') {
      parts.push('2× No Answer — urgent retry needed');
    } else if (normalizedOutcome === 'NO_ANSWER_1') {
      parts.push('Previous call unanswered — retry');
    } else if (normalizedOutcome === 'REMIND_LATER') {
      parts.push('Patient requested callback');
    } else if (normalizedOutcome === 'NOT_CALLED') {
      parts.push('First recall contact pending');
    }

    const bal = Number(planObj?.balance_amount || 0);
    if (bal > 0 && formatCurrencyFn) {
      parts.push(`Balance ${formatCurrencyFn(bal)}`);
    } else if (f.specialty === 'ORTHO') {
      parts.push('Ortho sitting progression');
    } else {
      parts.push('Multi-sitting continuity');
    }
    return parts.join(' • ');
  };

  const priorityReasonText = computePriorityReason();

  if (isResolved) {
    return {
      tier: 6,
      isResolved: true,
      isInActiveCallDeck: false,
      isMovedOutAfterLog: true,
      isMissed: false,
      isPrevDayMissed: false,
      isTimeOverToday: false,
      isDueToday: effectiveDate === todayStr,
      priorityLevel,
      priorityReasonText,
      effectiveDate,
      effectiveTime,
      normalizedOutcome,
      badgeLabel: 'Resolved / Booked',
      urgencyDetail: 'Appointment Confirmed',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
    };
  }

  if (isMissed) {
    let urgencyDetail = 'Overdue Call';
    if (isPrevDayMissed) {
      const diffDays = Math.max(
        1,
        Math.round((new Date(`${todayStr}T00:00:00`) - new Date(`${effectiveDate}T00:00:00`)) / 86400000)
      );
      urgencyDetail = `${diffDays}d Overdue (Prev Day)`;
    } else if (isTimeOverToday && callMins !== null && nowMins !== null) {
      const diffMins = Math.max(1, nowMins - callMins);
      urgencyDetail =
        diffMins >= 60
          ? `Time Over by ${Math.floor(diffMins / 60)}h ${diffMins % 60}m`
          : `Time Over by ${diffMins}m`;
    }

    return {
      tier: 1,
      isResolved: false,
      isInActiveCallDeck: true, // Always pops back into #1 active deck when time is over!
      isMovedOutAfterLog: false,
      isMissed: true,
      isPrevDayMissed,
      isTimeOverToday,
      isDueToday: effectiveDate === todayStr,
      priorityLevel,
      priorityReasonText,
      effectiveDate,
      effectiveTime,
      normalizedOutcome,
      badgeLabel: isTimeOverToday ? 'P1 • TIME OVER' : 'P1 • MISSED (PREV DAY)',
      urgencyDetail,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-800'
    };
  }

  if (priorityLevel === 'HIGH' && !isMovedOutAfterLog) {
    return {
      tier: 2,
      isResolved: false,
      isInActiveCallDeck: true,
      isMovedOutAfterLog: false,
      isMissed: false,
      isPrevDayMissed: false,
      isTimeOverToday: false,
      isDueToday: effectiveDate === todayStr,
      priorityLevel,
      priorityReasonText,
      effectiveDate,
      effectiveTime,
      normalizedOutcome,
      badgeLabel: 'P1 • HIGH PRIORITY',
      urgencyDetail:
        effectiveDate === todayStr && effectiveTime
          ? `Today at ${formatTime12h(effectiveTime)}`
          : effectiveDate
          ? `High Priority • ${effectiveDate}`
          : 'Urgent Call',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800'
    };
  }

  if (effectiveDate === todayStr) {
    const minsUntil = callMins !== null && nowMins !== null ? callMins - nowMins : null;
    const isDueSoon = minsUntil === null || minsUntil <= 60;
    return {
      tier: isMovedOutAfterLog ? 5 : (isDueSoon ? 2 : 3),
      isResolved: false,
      isInActiveCallDeck: !isMovedOutAfterLog,
      isMovedOutAfterLog,
      isMissed: false,
      isPrevDayMissed: false,
      isTimeOverToday: false,
      isDueToday: true,
      priorityLevel,
      priorityReasonText,
      effectiveDate,
      effectiveTime,
      normalizedOutcome,
      badgeLabel: isMovedOutAfterLog
        ? 'SCHEDULED LATER TODAY'
        : isDueSoon
        ? 'P2 • CALL SOON'
        : 'P3 • TODAY QUEUE',
      urgencyDetail:
        minsUntil !== null
          ? minsUntil <= 60
            ? `Due in ${minsUntil}m (${formatTime12h(effectiveTime)})`
            : `Today at ${formatTime12h(effectiveTime)}`
          : 'Due Today',
      badgeClass: isDueSoon && !isMovedOutAfterLog
        ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800'
        : 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
    };
  }

  return {
    tier: isMovedOutAfterLog ? 5 : 4,
    isResolved: false,
    isInActiveCallDeck: !isMovedOutAfterLog,
    isMovedOutAfterLog,
    isMissed: false,
    isPrevDayMissed: false,
    isTimeOverToday: false,
    isDueToday: false,
    priorityLevel,
    priorityReasonText,
    effectiveDate,
    effectiveTime,
    normalizedOutcome,
    badgeLabel: isMovedOutAfterLog ? 'LOGGED • RESCHEDULED' : 'P4 • UPCOMING',
    urgencyDetail: effectiveDate ? `Next Call: ${effectiveDate}` : 'Pending Schedule',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
  };
}

const OUTCOME_META = {
  NOT_CALLED: { label: 'Not Called Yet', short: 'Not Called', pill: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' },
  NO_ANSWER_1: { label: 'No Answer 1', short: 'No Answer 1', pill: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' },
  NO_ANSWER_2: { label: 'No Answer 2', short: 'No Answer 2', pill: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800' },
  BUSY_LINE: { label: 'Busy / Line Engaged', short: 'Busy Line', pill: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800' },
  REMIND_LATER: { label: 'Call Later / Remind', short: 'Call Later', pill: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800' },
  WHATSAPP_SENT: { label: 'WhatsApp Sent', short: 'WhatsApp Sent', pill: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800' },
  CONFIRMED_COMING: { label: 'Confirmed Coming', short: 'Confirmed Coming', pill: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' },
  BOOKED_APPOINTMENT: { label: 'Booked / Resolved', short: 'Booked', pill: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' }
};

export default function FollowUpsAndRecallView({ onOpenPatientFile = null }) {
  const {
    activeBranchId,
    isSuperAdmin,
    currentUser,
    users: contextUsers,
    settings,
    setActiveTab,
    formatDate,
    formatDateTime,
    formatCurrency,
    recordAuditEvent,
    showToast
  } = useApp();

  const [followUps, setFollowUps] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [plans, setPlans] = useState([]);
  const [sittings, setSittings] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);

  // Receptionist Pool: Assign Sitting Dates Modal for Unscheduled Treatment Plans
  const [schedulingPoolItem, setSchedulingPoolItem] = useState(null);
  const [poolSittingDates, setPoolSittingDates] = useState([]);
  const [poolStageTitles, setPoolStageTitles] = useState([]);
  const [poolAutoStart, setPoolAutoStart] = useState(() => new Date().toISOString().split('T')[0]);
  const [poolAutoInterval, setPoolAutoInterval] = useState(7);

  // Local Today string helper for initial Date-Between default (Today's Calls by default!)
  const getInitialTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // Date-Between Search (Defaults to Today -> Today), Specialty Filter, Caller Scope & Cohort/Status Filters
  const [dateFrom, setDateFrom] = useState(getInitialTodayStr);
  const [dateTo, setDateTo] = useState(getInitialTodayStr);
  const [specialtyFilter, setSpecialtyFilter] = useState('ALL'); // 'ALL' | 'DENTAL' | 'ORTHO'
  const [callerScope, setCallerScope] = useState(() =>
    currentUser?.role === 'RECEPTIONIST' ? 'MY_LIST' : 'ALL'
  ); // 'MY_LIST' | 'OTHERS' | 'UNASSIGNED' | 'ALL'
  const [selectedOtherCallerId, setSelectedOtherCallerId] = useState('ALL_OTHERS');
  const [cohortFilter, setCohortFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityPage, setPriorityPage] = useState(0);

  // Sync default Caller Scope whenever logged-in user switches persona/account
  useEffect(() => {
    setCallerScope(currentUser?.role === 'RECEPTIONIST' ? 'MY_LIST' : 'ALL');
    setSelectedOtherCallerId('ALL_OTHERS');
  }, [currentUser?.id, currentUser?.role]);

  // Customer / Follow-Up Assign & Reassign to Caller State (Single + Bulk)
  const [selectedFollowUpIds, setSelectedFollowUpIds] = useState([]);
  const [assignModalTargets, setAssignModalTargets] = useState(null); // Array of follow-up objects or [{ _patientOnly: pt }]
  const [assignCallerUserId, setAssignCallerUserId] = useState('');
  const [assignApplyAllPatientRecalls, setAssignApplyAllPatientRecalls] = useState(true);
  const [assignReasonNote, setAssignReasonNote] = useState('');

  // Live 30-second clock tick so "Time Over" & callback re-entry update automatically
  const [clockTick, setClockTick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClockTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Call Outcome Log Modal (With Priority Level, Priority Reason, Next Call Date & Time)
  const [editingFollowUp, setEditingFollowUp] = useState(null);
  const [callOutcome, setCallOutcome] = useState('NO_ANSWER_1');
  const [callPriorityLevel, setCallPriorityLevel] = useState('NORMAL');
  const [callPriorityReason, setCallPriorityReason] = useState('');
  const [nextCallDate, setNextCallDate] = useState('');
  const [nextCallTime, setNextCallTime] = useState('10:00');
  const [receptionNotes, setReceptionNotes] = useState('');

  // Dedicated Per-Follow-Up Call Timeline Modal
  const [timelineFollowUpId, setTimelineFollowUpId] = useState(null);

  // Quick Book Next Sitting Appointment Modal
  const [bookingFollowUp, setBookingFollowUp] = useState(null);
  const [bookDate, setBookDate] = useState('');
  const [bookTime, setBookTime] = useState('10:00');
  const [bookDoctorId, setBookDoctorId] = useState('');

  // New Manual Follow-Up Modal (With Priority Level & Priority Reason)
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newPatientId, setNewPatientId] = useState('');
  const [newDoctorId, setNewDoctorId] = useState('');
  const [newSpecialty, setNewSpecialty] = useState('DENTAL');
  const [newDueDate, setNewDueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newDueTime, setNewDueTime] = useState('10:00');
  const [newPriorityLevel, setNewPriorityLevel] = useState('NORMAL');
  const [newPriorityReason, setNewPriorityReason] = useState(PRIORITY_REASON_PRESETS[0]);
  const [newAssignedCallerId, setNewAssignedCallerId] = useState('');
  const [newReason, setNewReason] = useState('');

  const effectiveBounds = getEffectiveCalendarBounds(settings, doctors);
  const timeSlots = generateClinicTimeSlots(
    effectiveBounds.openTime,
    effectiveBounds.closeTime,
    settings.slot_interval_mins || 30
  );

  const loadData = async () => {
    const [fups, pts, docs, tps, sits, apps, usrs] = await Promise.all([
      db.follow_ups.toArray(),
      db.patients.toArray(),
      db.doctors.toArray(),
      db.treatment_plans.toArray(),
      db.treatment_sittings.toArray(),
      db.appointments.toArray(),
      db.users.toArray()
    ]);
    setFollowUps(fups);
    setPatients(pts);
    setDoctors(docs);
    setPlans(tps);
    setSittings(sits);
    setAppointments(apps);
    setStaffUsers(usrs);
    if (docs.length > 0 && !newDoctorId) setNewDoctorId(docs[0].id);
  };

  useEffect(() => {
    loadData();
  }, [activeBranchId]);

  const patientsMap = useMemo(() => {
    const m = {};
    patients.forEach((p) => { m[p.id] = p; });
    return m;
  }, [patients]);

  const doctorsMap = useMemo(() => {
    const m = {};
    doctors.forEach((d) => { m[d.id] = d; });
    return m;
  }, [doctors]);

  const plansMap = useMemo(() => {
    const m = {};
    plans.forEach((p) => { m[p.id] = p; });
    return m;
  }, [plans]);

  const sittingsByPlanMap = useMemo(() => {
    const m = {};
    sittings.forEach((s) => {
      if (!s.treatment_plan_id) return;
      if (!m[s.treatment_plan_id]) m[s.treatment_plan_id] = [];
      m[s.treatment_plan_id].push(s);
    });
    Object.keys(m).forEach((pid) => {
      m[pid].sort((a, b) => a.sitting_number - b.sitting_number);
    });
    return m;
  }, [sittings]);

  const usersMap = useMemo(() => {
    const m = {};
    const combined = staffUsers.length > 0 ? staffUsers : contextUsers || [];
    combined.forEach((u) => {
      m[u.id] = u;
    });
    return m;
  }, [staffUsers, contextUsers]);

  // Eligible Callers (Receptionists first, then Branch Admins / Super Admins for this branch)
  const callerStaffList = useMemo(() => {
    const combined = staffUsers.length > 0 ? staffUsers : contextUsers || [];
    return combined
      .filter((u) => {
        if (u.is_active === false) return false;
        if (u.role === 'DOCTOR') return false;
        if (!isSuperAdmin && activeBranchId && u.branch_id && u.branch_id !== activeBranchId && u.role !== 'SUPER_ADMIN') {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const w = (r) => (r === 'RECEPTIONIST' ? 0 : r === 'BRANCH_ADMIN' ? 1 : 2);
        return w(a.role) - w(b.role) || String(a.full_name || '').localeCompare(String(b.full_name || ''));
      });
  }, [staffUsers, contextUsers, isSuperAdmin, activeBranchId]);

  // Map each patient_id -> latest appointment taken by a Caller/Staff (booked_by_id)
  const appointmentsByIdMap = useMemo(() => {
    const m = {};
    appointments.forEach((a) => {
      m[a.id] = a;
    });
    return m;
  }, [appointments]);

  const latestApptCallerByPatientMap = useMemo(() => {
    const m = {};
    const sorted = [...appointments]
      .filter((a) => a.status !== 'CANCELLED' && a.booked_by_id)
      .sort((a, b) => String(b.created_at || b.appointment_date || '').localeCompare(String(a.created_at || a.appointment_date || '')));
    sorted.forEach((a) => {
      if (a.patient_id && !m[a.patient_id]) {
        m[a.patient_id] = {
          callerId: a.booked_by_id,
          callerName: usersMap[a.booked_by_id]?.full_name || a.booked_by_name || 'Caller'
        };
      }
    });
    return m;
  }, [appointments, usersMap]);

  // Resolve Effective Caller Ownership for a Follow-Up (1. Assigned on Follow-Up, 2. Assigned on Customer, 3. Appointment Taken by Caller)
  const resolveFollowUpCaller = (f) => {
    const pt = patientsMap[f.patient_id];
    if (f.assigned_caller_id) {
      const u = usersMap[f.assigned_caller_id];
      return {
        callerId: f.assigned_caller_id,
        callerName: u?.full_name || f.assigned_caller_name || 'Assigned Caller',
        source: 'ASSIGNED',
        badgeText: 'Assigned'
      };
    }
    if (pt?.assigned_caller_id) {
      const u = usersMap[pt.assigned_caller_id];
      return {
        callerId: pt.assigned_caller_id,
        callerName: u?.full_name || pt.assigned_caller_name || 'Assigned Caller',
        source: 'CUSTOMER_ASSIGNED',
        badgeText: 'Customer Assigned'
      };
    }
    if (f.linked_appointment_id && appointmentsByIdMap[f.linked_appointment_id]?.booked_by_id) {
      const linkedAppt = appointmentsByIdMap[f.linked_appointment_id];
      const u = usersMap[linkedAppt.booked_by_id];
      return {
        callerId: linkedAppt.booked_by_id,
        callerName: u?.full_name || linkedAppt.booked_by_name || 'Caller',
        source: 'APPT_TAKEN',
        badgeText: 'Appt Taken'
      };
    }
    if (f.created_by_user_id && usersMap[f.created_by_user_id]?.role !== 'DOCTOR') {
      const u = usersMap[f.created_by_user_id];
      return {
        callerId: f.created_by_user_id,
        callerName: u?.full_name || f.created_by_name || 'Caller',
        source: 'CREATED_BY_CALLER',
        badgeText: 'Created by Caller'
      };
    }
    if (latestApptCallerByPatientMap[f.patient_id]) {
      const info = latestApptCallerByPatientMap[f.patient_id];
      if (usersMap[info.callerId]?.role !== 'DOCTOR') {
        return {
          callerId: info.callerId,
          callerName: info.callerName,
          source: 'APPT_TAKEN',
          badgeText: 'Appt Taken'
        };
      }
    }
    return {
      callerId: null,
      callerName: 'Unassigned',
      source: 'UNASSIGNED',
      badgeText: 'Unassigned'
    };
  };

  // Receptionist Pool: All Active Treatment Plans Lying Without Scheduled Sitting Dates
  const unscheduledPoolItems = useMemo(
    () =>
      computeUnscheduledPlanItems({
        plans,
        sittings,
        patientsMap,
        doctorsMap,
        activeBranchId,
        isSuperAdmin
      }),
    [plans, sittings, patientsMap, doctorsMap, activeBranchId, isSuperAdmin]
  );

  const filteredPoolItems = useMemo(() => {
    if (!searchQuery.trim()) return unscheduledPoolItems;
    const q = searchQuery.toLowerCase();
    return unscheduledPoolItems.filter((item) => {
      const hay = `${item.plan.plan_number} ${item.plan.title} ${item.patient?.full_name_en || ''} ${item.patient?.file_number || ''} ${item.patient?.phone || ''} ${item.doctorName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [unscheduledPoolItems, searchQuery]);

  const totalUnscheduledSittingsInPool = useMemo(
    () => unscheduledPoolItems.reduce((sum, i) => sum + i.unscheduledCount, 0),
    [unscheduledPoolItems]
  );

  const handleOpenPoolScheduleModal = (poolItem) => {
    if (!poolItem) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const plan = poolItem.plan;
    const count = Math.max(1, Number(plan.total_sittings || poolItem.sittingsList.length || 1));
    const stages = Array.from({ length: count }, (_, idx) => {
      const sit = poolItem.sittingsList.find((s) => s.sitting_number === idx + 1);
      return sit?.stage_title || plan.stage_templates?.[idx] || `Sitting ${idx + 1} of ${count}: ${plan.title}`;
    });
    const dates = Array.from({ length: count }, (_, idx) => {
      const sit = poolItem.sittingsList.find((s) => s.sitting_number === idx + 1);
      return sit?.scheduled_date || '';
    });
    const interval = plan.specialty === 'ORTHO' ? 28 : 7;
    setSchedulingPoolItem(poolItem);
    setPoolStageTitles(stages);
    setPoolSittingDates(dates);
    setPoolAutoStart(dates.find(Boolean) || todayStr);
    setPoolAutoInterval(interval);
  };

  const handleSavePoolSchedule = async (e) => {
    e.preventDefault();
    if (!schedulingPoolItem) return;
    const plan = schedulingPoolItem.plan;
    const nowIso = new Date().toISOString();
    const count = Math.max(1, Number(plan.total_sittings || poolStageTitles.length || 1));

    const updatedPlan = {
      ...plan,
      approval_status: 'APPROVED',
      approved_at: plan.approved_at || nowIso,
      approved_by_name: plan.approved_by_name || currentUser?.full_name || 'Reception / Doctor',
      clinical_status: 'IN_PROGRESS',
      stage_templates: poolStageTitles.slice(0, count),
      planned_sitting_dates: poolSittingDates.slice(0, count),
      updated_at: nowIso
    };

    await db.treatment_plans.put(updatedPlan);
    await syncEngine.queueChange('treatment_plans', updatedPlan.id, 'UPDATE', updatedPlan);

    await syncPlanSittingsAndFollowUps({
      planRecord: updatedPlan,
      stageTitles: poolStageTitles.slice(0, count),
      sittingDates: poolSittingDates.slice(0, count),
      existingSittings: schedulingPoolItem.sittingsList,
      db,
      syncEngine
    });

    const scheduledCnt = poolSittingDates.slice(0, count).filter((d) => d && String(d).trim()).length;
    setSchedulingPoolItem(null);
    await loadData();
    showToast(
      scheduledCnt >= count
        ? `Plan ${updatedPlan.plan_number} fully scheduled! Moved from Unscheduled Pool to Active Caller Queue.`
        : `Saved ${scheduledCnt}/${count} sitting dates for Plan ${updatedPlan.plan_number}.`,
      'success'
    );
  };

  const nowObj = useMemo(() => new Date(clockTick), [clockTick]);
  const today = `${nowObj.getFullYear()}-${String(nowObj.getMonth() + 1).padStart(2, '0')}-${String(nowObj.getDate()).padStart(2, '0')}`;
  const currentHHMM = `${String(nowObj.getHours()).padStart(2, '0')}:${String(nowObj.getMinutes()).padStart(2, '0')}`;

  // Branch-scoped follow-ups with computed live Priority, Caller Ownership & Strict Priority + Date + Time Sorting
  const branchFollowUpsWithPriority = useMemo(() => {
    return followUps
      .filter((f) => {
        if (!isSuperAdmin && f.branch_id && f.branch_id !== activeBranchId) return false;
        if (f.status === 'PAUSED_PLAN_DISABLED') return false;
        const tp = f.treatment_plan_id ? plansMap[f.treatment_plan_id] : null;
        if (tp && (tp.is_disabled || tp.clinical_status === 'DISABLED')) return false;
        return true;
      })
      .map((f) => {
        const tp = f.treatment_plan_id ? plansMap[f.treatment_plan_id] : null;
        const prio = evaluateFollowUpPriority(f, today, currentHHMM, tp, formatCurrency);
        const timeline = buildFollowUpCallTimeline(f);
        const calledTodayCount = timeline.filter((c) => toLocalDateStr(c.called_at) === today).length;
        const callerInfo = resolveFollowUpCaller(f);
        return {
          ...f,
          _prio: prio,
          _timeline: timeline,
          _calledTodayCount: calledTodayCount,
          _caller: callerInfo
        };
      })
      .sort((a, b) => {
        // 1. Active before Resolved
        if (a._prio.isResolved !== b._prio.isResolved) return a._prio.isResolved ? 1 : -1;
        // 2. Missed / Time-Over Urgency Tier
        if (a._prio.tier !== b._prio.tier) return a._prio.tier - b._prio.tier;
        // 3. Priority Level (HIGH -> NORMAL -> LOW)
        const prioWeight = { HIGH: 0, NORMAL: 1, LOW: 2 };
        const pwA = prioWeight[a._prio.priorityLevel] ?? 1;
        const pwB = prioWeight[b._prio.priorityLevel] ?? 1;
        if (pwA !== pwB) return pwA - pwB;
        // 4. Exact Call Date Ascending
        const cmpDate = String(a._prio.effectiveDate || '9999-12-31').localeCompare(
          String(b._prio.effectiveDate || '9999-12-31')
        );
        if (cmpDate !== 0) return cmpDate;
        // 5. Exact Time to Call Ascending
        return String(a._prio.effectiveTime || '23:59').localeCompare(String(b._prio.effectiveTime || '23:59'));
      });
  }, [
    followUps,
    isSuperAdmin,
    activeBranchId,
    today,
    currentHHMM,
    plansMap,
    formatCurrency,
    patientsMap,
    usersMap,
    appointmentsByIdMap,
    latestApptCallerByPatientMap
  ]);

  // Counts across Caller Scopes (respecting active Date-Between & Specialty filters so counts match what user is inspecting!)
  const matchesDateAndSpecialty = (f) => {
    if (specialtyFilter === 'DENTAL' && f.specialty === 'ORTHO') return false;
    if (specialtyFilter === 'ORTHO' && f.specialty !== 'ORTHO') return false;
    if (cohortFilter !== 'CALLED_TODAY' && cohortFilter !== 'MISSED') {
      const effDate = f._prio.effectiveDate || '';
      if (dateFrom && effDate && effDate < dateFrom) return false;
      if (dateTo && effDate && effDate > dateTo) return false;
    }
    return true;
  };

  const callerScopeCounts = useMemo(() => {
    const myId = currentUser?.id || '';
    let mine = 0;
    let others = 0;
    let unassigned = 0;
    let all = 0;
    branchFollowUpsWithPriority.forEach((f) => {
      if (!matchesDateAndSpecialty(f)) return;
      all += 1;
      if (!f._caller.callerId) {
        unassigned += 1;
      } else if (f._caller.callerId === myId) {
        mine += 1;
      } else {
        others += 1;
      }
    });
    return { mine, others, unassigned, all };
  }, [branchFollowUpsWithPriority, currentUser?.id, specialtyFilter, dateFrom, dateTo, cohortFilter]);

  const matchesCallerFilter = (f) => {
    const myId = currentUser?.id || '';
    if (callerScope === 'MY_LIST') {
      return f._caller.callerId === myId;
    }
    if (callerScope === 'OTHERS') {
      if (!f._caller.callerId || f._caller.callerId === myId) return false;
      if (selectedOtherCallerId !== 'ALL_OTHERS' && f._caller.callerId !== selectedOtherCallerId) return false;
      return true;
    }
    if (callerScope === 'UNASSIGNED') {
      return !f._caller.callerId;
    }
    if (callerScope.startsWith('USER:')) {
      return f._caller.callerId === callerScope.replace('USER:', '');
    }
    return true; // 'ALL'
  };

  // Caller-scoped items for Top KPIs & Active Priority Deck
  const callerScopedFollowUps = useMemo(
    () =>
      branchFollowUpsWithPriority.filter((f) => {
        if (!matchesCallerFilter(f)) return false;
        if (specialtyFilter === 'DENTAL' && f.specialty === 'ORTHO') return false;
        if (specialtyFilter === 'ORTHO' && f.specialty !== 'ORTHO') return false;
        return true;
      }),
    [branchFollowUpsWithPriority, callerScope, selectedOtherCallerId, currentUser?.id, specialtyFilter]
  );

  // Top-of-Page Receptionist Call KPIs & All Status Counts
  const dashboardStats = useMemo(() => {
    let callsMadeTodayTotal = 0;
    let uniquePatientsCalledToday = 0;
    let followUpsDueToday = 0;
    let missedTotal = 0;
    let missedTimeOverToday = 0;
    let missedPrevDays = 0;
    let activeQueueTotal = 0;

    const statusCounts = {
      NOT_CALLED: 0,
      NO_ANSWER_1: 0,
      NO_ANSWER_2: 0,
      BUSY_LINE: 0,
      REMIND_LATER: 0,
      WHATSAPP_SENT: 0,
      CONFIRMED_COMING: 0,
      BOOKED_APPOINTMENT: 0
    };

    callerScopedFollowUps.forEach((f) => {
      if (f._calledTodayCount > 0) {
        callsMadeTodayTotal += f._calledTodayCount;
        uniquePatientsCalledToday += 1;
      }

      if (!f._prio.isResolved) {
        activeQueueTotal += 1;
        if (f._prio.effectiveDate === today) {
          followUpsDueToday += 1;
        }
        if (f._prio.isMissed) {
          missedTotal += 1;
          if (f._prio.isTimeOverToday) missedTimeOverToday += 1;
          if (f._prio.isPrevDayMissed) missedPrevDays += 1;
        }
      }

      const key = f._prio.normalizedOutcome;
      if (statusCounts[key] !== undefined) {
        statusCounts[key] += 1;
      } else {
        statusCounts.NOT_CALLED += 1;
      }
    });

    return {
      callsMadeTodayTotal,
      uniquePatientsCalledToday,
      followUpsDueToday,
      missedTotal,
      missedTimeOverToday,
      missedPrevDays,
      activeQueueTotal,
      statusCounts
    };
  }, [callerScopedFollowUps, today]);

  // Active Priority Deck: Scoped to active Caller, Specialty & Date-Between (plus any Missed/Time-Over within range)
  const activePriorityDeckAll = useMemo(
    () =>
      callerScopedFollowUps.filter((f) => {
        if (!f._prio.isInActiveCallDeck) return false;
        const effDate = f._prio.effectiveDate || '';
        if (dateFrom && effDate && effDate < dateFrom) return false;
        if (dateTo && effDate && effDate > dateTo) return false;
        return true;
      }),
    [callerScopedFollowUps, dateFrom, dateTo]
  );

  const totalPriorityPages = Math.max(1, Math.ceil(activePriorityDeckAll.length / PRIORITY_CARDS_PER_PAGE));
  useEffect(() => {
    if (priorityPage >= totalPriorityPages) {
      setPriorityPage(0);
    }
  }, [priorityPage, totalPriorityPages]);

  const visiblePriorityCards = useMemo(() => {
    const start = priorityPage * PRIORITY_CARDS_PER_PAGE;
    return activePriorityDeckAll.slice(start, start + PRIORITY_CARDS_PER_PAGE);
  }, [activePriorityDeckAll, priorityPage]);

  const CALLBACK_REQUIRED_OUTCOMES = [
    'NO_ANSWER_1',
    'NO_ANSWER_2',
    'BUSY_LINE',
    'REMIND_LATER',
    'WHATSAPP_SENT'
  ];

  const isCallbackRequired = CALLBACK_REQUIRED_OUTCOMES.includes(callOutcome);

  const handleOpenLogCallModal = (f) => {
    setEditingFollowUp(f);
    const defaultOutcome =
      f.call_outcome && f.call_outcome !== 'NOT_CALLED' ? f.call_outcome : 'NO_ANSWER_1';
    setCallOutcome(defaultOutcome);
    setCallPriorityLevel(f.priority_level || (f._prio?.isMissed ? 'HIGH' : 'NORMAL'));
    setCallPriorityReason(f.priority_reason || f._prio?.priorityReasonText || '');
    setReceptionNotes(f.reception_notes || '');

    const plus30 = getLocalDateTimePlusMinutes(30);
    setNextCallDate(f.next_call_date || (f.due_date && f.due_date >= today ? f.due_date : plus30.date));
    setNextCallTime(f.next_call_time || plus30.time);
  };

  const applyCallbackPreset = (presetKey) => {
    if (presetKey === '+30M') {
      const dt = getLocalDateTimePlusMinutes(30);
      setNextCallDate(dt.date);
      setNextCallTime(dt.time);
    } else if (presetKey === '+1H') {
      const dt = getLocalDateTimePlusMinutes(60);
      setNextCallDate(dt.date);
      setNextCallTime(dt.time);
    } else if (presetKey === '+2H') {
      const dt = getLocalDateTimePlusMinutes(120);
      setNextCallDate(dt.date);
      setNextCallTime(dt.time);
    } else if (presetKey === 'TOMORROW_AM') {
      setNextCallDate(getLocalDatePlusDays(1));
      setNextCallTime('10:00');
    } else if (presetKey === 'TOMORROW_PM') {
      setNextCallDate(getLocalDatePlusDays(1));
      setNextCallTime('17:00');
    } else if (presetKey === '+3D') {
      setNextCallDate(getLocalDatePlusDays(3));
      setNextCallTime('10:00');
    } else if (presetKey === 'CLEAR') {
      setNextCallDate('');
      setNextCallTime('');
    }
  };

  const applyDateRangePreset = (preset) => {
    setCohortFilter('ALL');
    if (preset === 'TODAY') {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === 'TODAY_AND_OVERDUE') {
      setDateFrom('');
      setDateTo(today);
    } else if (preset === 'TOMORROW') {
      const tmr = getLocalDatePlusDays(1);
      setDateFrom(tmr);
      setDateTo(tmr);
    } else if (preset === 'NEXT_7_DAYS') {
      setDateFrom(today);
      setDateTo(getLocalDatePlusDays(7));
    } else if (preset === 'THIS_MONTH') {
      const d = new Date();
      const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const last = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      setDateFrom(first);
      setDateTo(last);
    } else if (preset === 'ALL_DATES') {
      setDateFrom('');
      setDateTo('');
    }
  };

  // Open Assign / Reassign Customer to Caller Modal (Single row or Bulk selected rows)
  const handleOpenAssignCallerModal = (targetsArray) => {
    if (!targetsArray || targetsArray.length === 0) return;
    setAssignModalTargets(targetsArray);
    const firstExistingCaller = targetsArray[0]?._caller?.callerId || '';
    const defaultTarget =
      firstExistingCaller ||
      (currentUser?.role === 'RECEPTIONIST' ? currentUser.id : callerStaffList[0]?.id || '');
    setAssignCallerUserId(defaultTarget);
    setAssignApplyAllPatientRecalls(true);
    setAssignReasonNote('');
  };

  const handleSaveCallerAssignment = async (e) => {
    e.preventDefault();
    if (!assignModalTargets || assignModalTargets.length === 0) return;

    const targetCaller = assignCallerUserId ? usersMap[assignCallerUserId] : null;
    const nextCallerId = targetCaller ? targetCaller.id : null;
    const nextCallerName = targetCaller ? targetCaller.full_name : null;
    const nowIso = new Date().toISOString();

    const affectedPatientIds = new Set();
    const targetFupIds = new Set();

    assignModalTargets.forEach((item) => {
      if (item.patient_id) affectedPatientIds.add(item.patient_id);
      if (item.id && !item._patientOnly) targetFupIds.add(item.id);
    });

    // Update target follow-ups (and if checked, all open follow-ups for those customers!)
    const allFups = await db.follow_ups.toArray();
    for (const f of allFups) {
      const shouldUpdate =
        targetFupIds.has(f.id) ||
        (assignApplyAllPatientRecalls && affectedPatientIds.has(f.patient_id) && f.status !== 'COMPLETED');
      if (shouldUpdate) {
        const updatedFup = {
          ...f,
          assigned_caller_id: nextCallerId,
          assigned_caller_name: nextCallerName,
          assigned_by_id: currentUser?.id || 'admin',
          assigned_by_name: currentUser?.full_name || 'Admin / Staff',
          assigned_at: nowIso,
          assignment_note: assignReasonNote.trim() || f.assignment_note || null,
          updated_at: nowIso
        };
        await db.follow_ups.put(updatedFup);
        await syncEngine.queueChange('follow_ups', updatedFup.id, 'UPDATE', updatedFup);
      }
    }

    // Also stamp customer-level default caller on db.patients when assignApplyAllPatientRecalls is checked
    if (assignApplyAllPatientRecalls) {
      for (const pid of affectedPatientIds) {
        const pt = await db.patients.get(pid);
        if (pt) {
          const updatedPt = {
            ...pt,
            assigned_caller_id: nextCallerId,
            assigned_caller_name: nextCallerName,
            assigned_caller_at: nowIso,
            updated_at: nowIso
          };
          await db.patients.put(updatedPt);
          await syncEngine.queueChange('patients', pid, 'UPDATE', updatedPt);
        }
      }
    }

    if (recordAuditEvent) {
      const ptNames = Array.from(affectedPatientIds)
        .map((pid) => patientsMap[pid]?.full_name_en || pid)
        .join(', ');
      await recordAuditEvent({
        action: nextCallerId ? 'CALLER_ASSIGNED' : 'CALLER_UNASSIGNED',
        entity_type: 'follow_ups',
        entity_id: Array.from(targetFupIds)[0] || Array.from(affectedPatientIds)[0] || 'bulk',
        summary: nextCallerId
          ? `Assigned/Reassigned customer(s) [${ptNames}] to Caller ${nextCallerName}${assignReasonNote.trim() ? ` — Note: ${assignReasonNote.trim()}` : ''}`
          : `Cleared Caller assignment for [${ptNames}]`
      });
    }

    setAssignModalTargets(null);
    setSelectedFollowUpIds([]);
    await loadData();
    showToast(
      nextCallerId
        ? `Assigned ${affectedPatientIds.size} customer(s) to ${nextCallerName}!`
        : 'Caller assignment cleared (moved to Unassigned Pool).',
      'success'
    );
  };

  const filteredList = useMemo(() => {
    return callerScopedFollowUps.filter((f) => {
      if (cohortFilter === 'MISSED' && !f._prio.isMissed) return false;
      if (cohortFilter === 'TODAY' && f._prio.effectiveDate !== today) return false;
      if (cohortFilter === 'CALLED_TODAY' && f._calledTodayCount === 0) return false;
      if (cohortFilter === 'BOOKED' && !f._prio.isResolved) return false;

      // Apply Date-Between filter (unless specifically inspecting CALLED_TODAY or MISSED across all prev days)
      if (cohortFilter !== 'CALLED_TODAY' && cohortFilter !== 'MISSED') {
        const effDate = f._prio.effectiveDate || '';
        if (dateFrom && effDate && effDate < dateFrom) return false;
        if (dateTo && effDate && effDate > dateTo) return false;
      }

      if (statusFilter !== 'ALL' && f._prio.normalizedOutcome !== statusFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pt = patientsMap[f.patient_id];
        const hay = `${pt?.full_name_en || ''} ${pt?.file_number || ''} ${pt?.cpr_number || ''} ${pt?.phone || ''} ${f.reason || ''} ${f._prio.priorityReasonText || ''} ${f._caller.callerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [callerScopedFollowUps, cohortFilter, dateFrom, dateTo, statusFilter, searchQuery, patientsMap, today]);

  const handleSaveCallOutcome = async (e) => {
    e.preventDefault();
    if (!editingFollowUp) return;

    if (isCallbackRequired && (!nextCallDate || !nextCallTime)) {
      showToast('Please select both the Next Date of Call and Time to Call.', 'warning');
      return;
    }

    const nowIso = new Date().toISOString();
    const resolvedNextDate = callOutcome === 'BOOKED_APPOINTMENT' ? null : (nextCallDate || null);
    const resolvedNextTime = callOutcome === 'BOOKED_APPOINTMENT' ? null : (nextCallTime || null);

    const prevHistory = buildFollowUpCallTimeline(editingFollowUp);
    const callEntry = {
      id: `call-${Date.now()}`,
      called_at: nowIso,
      called_by: currentUser?.full_name || 'Reception',
      outcome: callOutcome,
      priority_level: callPriorityLevel,
      priority_reason: callPriorityReason.trim(),
      notes: receptionNotes.trim(),
      next_call_date: resolvedNextDate,
      next_call_time: resolvedNextTime
    };

    const { _prio, _timeline, _calledTodayCount, _caller, ...cleanBase } = editingFollowUp;

    const updated = {
      ...cleanBase,
      call_outcome: callOutcome,
      status: callOutcome === 'BOOKED_APPOINTMENT' ? 'BOOKED' : 'CALLED',
      priority_level: callPriorityLevel,
      priority_reason: callPriorityReason.trim(),
      due_date: resolvedNextDate || cleanBase.due_date,
      next_call_date: resolvedNextDate,
      next_call_time: resolvedNextTime,
      last_called_at: nowIso,
      reception_notes: receptionNotes.trim(),
      called_by: currentUser?.full_name || 'Reception',
      call_history: [callEntry, ...prevHistory],
      updated_at: nowIso
    };
    await db.follow_ups.put(updated);
    await syncEngine.queueChange('follow_ups', updated.id, 'UPDATE', updated);
    setEditingFollowUp(null);
    await loadData();
    showToast(
      resolvedNextDate
        ? `Call logged & moved from active queue! Next callback: ${formatDate(resolvedNextDate)}${resolvedNextTime ? ` at ${formatTime12h(resolvedNextTime)}` : ''}.`
        : 'Call logged & resolved from active priority queue!',
      'success'
    );
  };

  const handleBookSittingSlot = async (e) => {
    e.preventDefault();
    if (!bookingFollowUp || !bookDate || !bookTime || !bookDoctorId) return;

    const targetDoc = doctors.find((d) => d.id === bookDoctorId);
    const rangeStatus = validateDoctorBookingRange(targetDoc, bookDate, bookTime, 1, timeSlots, settings);
    if (rangeStatus.blocked) {
      showToast(rangeStatus.reason, 'error', 5000);
      return;
    }

    const sameDayAppts = await db.appointments.where('appointment_date').equals(bookDate).toArray();
    const isOccupied = sameDayAppts.some(
      (a) => a.doctor_id === bookDoctorId && a.status !== 'CANCELLED' && a.start_time === bookTime
    );
    if (isOccupied) {
      showToast('Selected slot is already booked for this doctor. Please choose another available shift slot.', 'error');
      return;
    }

    const apptId = `app-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const startIdx = timeSlots.indexOf(bookTime);
    const endTime = timeSlots[startIdx + 1] || '17:30';

    const newAppt = {
      id: apptId,
      patient_id: bookingFollowUp.patient_id,
      doctor_id: bookDoctorId,
      branch_id: bookingFollowUp.branch_id || activeBranchId,
      service_id: null,
      appointment_date: bookDate,
      start_time: bookTime,
      end_time: endTime,
      slot_count: 1,
      duration_mins: 30,
      status: 'CONFIRMED',
      booked_by_id: currentUser?.id || null,
      booked_by_name: currentUser?.full_name || 'Staff',
      booked_by_role: currentUser?.role || 'RECEPTIONIST',
      chief_complaint: bookingFollowUp.reason,
      notes: `Booked from Follow-Up Queue by ${currentUser?.full_name || 'Staff'}`,
      estimated_fee: 0,
      created_at: nowIso,
      updated_at: nowIso
    };

    await db.appointments.put(newAppt);
    await syncEngine.queueChange('appointments', apptId, 'INSERT', newAppt);

    if (bookingFollowUp.sitting_id) {
      await db.treatment_sittings.update(bookingFollowUp.sitting_id, {
        scheduled_date: bookDate,
        status: 'SCHEDULED',
        updated_at: nowIso
      });
      if (bookingFollowUp.treatment_plan_id) {
        await resequencePlanSittingsAndSync({
          planId: bookingFollowUp.treatment_plan_id,
          db,
          syncEngine
        });
      }
    }

    const prevHistory = buildFollowUpCallTimeline(bookingFollowUp);
    const bookingCallEntry = {
      id: `call-book-${Date.now()}`,
      called_at: nowIso,
      called_by: currentUser?.full_name || 'Reception',
      outcome: 'BOOKED_APPOINTMENT',
      notes: `Appointment confirmed & booked on ${formatDate(bookDate)} at ${formatTime12h(bookTime)} with ${targetDoc?.name || 'Doctor'}.`,
      next_call_date: null,
      next_call_time: null
    };

    await db.follow_ups.update(bookingFollowUp.id, {
      status: 'BOOKED',
      call_outcome: 'BOOKED_APPOINTMENT',
      next_call_date: null,
      next_call_time: null,
      last_called_at: nowIso,
      linked_appointment_id: apptId,
      call_history: [bookingCallEntry, ...prevHistory],
      updated_at: nowIso
    });

    setBookingFollowUp(null);
    await loadData();
    showToast(`Next sitting booked on ${formatDate(bookDate)} at ${formatTime12h(bookTime)}!`, 'success');
  };

  const handleCreateManualFollowUp = async (e) => {
    e.preventDefault();
    if (!newPatientId || !newReason.trim()) return;
    const id = `fup-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const resolvedCallerId =
      newAssignedCallerId || (currentUser?.role === 'RECEPTIONIST' ? currentUser.id : null);
    const resolvedCallerName = resolvedCallerId
      ? usersMap[resolvedCallerId]?.full_name || currentUser?.full_name || 'Caller'
      : null;

    const rec = {
      id,
      patient_id: newPatientId,
      case_file_id: null,
      treatment_plan_id: null,
      sitting_id: null,
      doctor_id: newDoctorId,
      branch_id: activeBranchId,
      specialty: newSpecialty,
      due_date: newDueDate,
      next_call_date: newDueDate,
      next_call_time: newDueTime || '10:00',
      priority_level: newPriorityLevel,
      priority_reason: newPriorityReason.trim(),
      assigned_caller_id: resolvedCallerId,
      assigned_caller_name: resolvedCallerName,
      created_by_user_id: currentUser?.id || null,
      created_by_name: currentUser?.full_name || 'Staff',
      reason: newReason.trim(),
      status: 'PENDING',
      call_outcome: 'NOT_CALLED',
      doctor_notes: '',
      reception_notes: '',
      call_history: [],
      created_at: nowIso,
      updated_at: nowIso
    };
    await db.follow_ups.put(rec);
    await syncEngine.queueChange('follow_ups', id, 'INSERT', rec);
    setIsNewModalOpen(false);
    setNewReason('');
    await loadData();
    showToast(`Follow-up call scheduled on ${formatDate(newDueDate)} at ${formatTime12h(newDueTime || '10:00')}!`, 'success');
  };

  const activeTimelineRecord = useMemo(
    () =>
      timelineFollowUpId
        ? branchFollowUpsWithPriority.find((f) => f.id === timelineFollowUpId) || null
        : null,
    [timelineFollowUpId, branchFollowUpsWithPriority]
  );

  return (
    <div className="space-y-4">
      {/* =====================================================================
          1. TOP CALL COMMAND DASHBOARD: CALLS MADE, DUE TODAY, MISSED, BOOKED & UNSCHEDULED POOL
         ===================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {/* KPI 1: No. of Calls Made Today */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            setCohortFilter((prev) => (prev === 'CALLED_TODAY' ? 'ALL' : 'CALLED_TODAY'));
          }}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer shadow-xs flex items-start justify-between gap-3 ${
            cohortFilter === 'CALLED_TODAY'
              ? 'bg-[#1C8DCD] text-white border-[#1C8DCD] ring-2 ring-[#1C8DCD]/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#1C8DCD]'
          }`}
        >
          <div>
            <span className={`text-[11px] font-extrabold uppercase tracking-wider block ${
              cohortFilter === 'CALLED_TODAY' ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
            }`}>
              Calls Made Today
            </span>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {dashboardStats.callsMadeTodayTotal}
            </div>
            <span className={`text-[11px] font-semibold block mt-1 ${
              cohortFilter === 'CALLED_TODAY' ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
            }`}>
              Across {dashboardStats.uniquePatientsCalledToday} patient{dashboardStats.uniquePatientsCalledToday === 1 ? '' : 's'} today
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            cohortFilter === 'CALLED_TODAY'
              ? 'bg-white/20 text-white'
              : 'bg-sky-50 dark:bg-sky-950/60 text-[#1C8DCD]'
          }`}>
            <PhoneForwarded className="w-5 h-5" />
          </div>
        </button>

        {/* KPI 2: No. of Follow-up Calls Today (Active by Default!) */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            setCohortFilter('ALL');
            if (dateFrom === today && dateTo === today) {
              setDateFrom('');
              setDateTo('');
            } else {
              setDateFrom(today);
              setDateTo(today);
            }
          }}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer shadow-xs flex items-start justify-between gap-3 ${
            cohortFilter === 'ALL' && dateFrom === today && dateTo === today
              ? 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
          }`}
        >
          <div>
            <span className={`text-[11px] font-extrabold uppercase tracking-wider block ${
              cohortFilter === 'ALL' && dateFrom === today && dateTo === today ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
            }`}>
              Follow-Up Calls Today
            </span>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {dashboardStats.followUpsDueToday}
            </div>
            <span className={`text-[11px] font-semibold block mt-1 ${
              cohortFilter === 'ALL' && dateFrom === today && dateTo === today ? 'text-indigo-100' : 'text-indigo-600 dark:text-indigo-400'
            }`}>
              Default Today: {formatDate(today)}
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            cohortFilter === 'ALL' && dateFrom === today && dateTo === today
              ? 'bg-white/20 text-white'
              : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
          }`}>
            <Calendar className="w-5 h-5" />
          </div>
        </button>

        {/* KPI 3: No. of Missed Calls (Time Over Today + Previous Days) */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            setCohortFilter((prev) => (prev === 'MISSED' ? 'ALL' : 'MISSED'));
          }}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer shadow-xs flex items-start justify-between gap-3 ${
            cohortFilter === 'MISSED'
              ? 'bg-rose-600 text-white border-rose-600 ring-2 ring-rose-500/30'
              : dashboardStats.missedTotal > 0
              ? 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800 hover:border-rose-500'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-400'
          }`}
        >
          <div>
            <span className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
              cohortFilter === 'MISSED'
                ? 'text-rose-100'
                : dashboardStats.missedTotal > 0
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}>
              <span>Missed / Time-Over Calls</span>
            </span>
            <div className={`text-2xl sm:text-3xl font-black mt-1 ${
              cohortFilter !== 'MISSED' && dashboardStats.missedTotal > 0 ? 'text-rose-700 dark:text-rose-300' : ''
            }`}>
              {dashboardStats.missedTotal}
            </div>
            <span className={`text-[11px] font-bold block mt-1 ${
              cohortFilter === 'MISSED' ? 'text-rose-100' : 'text-rose-600 dark:text-rose-400'
            }`}>
              {dashboardStats.missedTimeOverToday} Time-Over Today • {dashboardStats.missedPrevDays} Prev Days
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            cohortFilter === 'MISSED'
              ? 'bg-white/20 text-white'
              : 'bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300'
          }`}>
            <PhoneMissed className={`w-5 h-5 ${dashboardStats.missedTotal > 0 ? 'animate-pulse' : ''}`} />
          </div>
        </button>

        {/* KPI 4: Confirmed & Booked vs Active Queue */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            setCohortFilter((prev) => (prev === 'BOOKED' ? 'ALL' : 'BOOKED'));
          }}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer shadow-xs flex items-start justify-between gap-3 ${
            cohortFilter === 'BOOKED'
              ? 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
          }`}
        >
          <div>
            <span className={`text-[11px] font-extrabold uppercase tracking-wider block ${
              cohortFilter === 'BOOKED' ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
            }`}>
              Booked & Confirmed
            </span>
            <div className="text-2xl sm:text-3xl font-black mt-1">
              {dashboardStats.statusCounts.BOOKED_APPOINTMENT + dashboardStats.statusCounts.CONFIRMED_COMING}
            </div>
            <span className={`text-[11px] font-semibold block mt-1 ${
              cohortFilter === 'BOOKED' ? 'text-emerald-100' : 'text-emerald-600 dark:text-emerald-400'
            }`}>
              {dashboardStats.statusCounts.BOOKED_APPOINTMENT} Booked • {dashboardStats.activeQueueTotal} Active Pending
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            cohortFilter === 'BOOKED'
              ? 'bg-white/20 text-white'
              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
          }`}>
            <UserCheck className="w-5 h-5" />
          </div>
        </button>

        {/* KPI 5: Receptionist Pool — Unscheduled Treatment Plans Lying Without Schedule */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            setCohortFilter((prev) => (prev === 'UNSCHEDULED_POOL' ? 'ALL' : 'UNSCHEDULED_POOL'));
          }}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer shadow-xs flex items-start justify-between gap-3 ${
            cohortFilter === 'UNSCHEDULED_POOL'
              ? 'bg-amber-600 text-white border-amber-600 ring-2 ring-amber-500/30'
              : unscheduledPoolItems.length > 0
                ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 hover:border-amber-500'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-400'
          }`}
        >
          <div>
            <span className={`text-[11px] font-extrabold uppercase tracking-wider block ${
              cohortFilter === 'UNSCHEDULED_POOL'
                ? 'text-amber-100'
                : unscheduledPoolItems.length > 0
                  ? 'text-amber-800 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400'
            }`}>
              Unscheduled Plans Pool
            </span>
            <div className={`text-2xl sm:text-3xl font-black mt-1 ${
              cohortFilter !== 'UNSCHEDULED_POOL' && unscheduledPoolItems.length > 0
                ? 'text-amber-800 dark:text-amber-200'
                : ''
            }`}>
              {unscheduledPoolItems.length}
            </div>
            <span className={`text-[11px] font-bold block mt-1 ${
              cohortFilter === 'UNSCHEDULED_POOL'
                ? 'text-amber-100'
                : 'text-amber-700 dark:text-amber-400'
            }`}>
              {totalUnscheduledSittingsInPool} Sittings Lying Without Schedule
            </span>
          </div>
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
            cohortFilter === 'UNSCHEDULED_POOL'
              ? 'bg-white/20 text-white'
              : 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300'
          }`}>
            <Layers className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* =====================================================================
          2. ALL CALL STATUS BREAKDOWN COUNTS (INTERACTIVE STATUS PILLS)
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            All Call Status Breakdown (Click any status to filter)
          </span>
          {(statusFilter !== 'ALL' || cohortFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setCohortFilter('ALL');
              }}
              className="text-xs font-extrabold text-[#1C8DCD] hover:underline cursor-pointer"
            >
              Reset All Filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'ALL'
                ? 'bg-[#1C8DCD] text-white border-[#1C8DCD]'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <span>All Statuses</span>
            <span className="px-1.5 py-0.2 rounded-md bg-white/25 text-[10px] font-black">
              {branchFollowUpsWithPriority.length}
            </span>
          </button>

          {Object.entries(OUTCOME_META).map(([key, meta]) => {
            const count = dashboardStats.statusCounts[key] || 0;
            const isSelected = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter((prev) => (prev === key ? 'ALL' : key))}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#1C8DCD] text-white border-[#1C8DCD] shadow-xs ring-2 ring-[#1C8DCD]/25'
                    : `${meta.pill} hover:opacity-90`
                }`}
              >
                <span>{meta.short}</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                  isSelected ? 'bg-white/25 text-white' : 'bg-black/10 dark:bg-white/10'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          3. LIGHT-THEME RECEPTIONIST PRIORITY CALL QUEUE (4 CARDS AT A TIME, AUTO-MOVES ON LOG)
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800">
              <Flame className="w-4 h-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  Receptionist Priority Call Queue — Who to Call Next
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-[#1C8DCD]/10 dark:bg-[#1C8DCD]/25 text-[#1C8DCD] dark:text-sky-300 border border-[#1C8DCD]/25 text-[10px] font-black">
                  Live Clock {formatTime12h(currentHHMM)}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 text-[10px] font-extrabold">
                  {activePriorityDeckAll.length} Active in Queue • Up to {PRIORITY_CARDS_PER_PAGE} Cards at a Time
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Shows up to 4 priority cards at once. Once you log a call (booked, confirmed, or scheduled for a later callback), it automatically moves out and the next card slides in!
              </p>
            </div>
          </div>

          {activePriorityDeckAll.length > PRIORITY_CARDS_PER_PAGE && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">
                Batch {priorityPage + 1} / {totalPriorityPages}
              </span>
              <button
                type="button"
                disabled={priorityPage === 0}
                onClick={() => setPriorityPage((p) => Math.max(0, p - 1))}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 disabled:opacity-40 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={priorityPage + 1 >= totalPriorityPages}
                onClick={() => setPriorityPage((p) => Math.min(totalPriorityPages - 1, p + 1))}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 disabled:opacity-40 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {visiblePriorityCards.length === 0 ? (
          <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                  All Immediate Priority Calls Are Up to Date!
                </h4>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Logged callbacks scheduled for later today or future dates will automatically return here as soon as their call time arrives.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {visiblePriorityCards.map((item, idx) => {
              const globalRank = priorityPage * PRIORITY_CARDS_PER_PAGE + idx + 1;
              const pt = patientsMap[item.patient_id];
              const doc = doctorsMap[item.doctor_id];
              const tp = item.treatment_plan_id ? plansMap[item.treatment_plan_id] : null;
              const outMeta = OUTCOME_META[item._prio.normalizedOutcome] || OUTCOME_META.NOT_CALLED;
              const isHighOrMissed = item._prio.isMissed || item._prio.priorityLevel === 'HIGH';

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-2.5 transition shadow-2xs ${
                    item._prio.isMissed
                      ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
                      : isHighOrMissed || globalRank === 1
                      ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800'
                      : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        item._prio.isMissed
                          ? 'bg-rose-600 text-white'
                          : globalRank === 1 || item._prio.priorityLevel === 'HIGH'
                          ? 'bg-orange-600 text-white'
                          : 'bg-[#1C8DCD] text-white'
                      }`}>
                        #{globalRank} CALL NEXT • {item._prio.urgencyDetail}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${outMeta.pill}`}>
                        {outMeta.short}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <img
                        src={pt?.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'}
                        alt={pt?.full_name_en || 'Patient'}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onOpenPatientFile && pt?.id && onOpenPatientFile(pt.id)}
                          title="Open Patient File"
                          className="block max-w-full text-left font-extrabold text-sm text-slate-900 dark:text-white truncate hover:text-[#1C8DCD] hover:underline cursor-pointer"
                        >
                          {pt?.full_name_en || 'Patient'}
                        </button>
                        <div className="text-xs font-mono font-bold text-[#1C8DCD] dark:text-sky-300 truncate">
                          📞 {pt?.phone || 'N/A'} • {pt?.file_number || ''}
                        </div>
                      </div>
                    </div>

                    {/* Explicit Reason for Priority for Calling */}
                    <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[11px]">
                      <div className="flex items-center gap-1 font-extrabold text-[9px] uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        <Flag className="w-2.5 h-2.5" />
                        <span>Priority Reason ({item._prio.priorityLevel})</span>
                      </div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2 mt-0.5">
                        {item._prio.priorityReasonText}
                      </p>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1 font-semibold">
                      {item.reason}
                    </p>

                    {/* Caller Full Treatment Plan Due Dates Overview */}
                    {tp && (sittingsByPlanMap[tp.id]?.length > 0 || item.plan_schedule_overview?.length > 0) && (() => {
                      const sits = sittingsByPlanMap[tp.id] || item.plan_schedule_overview || [];
                      return (
                        <div className="px-2 py-1.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/70">
                          <div className="text-[9px] font-black uppercase text-sky-800 dark:text-sky-300 mb-1">
                            Plan Due Schedule ({tp.plan_number} • {sits.length} Sittings)
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {sits.slice(0, 4).map((s) => (
                              <span
                                key={s.sitting_number}
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                  s.status === 'COMPLETED'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                    : s.scheduled_date
                                      ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-sky-200 dark:border-slate-700'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                                }`}
                              >
                                S{s.sitting_number}: {s.status === 'COMPLETED' ? '✔' : s.scheduled_date ? formatDate(s.scheduled_date) : 'Unsched'}
                              </span>
                            ))}
                            {sits.length > 4 && (
                              <span className="text-[9px] font-bold text-sky-700 px-1">+{sits.length - 4} more</span>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{doc?.name || 'Doctor'}</span>
                      <span className="font-bold shrink-0">
                        {item._prio.effectiveDate ? formatDate(item._prio.effectiveDate) : ''}
                        {item._prio.effectiveTime ? ` • ${formatTime12h(item._prio.effectiveTime)}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
                    <div className="text-[10px] font-mono font-extrabold text-rose-600 dark:text-rose-400">
                      {tp && Number(tp.balance_amount || 0) > 0 ? `Bal: ${formatCurrency(tp.balance_amount)}` : 'Recall Due'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTimelineFollowUpId(item.id)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                        title="View Full Call Timeline"
                      >
                        <History className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                        <span>Timeline ({item._timeline.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenLogCallModal(item)}
                        className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shadow-2xs transition"
                      >
                        <PhoneCall className="w-3 h-3" />
                        <span>Call & Log</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RECEPTIONIST POOL ALERT STRIP WHEN UNSCHEDULED PLANS ARE LYING WITHOUT SCHEDULE */}
      {unscheduledPoolItems.length > 0 && cohortFilter !== 'UNSCHEDULED_POOL' && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200">
                Receptionist Pool Alert: {unscheduledPoolItems.length} Treatment Plan{unscheduledPoolItems.length > 1 ? 's' : ''} ({totalUnscheduledSittingsInPool} Sittings) Lying Without Schedule!
              </h4>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                Doctor assigned these Treatment Plans without specifying sitting dates. Coordinate with Doctor/Patient to assign due dates so no plan is forgotten.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCohortFilter('UNSCHEDULED_POOL')}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold shrink-0 cursor-pointer"
          >
            Open Unscheduled Pool ({unscheduledPoolItems.length})
          </button>
        </div>
      )}

      {/* =====================================================================
          4. CALLER ASSIGNMENT SCOPE, DATE-BETWEEN (DEFAULT TODAY), DENTAL/ORTHO & COHORT BAR
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
        {/* Row A: Caller Ownership Scope (My List Assigned/Appt Taken | Others | Unassigned | All) + Specialty Filter (Dental / Ortho) */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
              <Users className="w-3.5 h-3.5 text-[#1C8DCD]" />
              <span>Caller List:</span>
            </span>
            {[
              { id: 'MY_LIST', label: `👤 My Assigned & Appts Taken (${callerScopeCounts.mine})` },
              { id: 'OTHERS', label: `👥 Others (${callerScopeCounts.others})` },
              { id: 'UNASSIGNED', label: `📭 Unassigned (${callerScopeCounts.unassigned})` },
              { id: 'ALL', label: `🌐 All Callers (${callerScopeCounts.all})` }
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setCallerScope(sc.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer border ${
                  callerScope === sc.id
                    ? 'bg-[#0a2540] text-white border-[#0a2540] shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {sc.label}
              </button>
            ))}

            {/* When "Others" or "All" is selected, allow inspecting a specific Caller */}
            {callerScope === 'OTHERS' && (
              <select
                value={selectedOtherCallerId}
                onChange={(e) => setSelectedOtherCallerId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs font-extrabold text-sky-900 dark:text-sky-200 cursor-pointer"
              >
                <option value="ALL_OTHERS">All Other Callers</option>
                {callerStaffList
                  .filter((u) => u.id !== currentUser?.id)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.role === 'RECEPTIONIST' ? 'Caller' : u.role})
                    </option>
                  ))}
              </select>
            )}
          </div>

          {/* Dedicated Specialty Filter: All | Dental | Ortho */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5 text-orange-500" />
              <span>Specialty:</span>
            </span>
            {[
              { id: 'ALL', label: 'All Specialties' },
              { id: 'DENTAL', label: '🦷 Dental' },
              { id: 'ORTHO', label: '😁 Ortho' }
            ].map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSpecialtyFilter(sp.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer border ${
                  specialtyFilter === sp.id
                    ? sp.id === 'ORTHO'
                      ? 'bg-orange-600 text-white border-orange-600'
                      : sp.id === 'DENTAL'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-[#1C8DCD] text-white border-[#1C8DCD]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row B: Date-Between Search (Defaults to Today's Calls!) + Quick Date Presets */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span>Call Date Between:</span>
            </span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setCohortFilter('ALL');
                setDateFrom(e.target.value);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold cursor-pointer"
              title="From Call Date"
            />
            <span className="text-xs font-bold text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setCohortFilter('ALL');
                setDateTo(e.target.value);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold cursor-pointer"
              title="To Call Date"
            />

            <div className="flex flex-wrap items-center gap-1.5 ml-1">
              {[
                { id: 'TODAY', label: '📅 Today (Default)', active: cohortFilter === 'ALL' && dateFrom === today && dateTo === today },
                { id: 'TODAY_AND_OVERDUE', label: '🚨 Today + Overdue', active: cohortFilter === 'ALL' && !dateFrom && dateTo === today },
                { id: 'TOMORROW', label: 'Tomorrow', active: false },
                { id: 'NEXT_7_DAYS', label: 'Next 7 Days', active: false },
                { id: 'THIS_MONTH', label: 'This Month', active: false },
                { id: 'ALL_DATES', label: 'All Dates', active: cohortFilter === 'ALL' && !dateFrom && !dateTo }
              ].map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => applyDateRangePreset(pr.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer border ${
                    pr.active
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>

            {dateFrom === today && dateTo === today && dashboardStats.missedPrevDays > 0 && cohortFilter === 'ALL' && (
              <button
                type="button"
                onClick={() => applyDateRangePreset('TODAY_AND_OVERDUE')}
                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-[11px] font-black cursor-pointer"
              >
                ⚠ +{dashboardStats.missedPrevDays} Prev-Day Missed — Include
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient, CPR, phone, caller..."
                className="pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs w-56 sm:w-64"
              />
            </div>
            <button
              onClick={() => {
                setNewAssignedCallerId(currentUser?.role === 'RECEPTIONIST' ? currentUser.id : '');
                setIsNewModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Recall</span>
            </button>
          </div>
        </div>

        {/* Row C: Cohort Quick Tabs & Bulk Assign/Reassign Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'ALL', label: `Priority Queue in Range (${filteredList.length})` },
              { id: 'UNSCHEDULED_POOL', label: `📋 Unscheduled Plans Pool (${unscheduledPoolItems.length})` },
              { id: 'MISSED', label: `🚨 All Missed / Time Over (${dashboardStats.missedTotal})` },
              { id: 'CALLED_TODAY', label: `📞 Called Today (${dashboardStats.uniquePatientsCalledToday})` },
              { id: 'BOOKED', label: `✔ Booked / Resolved (${dashboardStats.statusCounts.BOOKED_APPOINTMENT})` }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCohortFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  cohortFilter === tab.id
                    ? tab.id === 'UNSCHEDULED_POOL'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-[#1C8DCD] text-white shadow-2xs'
                    : tab.id === 'UNSCHEDULED_POOL' && unscheduledPoolItems.length > 0
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {selectedFollowUpIds.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-700">
              <span className="text-xs font-black text-indigo-900 dark:text-indigo-200">
                {selectedFollowUpIds.length} Selected
              </span>
              <button
                type="button"
                onClick={() => {
                  const targets = branchFollowUpsWithPriority.filter((f) => selectedFollowUpIds.includes(f.id));
                  handleOpenAssignCallerModal(targets);
                }}
                className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Assign / Reassign Caller</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedFollowUpIds([])}
                className="text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer px-1"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          5. UNSCHEDULED PLANS POOL TABLE OR PRIORITY-SORTED FOLLOW-UPS TABLE
         ===================================================================== */}
      {cohortFilter === 'UNSCHEDULED_POOL' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-300 dark:border-amber-800 overflow-hidden shadow-xs">
          <div className="p-4 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-black uppercase">
                RECEPTIONIST & CALLER UNSCHEDULED POOL
              </span>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                {filteredPoolItems.length} Treatment Plan{filteredPoolItems.length === 1 ? '' : 's'} Lying Without Full Sitting Schedule ({totalUnscheduledSittingsInPool} Unscheduled Sittings)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Assign sitting due dates below (after confirming with Doctor or Patient) to move the plan into the active Caller Follow-Up Queue.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 uppercase text-[11px] font-black text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Patient & Contact</th>
                  <th className="py-3 px-3.5">Assigned Doctor</th>
                  <th className="py-3 px-4">Treatment Plan & Sitting Schedule Status</th>
                  <th className="py-3 px-3.5">Lying Unscheduled</th>
                  <th className="py-3 px-3.5">Plan Balance</th>
                  <th className="py-3 px-4 text-right">Receptionist / Doctor Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPoolItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-bold">
                      ✔ Zero Treatment Plans are lying unscheduled in the pool!
                    </td>
                  </tr>
                ) : (
                  filteredPoolItems.map((item) => {
                    const cleanPhone = (item.patient?.phone || '').replace(/[^0-9]/g, '');
                    const waText = encodeURIComponent(
                      `Hello ${item.patient?.full_name_en || ''}, this is Al Rabeeh Dental & Orthodontic Center calling to schedule your upcoming sittings for Treatment Plan ${item.plan.title} (${item.plan.plan_number}).`
                    );
                    return (
                      <tr key={item.plan.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => onOpenPatientFile && item.patient?.id && onOpenPatientFile(item.patient.id)}
                            title="Open Patient File"
                            className="text-left font-extrabold text-slate-900 dark:text-white hover:text-[#1C8DCD] hover:underline cursor-pointer"
                          >
                            {item.patient?.full_name_en || 'Patient'}
                          </button>
                          <div className="text-[11px] font-mono text-slate-500">
                            {item.patient?.file_number || '-'} • 📞 {item.patient?.phone || 'N/A'}
                          </div>
                        </td>
                        <td className="py-3.5 px-3.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            item.plan.specialty === 'ORTHO'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}>
                            {item.plan.specialty}
                          </span>
                          <div className="font-bold text-slate-700 dark:text-slate-300 mt-1">
                            {item.doctorName}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 max-w-md">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            <span className="font-mono text-blue-700 dark:text-blue-400 mr-1.5">{item.plan.plan_number}</span>
                            {item.plan.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 text-[10px] font-black">
                              ⚠ {item.unscheduledCount} of {item.totalSittings} Sittings Unscheduled
                            </span>
                            {item.sittingsList.slice(0, 5).map((s) => (
                              <span
                                key={s.id}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  s.status === 'COMPLETED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : s.scheduled_date
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                S{s.sitting_number}: {s.status === 'COMPLETED' ? '✔' : s.scheduled_date ? formatDate(s.scheduled_date) : 'No Date'}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-3.5 font-mono font-bold text-amber-800 dark:text-amber-300">
                          {item.daysWaiting === 0 ? 'Assigned Today' : `${item.daysWaiting} day(s) in pool`}
                        </td>
                        <td className="py-3.5 px-3.5 font-mono font-black text-rose-600 dark:text-rose-400">
                          {formatCurrency(item.plan.balance_amount)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenPoolScheduleModal(item)}
                              className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Assign Sitting Dates</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('case_files')}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                            >
                              Case File
                            </button>
                            {cleanPhone && (
                              <a
                                href={`https://wa.me/${cleanPhone}?text=${waText}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                              >
                                WA
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead
              style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
              className="uppercase text-[11px] font-bold"
            >
              <tr>
                <th className="py-3 px-3 w-9">
                  <input
                    type="checkbox"
                    checked={filteredList.length > 0 && filteredList.every((row) => selectedFollowUpIds.includes(row.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedFollowUpIds(filteredList.map((r) => r.id));
                      } else {
                        setSelectedFollowUpIds([]);
                      }
                    }}
                    className="rounded cursor-pointer"
                    title="Select all visible rows to assign/reassign Caller"
                  />
                </th>
                <th className="py-3 px-3.5">Priority & Reason</th>
                <th className="py-3 px-4">Patient & File</th>
                <th className="py-3 px-3.5">Assigned Caller</th>
                <th className="py-3 px-3.5">Specialty & Doctor</th>
                <th className="py-3 px-4">Follow-Up Reason & Latest Notes</th>
                <th className="py-3 px-4">Next Call Date & Time</th>
                <th className="py-3 px-3.5">Balance</th>
                <th className="py-3 px-3.5">Call Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-500 space-y-2.5">
                    <div className="font-bold text-slate-700 dark:text-slate-300">
                      No follow-up calls match the selected Date Range / Caller Scope filter.
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {(dateFrom || dateTo) && (
                        <button
                          type="button"
                          onClick={() => applyDateRangePreset('ALL_DATES')}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Show All Dates
                        </button>
                      )}
                      {callerScope === 'MY_LIST' && callerScopeCounts.unassigned > 0 && (
                        <button
                          type="button"
                          onClick={() => setCallerScope('UNASSIGNED')}
                          className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-xs font-extrabold text-amber-900 cursor-pointer"
                        >
                          View Unassigned Calls ({callerScopeCounts.unassigned})
                        </button>
                      )}
                      {callerScope === 'MY_LIST' && callerScopeCounts.others > 0 && (
                        <button
                          type="button"
                          onClick={() => setCallerScope('OTHERS')}
                          className="px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-xs font-extrabold text-sky-900 cursor-pointer"
                        >
                          View Others' Calls ({callerScopeCounts.others})
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredList.map((f, index) => {
                  const pt = patientsMap[f.patient_id];
                  const doc = doctorsMap[f.doctor_id];
                  const tp = f.treatment_plan_id ? plansMap[f.treatment_plan_id] : null;
                  const prio = f._prio;
                  const timeline = f._timeline;
                  const callerInfo = f._caller;
                  const isChecked = selectedFollowUpIds.includes(f.id);
                  const outMeta = OUTCOME_META[prio.normalizedOutcome] || OUTCOME_META.NOT_CALLED;
                  const cleanPhone = (pt?.phone || '').replace(/[^0-9]/g, '');
                  const waText = encodeURIComponent(
                    `Hello ${pt?.full_name_en || ''}, this is Al Rabeeh Dental & Orthodontic Center reminding you of your upcoming appointment: ${f.reason}${prio.effectiveDate ? ` on ${formatDate(prio.effectiveDate)}` : ''}.`
                  );

                  return (
                    <tr
                      key={f.id}
                      className={`transition ${
                        prio.isMissed
                          ? 'bg-rose-50/40 dark:bg-rose-950/15 hover:bg-rose-50/80 dark:hover:bg-rose-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Row Select Checkbox */}
                      <td className="py-3.5 px-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFollowUpIds((prev) => [...prev, f.id]);
                            } else {
                              setSelectedFollowUpIds((prev) => prev.filter((id) => id !== f.id));
                            }
                          }}
                          className="rounded cursor-pointer"
                        />
                      </td>

                      {/* Priority & Priority Reason Column */}
                      <td className="py-3.5 px-3.5 max-w-[230px]">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border whitespace-nowrap ${prio.badgeClass}`}>
                            {!prio.isResolved ? `#${index + 1} ` : ''}{prio.badgeLabel}
                          </span>
                          <span className={`text-[10px] font-extrabold ${
                            prio.isMissed ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'
                          }`}>
                            {prio.urgencyDetail}
                          </span>
                          <span className="text-[10px] text-orange-700 dark:text-orange-300 font-semibold line-clamp-2">
                            ⚑ {prio.priorityReasonText}
                          </span>
                        </div>
                      </td>

                      {/* Patient & File */}
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenPatientFile && pt?.id && onOpenPatientFile(pt.id)}
                          title="Open Patient File"
                          className="text-left font-extrabold text-slate-900 dark:text-white hover:text-[#1C8DCD] hover:underline cursor-pointer"
                        >
                          {pt?.full_name_en || 'Patient'}
                        </button>
                        <div className="text-[11px] text-slate-500">{pt?.file_number} • {pt?.phone}</div>
                      </td>

                      {/* Assigned Caller + Assign / Reassign Action */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                            callerInfo.callerId
                              ? callerInfo.callerId === currentUser?.id
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                          }`}>
                            {callerInfo.callerName}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-bold text-slate-400 uppercase">
                              {callerInfo.badgeText}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenAssignCallerModal([f])}
                              className="text-[10px] font-extrabold text-[#1C8DCD] hover:underline cursor-pointer"
                            >
                              {callerInfo.callerId ? 'Reassign' : 'Assign'}
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Specialty & Doctor */}
                      <td className="py-3.5 px-3.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          f.specialty === 'ORTHO'
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                            : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                        }`}>
                          {f.specialty || 'DENTAL'}
                        </span>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{doc?.name || '-'}</div>
                      </td>

                      {/* Reason, Full Plan Due Schedule & Notes */}
                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{f.reason}</div>
                        {tp && (sittingsByPlanMap[tp.id]?.length > 0 || f.plan_schedule_overview?.length > 0) && (() => {
                          const planSits = sittingsByPlanMap[tp.id] || f.plan_schedule_overview || [];
                          return (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                                {tp.plan_number}:
                              </span>
                              {planSits.map((s) => (
                                <span
                                  key={s.sitting_number}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                    s.status === 'COMPLETED'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                      : s.scheduled_date
                                        ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                                        : 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                                  }`}
                                >
                                  S{s.sitting_number}: {s.status === 'COMPLETED' ? '✔ Done' : s.scheduled_date ? formatDate(s.scheduled_date) : 'Unsched'}
                                </span>
                              ))}
                            </div>
                          );
                        })()}
                        {f.doctor_notes && (
                          <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5 truncate">🩺 Dr: {f.doctor_notes}</div>
                        )}
                        {f.reception_notes && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">📞 Rec: {f.reception_notes}</div>
                        )}
                        {timeline.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setTimelineFollowUpId(f.id)}
                            className="text-[10px] font-extrabold text-[#1C8DCD] dark:text-sky-400 hover:underline mt-0.5 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            <span>
                              {timeline.length} Call Attempt{timeline.length === 1 ? '' : 's'}
                              {timeline[0]?.called_at ? ` • Last: ${formatDateTime(timeline[0].called_at)}` : ''}
                            </span>
                          </button>
                        )}
                      </td>

                      {/* Next Call Date & Time */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 ${
                            prio.isMissed
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              : prio.effectiveDate === today
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                          }`}>
                            <span>{prio.isMissed ? '⚠️ ' : ''}{prio.effectiveDate ? formatDate(prio.effectiveDate) : '—'}</span>
                          </span>
                          {prio.effectiveTime && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                              prio.isTimeOverToday
                                ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                                : 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800'
                            }`}>
                              <Clock className="w-2.5 h-2.5" />
                              <span>Call at {formatTime12h(prio.effectiveTime)}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Plan Balance */}
                      <td className="py-3.5 px-3.5 font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        {tp ? formatCurrency(tp.balance_amount) : '-'}
                      </td>

                      {/* Call Outcome Badge */}
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${outMeta.pill}`}>
                          {outMeta.short}
                        </span>
                      </td>

                      {/* Actions: Timeline + Log Call + Book Slot + WA */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTimelineFollowUpId(f.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 border border-indigo-200 dark:border-indigo-800 font-extrabold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1 cursor-pointer transition"
                            title="View Full Call History Timeline"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Timeline ({timeline.length})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenLogCallModal(f)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#1C8DCD] hover:bg-[#1676ad] text-white font-bold inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            <span>Log Call</span>
                          </button>

                          {!prio.isResolved && (
                            <button
                              type="button"
                              onClick={() => {
                                setBookingFollowUp(f);
                                setBookDate(prio.effectiveDate >= today ? prio.effectiveDate : today);
                                setBookDoctorId(f.doctor_id || doctors[0]?.id || '');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer transition"
                            >
                              Book Slot
                            </button>
                          )}

                          {cleanPhone && (
                            <a
                              href={`https://wa.me/${cleanPhone}?text=${waText}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                            >
                              WA
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* =====================================================================
          DEDICATED CALL TIMELINE POPUP MODAL (WHEN CLICKING "TIMELINE" BUTTON)
         ===================================================================== */}
      {activeTimelineRecord && (() => {
        const pt = patientsMap[activeTimelineRecord.patient_id];
        const doc = doctorsMap[activeTimelineRecord.doctor_id];
        const tp = activeTimelineRecord.treatment_plan_id ? plansMap[activeTimelineRecord.treatment_plan_id] : null;
        const prio = activeTimelineRecord._prio;
        const timeline = activeTimelineRecord._timeline;
        const outMeta = OUTCOME_META[prio.normalizedOutcome] || OUTCOME_META.NOT_CALLED;

        return (
          <div
            onClick={() => setTimelineFollowUpId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] flex flex-col"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <img
                    src={pt?.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80'}
                    alt={pt?.full_name_en || 'Patient'}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                        Call Timeline —{' '}
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenPatientFile && pt?.id) {
                              setTimelineFollowUpId(null);
                              onOpenPatientFile(pt.id);
                            }
                          }}
                          title="Open Patient File"
                          className="hover:text-[#1C8DCD] hover:underline cursor-pointer"
                        >
                          {pt?.full_name_en || 'Patient'}
                        </button>
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${outMeta.pill}`}>
                        {outMeta.short}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      File: {pt?.file_number || '-'} • 📞 {pt?.phone || 'N/A'} • Dr: {doc?.name || '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTimelineFollowUpId(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Recall Context, Priority Reason & Next Scheduled Callback Banner */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {activeTimelineRecord.reason}
                </div>
                <div className="text-[11px] font-bold text-orange-700 dark:text-orange-300">
                  ⚑ Priority ({prio.priorityLevel}): {prio.priorityReasonText}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#1C8DCD] dark:text-sky-300 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      Next Scheduled Call:{' '}
                      {prio.effectiveDate ? formatDate(prio.effectiveDate) : 'None'}
                      {prio.effectiveTime ? ` at ${formatTime12h(prio.effectiveTime)}` : ''}
                    </span>
                  </span>
                  {tp && (
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                      Plan Balance: {formatCurrency(tp.balance_amount)}
                    </span>
                  )}
                </div>
                {tp && (sittingsByPlanMap[tp.id]?.length > 0 || activeTimelineRecord.plan_schedule_overview?.length > 0) && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-black uppercase text-slate-500 mb-1">
                      Full Treatment Plan Due Dates ({tp.plan_number} — {tp.title})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(sittingsByPlanMap[tp.id] || activeTimelineRecord.plan_schedule_overview || []).map((s) => (
                        <span
                          key={s.sitting_number}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold ${
                            s.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.scheduled_date
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          Sitting {s.sitting_number}: {s.status === 'COMPLETED' ? '✔ Completed' : s.scheduled_date ? formatDate(s.scheduled_date) : 'Unscheduled'}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Vertical Call Attempts Timeline */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-3">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Recorded Call Attempts ({timeline.length})</span>
                  <span>Newest First</span>
                </div>

                <div className="relative pl-5 border-l-2 border-[#1C8DCD]/35 space-y-3.5 ml-2">
                  {timeline.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                      No calls have been logged for this recall item yet. Click <strong>"+ Log Call Now"</strong> below to record your first call attempt.
                    </div>
                  ) : (
                    timeline.map((entry, idx) => {
                      const attemptNum = timeline.length - idx;
                      const entryMeta = OUTCOME_META[entry.outcome] || {
                        short: String(entry.outcome || 'CALLED').replace(/_/g, ' '),
                        pill: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800'
                      };
                      return (
                        <div key={entry.id || idx} className="relative">
                          <span
                            className={`absolute -left-[27px] top-2 w-3.5 h-3.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${
                              idx === 0 ? 'bg-[#1C8DCD]' : 'bg-slate-400'
                            }`}
                          />
                          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10px] font-black">
                                  Call #{attemptNum}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${entryMeta.pill}`}>
                                  {entryMeta.short}
                                </span>
                              </div>
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                {entry.called_at ? formatDateTime(entry.called_at) : ''}
                              </span>
                            </div>

                            {entry.priority_reason && (
                              <div className="text-[10px] font-bold text-orange-700 dark:text-orange-300">
                                ⚑ Priority ({entry.priority_level || 'NORMAL'}): {entry.priority_reason}
                              </div>
                            )}

                            {entry.notes && (
                              <p className="text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900/70 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
                                "{entry.notes}"
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                              <span className="text-slate-500 dark:text-slate-400">
                                Logged by: <strong className="text-slate-700 dark:text-slate-200">{entry.called_by || 'Reception'}</strong>
                              </span>
                              {entry.next_call_date && (
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800">
                                  Next Call Set: {formatDate(entry.next_call_date)}
                                  {entry.next_call_time ? ` at ${formatTime12h(entry.next_call_time)}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Initial Recall Created Milestone */}
                  <div className="relative">
                    <span className="absolute -left-[27px] top-2 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-slate-900" />
                    <div className="p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/60 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                          Recall Entry Created
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {activeTimelineRecord.created_at
                            ? formatDateTime(activeTimelineRecord.created_at)
                            : activeTimelineRecord.due_date
                            ? formatDate(activeTimelineRecord.due_date)
                            : ''}
                        </span>
                      </div>
                      {activeTimelineRecord.doctor_notes && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          🩺 Doctor Instruction: {activeTimelineRecord.doctor_notes}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setTimelineFollowUpId(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Close
                </button>
                <div className="flex items-center gap-2">
                  {!prio.isResolved && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeTimelineRecord;
                        setTimelineFollowUpId(null);
                        setBookingFollowUp(target);
                        setBookDate(prio.effectiveDate >= today ? prio.effectiveDate : today);
                        setBookDoctorId(target.doctor_id || doctors[0]?.id || '');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Book Chair Slot
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeTimelineRecord;
                      setTimelineFollowUpId(null);
                      handleOpenLogCallModal(target);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>+ Log Call Now</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Log Call Outcome Modal (Wide + Priority Level, Priority Reason, Next Call Date & Time) */}
      {editingFollowUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 sm:p-7 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-[#1C8DCD]" />
                  <span>Log Patient Recall Outcome</span>
                </h3>
                {patientsMap[editingFollowUp.patient_id] && (
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                    {patientsMap[editingFollowUp.patient_id].full_name_en} • {patientsMap[editingFollowUp.patient_id].phone}
                  </p>
                )}
              </div>
              <button onClick={() => setEditingFollowUp(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCallOutcome} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Call Outcome</label>
                  <select
                    value={callOutcome}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setCallOutcome(nextVal);
                      if (CALLBACK_REQUIRED_OUTCOMES.includes(nextVal) && (!nextCallDate || !nextCallTime)) {
                        const dt = getLocalDateTimePlusMinutes(30);
                        setNextCallDate(dt.date);
                        setNextCallTime(dt.time);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="NO_ANSWER_1">No Answer 1</option>
                    <option value="NO_ANSWER_2">No Answer 2</option>
                    <option value="BUSY_LINE">Busy / Line Engaged</option>
                    <option value="REMIND_LATER">Remind Later / Call Back</option>
                    <option value="WHATSAPP_SENT">WhatsApp Reminder Sent</option>
                    <option value="CONFIRMED_COMING">Confirmed Coming</option>
                    <option value="BOOKED_APPOINTMENT">Appointment Slot Booked</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Call Priority Level</label>
                  <select
                    value={callPriorityLevel}
                    onChange={(e) => setCallPriorityLevel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="HIGH">🔴 High / Urgent Priority</option>
                    <option value="NORMAL">🔵 Normal Priority</option>
                    <option value="LOW">⚪ Low Priority</option>
                  </select>
                </div>
              </div>

              {/* Reason for Priority for Calling */}
              {callOutcome !== 'BOOKED_APPOINTMENT' && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-bold uppercase text-slate-500 whitespace-nowrap">
                      Reason for Priority for Calling
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setCallPriorityReason(e.target.value);
                      }}
                      className="max-w-[230px] truncate text-[11px] font-bold px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 cursor-pointer"
                    >
                      <option value="">Quick Priority Presets...</option>
                      {PRIORITY_REASON_PRESETS.map((pr) => (
                        <option key={pr} value={pr}>{pr}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={callPriorityReason}
                    onChange={(e) => setCallPriorityReason(e.target.value)}
                    placeholder="e.g. Pending balance BD 110.000 / Urgent RCT Sitting 4 confirmation..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {/* Next Date of Call & Time to Call Section */}
              {callOutcome !== 'BOOKED_APPOINTMENT' && (
                <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-slate-800/70 border border-sky-200/80 dark:border-slate-700 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1C8DCD] dark:text-sky-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Schedule Next Call Date & Time {isCallbackRequired ? '*' : '(Optional)'}</span>
                    </span>
                    {!isCallbackRequired && (nextCallDate || nextCallTime) && (
                      <button
                        type="button"
                        onClick={() => applyCallbackPreset('CLEAR')}
                        className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Clear Callback
                      </button>
                    )}
                  </div>

                  {/* 1-Click Quick Callback Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: '+30M', label: '+30 Mins' },
                      { id: '+1H', label: '+1 Hour' },
                      { id: '+2H', label: '+2 Hours' },
                      { id: 'TOMORROW_AM', label: 'Tomorrow 10 AM' },
                      { id: 'TOMORROW_PM', label: 'Tomorrow 5 PM' },
                      { id: '+3D', label: '+3 Days' }
                    ].map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyCallbackPreset(p.id)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-[#1C8DCD] text-slate-700 dark:text-slate-200 hover:text-white border border-slate-200 dark:border-slate-700 text-[10px] font-extrabold transition cursor-pointer shadow-2xs"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                        Next Date of Call {isCallbackRequired ? '*' : ''}
                      </label>
                      <input
                        type="date"
                        required={isCallbackRequired}
                        value={nextCallDate}
                        onChange={(e) => setNextCallDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                        Time to Call {nextCallTime ? `(${formatTime12h(nextCallTime)})` : ''} {isCallbackRequired ? '*' : ''}
                      </label>
                      <input
                        type="time"
                        required={isCallbackRequired}
                        value={nextCallTime}
                        onChange={(e) => setNextCallTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Reception Follow-up Notes</label>
                <textarea
                  rows={3}
                  value={receptionNotes}
                  onChange={(e) => setReceptionNotes(e.target.value)}
                  placeholder="e.g. Did not pick up — will call back after 30 mins..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setEditingFollowUp(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold shadow-xs cursor-pointer">Save Call Log</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Book Sitting onto Calendar Modal */}
      {bookingFollowUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Schedule Next Sitting on Calendar</h3>
              <button onClick={() => setBookingFollowUp(null)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleBookSittingSlot} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Doctor</label>
                <select
                  value={bookDoctorId}
                  onChange={(e) => setBookDoctorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Date</label>
                  <input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Time Slot</label>
                  <select value={bookTime} onChange={(e) => setBookTime(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    {timeSlots.map((t) => {
                      const selDoc = doctors.find((d) => d.id === bookDoctorId);
                      const blk = getDoctorSlotBlockStatus(selDoc, bookDate, t, settings);
                      return (
                        <option key={t} value={t} disabled={blk.blocked}>
                          {t} ({formatTime12h(t)}) {blk.blocked ? `🔒 ${blk.shortLabel}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBookingFollowUp(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer">Confirm Chair Booking</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Recall Modal (Wide max-w-4xl + Clean Non-Wrapping Priority Reason Layout) */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full p-6 sm:p-8 space-y-5 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                  Create Patient Follow-Up Reminder
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Schedule a prioritized patient recall with exact call date, time, and clinical instructions
                </p>
              </div>
              <button onClick={() => setIsNewModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateManualFollowUp} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 min-w-0">
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Patient *</label>
                  <SearchablePatientSelect patients={patients} selectedPatientId={newPatientId} onSelect={setNewPatientId} />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Attending Doctor</label>
                  <select
                    value={newDoctorId}
                    onChange={(e) => setNewDoctorId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Specialty</label>
                  <select value={newSpecialty} onChange={(e) => setNewSpecialty(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    <option value="DENTAL">Dental / RCT</option>
                    <option value="ORTHO">Orthodontics</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Call Date *</label>
                  <input type="date" required value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Time to Call *</label>
                  <input type="time" required value={newDueTime} onChange={(e) => setNewDueTime(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Assign Caller</label>
                  <select
                    value={newAssignedCallerId}
                    onChange={(e) => setNewAssignedCallerId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="">Unassigned / Auto</option>
                    {callerStaffList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role === 'RECEPTIONIST' ? 'Caller' : u.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Priority Level</label>
                  <select
                    value={newPriorityLevel}
                    onChange={(e) => setNewPriorityLevel(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="HIGH">🔴 High Priority</option>
                    <option value="NORMAL">🔵 Normal Priority</option>
                    <option value="LOW">⚪ Low Priority</option>
                  </select>
                </div>
                <div className="md:col-span-8 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold uppercase text-slate-500 whitespace-nowrap">
                      Priority Reason for Calling *
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setNewPriorityReason(e.target.value);
                      }}
                      className="max-w-[220px] truncate text-[11px] font-bold px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 cursor-pointer"
                    >
                      <option value="">Quick Presets...</option>
                      {PRIORITY_REASON_PRESETS.map((pr) => (
                        <option key={pr} value={pr}>{pr}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    value={newPriorityReason}
                    onChange={(e) => setNewPriorityReason(e.target.value)}
                    placeholder="Why is this call prioritized?"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Clinical / Sitting Details *</label>
                <input type="text" required value={newReason} onChange={(e) => setNewReason(e.target.value)} placeholder="e.g. RCT Sitting 3 Check / Ortho Wire Review" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setIsNewModalOpen(false)} className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer shadow-xs">Save Follow-Up</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEPTIONIST POOL MODAL: ASSIGN SITTING DATES TO UNSCHEDULED TREATMENT PLAN */}
      {schedulingPoolItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black uppercase">
                  UNSCHEDULED PLANS POOL — ASSIGN DUE DATES
                </span>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white mt-1">
                  {schedulingPoolItem.plan.plan_number}: {schedulingPoolItem.plan.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Patient: {schedulingPoolItem.patient?.full_name_en || 'Patient'} ({schedulingPoolItem.patient?.phone || '-'}) • Doctor: {schedulingPoolItem.doctorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSchedulingPoolItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePoolSchedule} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  Quick Auto-Fill Sitting Schedule:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={poolAutoStart}
                    onChange={(e) => setPoolAutoStart(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                  />
                  <select
                    value={poolAutoInterval}
                    onChange={(e) => setPoolAutoInterval(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value={3}>Every 3 Days</option>
                    <option value={7}>Every 7 Days (Weekly)</option>
                    <option value={14}>Every 14 Days</option>
                    <option value={21}>Every 21 Days</option>
                    <option value={28}>Every 28 Days (Monthly Ortho)</option>
                    <option value={30}>Every 30 Days</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setPoolSittingDates(
                        generateAutoSittingDates(poolAutoStart, poolStageTitles.length, poolAutoInterval)
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-xs font-extrabold cursor-pointer"
                  >
                    ⚡ Auto-Fill All Dates
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {poolStageTitles.map((title, idx) => {
                  const existingSit = schedulingPoolItem.sittingsList.find((s) => s.sitting_number === idx + 1);
                  const isDone = existingSit?.status === 'COMPLETED';
                  const dVal = poolSittingDates[idx] || '';
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                    >
                      <div className="sm:col-span-1 text-xs font-black text-slate-500">#{idx + 1}</div>
                      <div className="sm:col-span-7 text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {title}
                      </div>
                      <div className="sm:col-span-4 flex items-center gap-2">
                        <input
                          type="date"
                          disabled={isDone}
                          value={dVal}
                          onChange={(e) => {
                            const next = [...poolSittingDates];
                            next[idx] = e.target.value;
                            setPoolSittingDates(next);
                          }}
                          className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold ${
                            dVal
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                        />
                        {isDone && <span className="text-[10px] font-black text-emerald-600">DONE</span>}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {poolSittingDates.filter((d) => d && String(d).trim()).length} / {poolStageTitles.length} Sittings Scheduled
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSchedulingPoolItem(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save Sitting Schedule & Push to Caller Queue
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN / REASSIGN CUSTOMER TO CALLER MODAL (SINGLE OR BULK) */}
      {assignModalTargets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase">
                  CALLER ASSIGNMENT & HANDOVER
                </span>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white mt-1">
                  Assign / Reassign Customer to Caller
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {assignModalTargets.length === 1
                    ? `${patientsMap[assignModalTargets[0].patient_id]?.full_name_en || 'Customer'} (${patientsMap[assignModalTargets[0].patient_id]?.file_number || ''})`
                    : `${assignModalTargets.length} Selected Follow-Up Calls`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalTargets(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCallerAssignment} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1.5">
                  Select Target Caller / Receptionist *
                </label>
                <select
                  value={assignCallerUserId}
                  onChange={(e) => setAssignCallerUserId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                >
                  <option value="">-- Unassigned (Move to Open Pool) --</option>
                  {callerStaffList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.role === 'RECEPTIONIST' ? 'Caller / Receptionist' : u.role})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignApplyAllPatientRecalls}
                  onChange={(e) => setAssignApplyAllPatientRecalls(e.target.checked)}
                  className="rounded mt-0.5 text-[#1C8DCD]"
                />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Set as Default Assigned Caller for this Customer (updates all pending follow-up sittings for this patient)
                </span>
              </label>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1.5">
                  Assignment / Handover Note (Recorded in Audit Log)
                </label>
                <input
                  type="text"
                  value={assignReasonNote}
                  onChange={(e) => setAssignReasonNote(e.target.value)}
                  placeholder="e.g. Shift handover / Assigned Arabic-speaking caller..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAssignModalTargets(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold cursor-pointer flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Save Caller Assignment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
