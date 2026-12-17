import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp, resolveDoctorRecordForUser } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import SearchablePatientSelect from '../common/SearchablePatientSelect';
import Dental3DOdontogramChart from './Dental3DOdontogramChart';
import VitalsAndAttachmentsManager from '../vitals/VitalsAndAttachmentsManager';
import PatientClinicalSidebar from '../common/PatientClinicalSidebar';
import SplitPaymentLinesEditor from '../billing/SplitPaymentLinesEditor';
import OfficialA5ReceiptModal from '../billing/OfficialA5ReceiptModal';
import TreatmentPaymentPlanModal from '../billing/TreatmentPaymentPlanModal';
import { computePaymentPlanProgress } from '../../utils/paymentPlanUtils';
import {
  createDefaultSplitLine,
  computePlanFinancialSummary,
  recalculateAndPersistPlanFinancials,
  buildValidatedPaymentSplits,
  formatReceiptMethodLabel
} from '../../utils/paymentReconciliationUtils';
import {
  getTreatmentPlanCatalog,
  addDaysToIsoDate,
  generateAutoSittingDates,
  syncPlanSittingsAndFollowUps,
  computeUnscheduledPlanItems,
  orderPlanSittingsChronologically,
  previewInsertedSittingPosition,
  validateSittingCompletionOrder,
  resequencePlanSittingsAndSync
} from '../../utils/treatmentPlanScheduleUtils';
import {
  DepartmentBadge,
  GenderBadge,
  resolvePersonGender,
  buildPatientDepartmentMap
} from '../common/ClinicalIdentityBadges';
import {
  Stethoscope,
  Plus,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Wallet,
  PhoneCall,
  Edit3,
  Trash2,
  X,
  Check,
  Sparkles,
  Calendar,
  AlertCircle,
  AlertTriangle,
  Search,
  ChevronRight,
  ShieldCheck,
  PlusCircle,
  Lock,
  Unlock,
  History,
  Upload,
  Activity,
  ExternalLink,
  ArrowLeft,
  Power,
  Ban
} from 'lucide-react';

// Adult FDI 32-Tooth Quadrants
const FDI_UPPER_RIGHT = ['18', '17', '16', '15', '14', '13', '12', '11'];
const FDI_UPPER_LEFT = ['21', '22', '23', '24', '25', '26', '27', '28'];
const FDI_LOWER_RIGHT = ['48', '47', '46', '45', '44', '43', '42', '41'];
const FDI_LOWER_LEFT = ['31', '32', '33', '34', '35', '36', '37', '38'];

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

// Clinical Multi-Sitting Protocol Presets (Dental RCT, Implant, Crown & Ortho Braces/Aligners)
const MULTI_SITTING_TEMPLATES = [
  {
    id: 'tpl-rct-3',
    label: '🦷 Root Canal Treatment (3 Sittings)',
    specialty: 'DENTAL',
    sittings: 3,
    defaultFee: 95.000,
    stages: [
      'Sitting 1: Access Opening, Pulp Extirpation & Working Length',
      'Sitting 2: Rotary Biomechanical Preparation (BMP) & Intracanal Dressing',
      'Sitting 3: Master Cone Verification & Final Obturation'
    ]
  },
  {
    id: 'tpl-rct-4',
    label: '🦷 Molar Root Canal + Core Build-Up (4 Sittings)',
    specialty: 'DENTAL',
    sittings: 4,
    defaultFee: 135.000,
    stages: [
      'Sitting 1: Access Cavity, 4-Canal Localization & Working Length',
      'Sitting 2: Rotary Biomechanical Preparation (BMP) & Ca(OH)2 Medicament',
      'Sitting 3: Master Cone Radiograph & Bioceramic Obturation',
      'Sitting 4: Post-Endodontic Composite Core Build-Up & Crown Prep'
    ]
  },
  {
    id: 'tpl-implant-3',
    label: '🔩 Titanium Dental Implant + Zirconia Crown (3 Sittings)',
    specialty: 'DENTAL',
    sittings: 3,
    defaultFee: 380.000,
    stages: [
      'Sitting 1: Surgical Implant Fixture Placement & Primary Stability Check',
      'Sitting 2: Osseointegration Check, Healing Collar & 3D Digital Scan',
      'Sitting 3: Custom Abutment Torque & Final Zirconia Crown Delivery'
    ]
  },
  {
    id: 'tpl-crown-2',
    label: '👑 Zirconia / Porcelain Crown or Bridge (2 Sittings)',
    specialty: 'DENTAL',
    sittings: 2,
    defaultFee: 110.000,
    stages: [
      'Sitting 1: Tooth Preparation, Shade Selection, Impression & Temp Crown',
      'Sitting 2: Crown Fit/Occlusion Trial & Permanent Resin Cementation'
    ]
  },
  {
    id: 'tpl-ortho-12',
    label: '😁 Fixed Metal Braces — Full Arch (12 Sittings)',
    specialty: 'ORTHO',
    sittings: 12,
    defaultFee: 650.000,
    stages: [
      'Sitting 1: Upper & Lower Bracket Bonding + 0.012 NiTi Initial Archwire',
      'Sitting 2: Leveling & Alignment — 0.014 NiTi Wire Progression',
      'Sitting 3: Alignment Review — 0.016 x 0.022 NiTi Wire',
      'Sitting 4: Working Archwire — 0.017 x 0.025 SS & Lacebacks',
      'Sitting 5: Space Closure & Elastomeric Power Chain',
      'Sitting 6: Intermaxillary Elastics & Bite Relationship Correction',
      'Sitting 7: Midline & Arch Coordination Check',
      'Sitting 8: Root Parallelism Check & Bracket Repositioning',
      'Sitting 9: Finishing & Torque Expression Sitting',
      'Sitting 10: Settling Elastics & Occlusal Intercuspation',
      'Sitting 11: Debonding, Enamel Polishing & Retainer Impression',
      'Sitting 12: Final Retainer Delivery & Stability Review'
    ]
  },
  {
    id: 'tpl-ortho-aligner-10',
    label: '✨ Clear Invisible Aligners / Ceramic Ortho (10 Sittings)',
    specialty: 'ORTHO',
    sittings: 10,
    defaultFee: 950.000,
    stages: Array.from({ length: 10 }, (_, i) =>
      i === 0
        ? 'Sitting 1: Enamel Attachments, IPR & Aligner Trays #1–#3 Delivery'
        : i === 9
          ? 'Sitting 10: Refinement Check, Attachment Removal & Vivera Retainers'
          : `Sitting ${i + 1}: Aligner Tracking Audit & Next Tray Batch Delivery`
    )
  }
];

// Evaluate exact Lock & Delete Eligibility for any Sitting
export function evaluateSittingLock(sit, plan, allCollections = []) {
  if (!sit) {
    return {
      isBilled: false,
      isConfirmed: false,
      isExpired24h: false,
      isAdminUnlocked: false,
      isLockedForDoctor: false,
      canDoctorDelete: false,
      lockBadgeText: '',
      lockDetailReason: '',
      remainingWindowText: ''
    };
  }

  const directCol = allCollections.find((c) => c.sitting_id === sit.id);
  const inferredPaidCompleted =
    sit.status === 'COMPLETED' &&
    Number(plan?.paid_amount || 0) > 0 &&
    sit.sitting_number <= Number(plan?.completed_sittings || 0);

  const isBilled = Boolean(sit.is_billed || directCol || inferredPaidCompleted);
  const isConfirmed = Boolean(sit.process_confirmed || sit.status === 'COMPLETED');

  // 24h auto-lock anchor: starts once doctor adds an extra sitting, logs clinical notes/in-progress, or confirms
  const anchorIso =
    sit.confirmed_at ||
    sit.clinical_logged_at ||
    sit.added_by_doctor_at ||
    (sit.status !== 'PENDING' && sit.doctor_clinical_notes ? sit.updated_at : null);

  let isExpired24h = false;
  let remainingWindowText = '';
  if (anchorIso) {
    const elapsedMs = Date.now() - new Date(anchorIso).getTime();
    if (elapsedMs >= TWENTY_FOUR_HOURS_MS) {
      isExpired24h = true;
    } else if (elapsedMs >= 0) {
      const remMs = TWENTY_FOUR_HOURS_MS - elapsedMs;
      const remH = Math.floor(remMs / 3600000);
      const remM = Math.floor((remMs % 3600000) / 60000);
      remainingWindowText = `${remH}h ${remM}m left before 24h auto-lock`;
    }
  }

  const isAdminUnlocked = Boolean(
    sit.admin_unlocked_for_doctor &&
    (!sit.unlocked_until || new Date(sit.unlocked_until).getTime() > Date.now())
  );

  const rawLocked = isBilled || isConfirmed || isExpired24h;
  const isLockedForDoctor = rawLocked && !isAdminUnlocked;

  // Doctor can delete sitting ONLY before billing, before confirming/completing, and within 24h
  const canDoctorDelete = !isBilled && !isConfirmed && !isExpired24h;

  let lockBadgeText = '';
  let lockDetailReason = '';
  if (isAdminUnlocked) {
    lockBadgeText = 'Unlocked by Admin for Doctor';
    lockDetailReason = `Admin (${sit.unlocked_by_name || 'Admin'}) unlocked this sitting for Doctor changes${sit.unlock_reason ? ` — Reason: ${sit.unlock_reason}` : ''}.`;
  } else if (isBilled) {
    lockBadgeText = 'Locked • Completed & Billed';
    lockDetailReason = `This sitting is completed with billing${sit.billed_receipt_no ? ` (${sit.billed_receipt_no})` : ''}. No edits or deletions are permitted. Only Admin can override or open it for Doctor changes.`;
  } else if (isConfirmed && isExpired24h) {
    lockBadgeText = 'Locked • Confirmed & >24h';
    lockDetailReason = 'Procedure was confirmed and the 24-hour window has elapsed. Only Admin can change or open it for Doctor edits.';
  } else if (isConfirmed) {
    lockBadgeText = 'Locked • Procedure Confirmed';
    lockDetailReason = 'Procedure completion has been confirmed. Only Admin can modify or open it for Doctor changes.';
  } else if (isExpired24h) {
    lockBadgeText = 'Locked • 24h Window Expired';
    lockDetailReason = 'More than 24 hours have passed since this sitting entry was recorded. Automatically locked — only Admin can unlock.';
  }

  return {
    isBilled,
    isConfirmed,
    isExpired24h,
    rawLocked,
    isAdminUnlocked,
    isLockedForDoctor,
    canDoctorDelete,
    lockBadgeText,
    lockDetailReason,
    remainingWindowText
  };
}

export default function DentalOrthoCaseManager({
  initialPatientId = null,
  onOpenPatientFile = null,
  onClearInitialPatient = null
}) {
  const {
    currentUser,
    activeBranchId,
    activeBranch,
    branches,
    isSuperAdmin,
    settings,
    formatCurrency,
    formatDate,
    formatDateTime,
    generateDocumentCode,
    recordAuditEvent,
    setActiveTab,
    showToast,
    showConfirmPopup,
    showPromptPopup
  } = useApp();

  // Admin privileges: SUPER_ADMIN or BRANCH_ADMIN
  const isAdminUser =
    isSuperAdmin ||
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'BRANCH_ADMIN' ||
    currentUser?.role === 'ADMIN';

  const [caseFiles, setCaseFiles] = useState([]);
  const [treatmentPlans, setTreatmentPlans] = useState([]);
  const [sittings, setSittings] = useState([]);
  const [collections, setCollections] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [services, setServices] = useState([]);
  const [vitals, setVitals] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [caseVitalsTrigger, setCaseVitalsTrigger] = useState(null); // { type: 'UPLOAD' | 'VITALS', nonce }
  const [sidebarRefreshTick, setSidebarRefreshTick] = useState(0);

  // Filters & Selection (Doctors default to their own Assigned Cases + optional Today's Scheduled toggle, with option to see Others/All)
  const [specialtyFilter, setSpecialtyFilter] = useState('ALL'); // 'ALL' | 'DENTAL' | 'ORTHO' | 'UNSCHEDULED_PLANS'
  const [doctorCaseScope, setDoctorCaseScope] = useState(() =>
    currentUser?.role === 'DOCTOR' ? 'MY_CASES' : 'ALL_CASES'
  ); // 'MY_CASES' | 'OTHER_DOCTORS' | 'ALL_CASES'
  const [onlyTodayScheduledCases, setOnlyTodayScheduledCases] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setDoctorCaseScope(currentUser?.role === 'DOCTOR' ? 'MY_CASES' : 'ALL_CASES');
  }, [currentUser?.id, currentUser?.role]);
  const [selectedCaseId, setSelectedCaseId] = useState(null);
  const [focusedPatientIdOverride, setFocusedPatientIdOverride] = useState(initialPatientId || null);
  const [caseWorkspaceTab, setCaseWorkspaceTab] = useState('ALL'); // 'ALL' | 'CHART' | 'PLANS' | 'VITALS_FILES' | 'LOGS'

  // Create / Edit Case File Modal
  const [isCaseModalOpen, setIsCaseModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState(null);
  const [casePatientId, setCasePatientId] = useState(initialPatientId || '');
  const [caseDoctorId, setCaseDoctorId] = useState('');
  const [caseSpecialty, setCaseSpecialty] = useState('DENTAL');
  const [caseComplaint, setCaseComplaint] = useState('');
  const [caseDiagnosis, setCaseDiagnosis] = useState('');
  const [caseSelectedTeeth, setCaseSelectedTeeth] = useState([]);
  const [caseOrthoAppliance, setCaseOrthoAppliance] = useState('METAL_BRACES');
  const [caseNotes, setCaseNotes] = useState('');

  // Suggest / Edit Treatment Plan Modal (With Per-Sitting Due Dates & Master Catalog)
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [planTemplateId, setPlanTemplateId] = useState('tpl-rct-4');
  const [planTitle, setPlanTitle] = useState('');
  const [planTeethInput, setPlanTeethInput] = useState('');
  const [planTotalSittings, setPlanTotalSittings] = useState(4);
  const [planGrossFee, setPlanGrossFee] = useState(135.000);
  const [planDiscount, setPlanDiscount] = useState(0.000);
  const [planApproveImmediately, setPlanApproveImmediately] = useState(true);
  const [planNotes, setPlanNotes] = useState('');
  const [planStageTitles, setPlanStageTitles] = useState([]);
  const [planSittingDates, setPlanSittingDates] = useState([]);
  const [planAutoStartDate, setPlanAutoStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [planAutoIntervalDays, setPlanAutoIntervalDays] = useState(7);
  const [unscheduledDoctorFilter, setUnscheduledDoctorFilter] = useState('ALL'); // 'ALL' | 'MINE'

  // Update Sitting Clinical Modal (Doctor Sitting Update + Confirm + Admin Override)
  const [editingSitting, setEditingSitting] = useState(null);
  const [sitStageTitle, setSitStageTitle] = useState('');
  const [sitStatus, setSitStatus] = useState('IN_PROGRESS');
  const [sitScheduledDate, setSitScheduledDate] = useState('');
  const [sitCompletedDate, setSitCompletedDate] = useState('');
  const [sitClinicalNotes, setSitClinicalNotes] = useState('');
  const [sitNextDate, setSitNextDate] = useState('');
  const [sitInstallment, setSitInstallment] = useState(0);
  const [sitAdminOverrideReason, setSitAdminOverrideReason] = useState('');

  // Admin Unlock Modal for Locked Sitting
  const [unlockTargetSitting, setUnlockTargetSitting] = useState(null);
  const [unlockReasonInput, setUnlockReasonInput] = useState('');

  // Add / Insert Extra Sitting Modal (Chronological Between-Date Placement)
  const [addingSittingPlan, setAddingSittingPlan] = useState(null);
  const [newSitStageTitle, setNewSitStageTitle] = useState('');
  const [newSitScheduledDate, setNewSitScheduledDate] = useState('');
  const [newSitInstallment, setNewSitInstallment] = useState(0);
  const [newSitNotes, setNewSitNotes] = useState('');

  // Quick Collect Split Payment & Insurance Modal inside Case View
  const [collectTargetPlan, setCollectTargetPlan] = useState(null);
  const [collectSittingId, setCollectSittingId] = useState('ALL_COMPLETED');
  const [collectSplits, setCollectSplits] = useState(() => [createDefaultSplitLine('', 'CASH')]);
  const [collectNotes, setCollectNotes] = useState('');
  const [caseReceiptPreview, setCaseReceiptPreview] = useState(null);
  const [paymentPlanTarget, setPaymentPlanTarget] = useState(null);

  const loadAllClinicalData = async () => {
    let [cfs, tps, sits, cols, apps, pts, docs, srvs, vits, atts] = await Promise.all([
      db.case_files.reverse().toArray(),
      db.treatment_plans.toArray(),
      db.treatment_sittings.toArray(),
      db.collections.toArray(),
      db.appointments.toArray(),
      db.patients.toArray(),
      db.doctors.toArray(),
      db.services.toArray(),
      db.vitals ? db.vitals.toArray() : Promise.resolve([]),
      db.attachments ? db.attachments.toArray() : Promise.resolve([])
    ]);

    // Auto-normalize any plan whose sittings were stored out of chronological date order
    const planIdsToNormalize = [];
    tps.forEach((tp) => {
      const pSits = sits
        .filter((s) => s.treatment_plan_id === tp.id)
        .sort((a, b) => Number(a.sitting_number || 0) - Number(b.sitting_number || 0));
      if (pSits.length > 1) {
        const expected = orderPlanSittingsChronologically(pSits);
        const needsFix = expected.some((exp, idx) => exp.id !== pSits[idx]?.id || exp.sitting_number !== pSits[idx]?.sitting_number);
        if (needsFix) planIdsToNormalize.push(tp.id);
      }
    });

    if (planIdsToNormalize.length > 0) {
      for (const pid of planIdsToNormalize) {
        await resequencePlanSittingsAndSync({ planId: pid, db, syncEngine });
      }
      [tps, sits] = await Promise.all([
        db.treatment_plans.toArray(),
        db.treatment_sittings.toArray()
      ]);
    }

    setCaseFiles(cfs);
    setTreatmentPlans(tps);
    setSittings(sits);
    setCollections(cols);
    setAppointments(apps);
    setPatients(pts);
    setDoctors(docs);
    setServices(srvs);
    setVitals(vits);
    setAttachments(atts);
    setSidebarRefreshTick((t) => t + 1);

    if (docs.length > 0 && !caseDoctorId) {
      setCaseDoctorId(docs[0].id);
    }

    if (initialPatientId) {
      setFocusedPatientIdOverride(initialPatientId);
      const matchCase = cfs.find((c) => c.patient_id === initialPatientId);
      if (matchCase) {
        setSelectedCaseId(matchCase.id);
      }
    }
  };

  useEffect(() => {
    if (initialPatientId) {
      setFocusedPatientIdOverride(initialPatientId);
      const matchCase = caseFiles.find((c) => c.patient_id === initialPatientId);
      setSelectedCaseId(matchCase ? matchCase.id : null);
    } else {
      setFocusedPatientIdOverride(null);
    }
  }, [initialPatientId]);

  useEffect(() => {
    loadAllClinicalData();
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

  const patientDepartmentMap = useMemo(
    () =>
      buildPatientDepartmentMap({
        patients,
        appointments,
        services,
        doctors,
        caseFiles,
        treatmentPlans
      }),
    [patients, appointments, services, doctors, caseFiles, treatmentPlans]
  );

  const activeMasterPlanTemplates = useMemo(
    () => getTreatmentPlanCatalog(settings).filter((t) => t.is_active !== false),
    [settings]
  );

  const unscheduledPlanItems = useMemo(
    () =>
      computeUnscheduledPlanItems({
        plans: treatmentPlans,
        sittings,
        patientsMap,
        doctorsMap,
        activeBranchId,
        isSuperAdmin
      }),
    [treatmentPlans, sittings, patientsMap, doctorsMap, activeBranchId, isSuperAdmin]
  );

  const loggedInDoctorRecord = useMemo(
    () => (currentUser?.role === 'DOCTOR' ? resolveDoctorRecordForUser(currentUser, doctors) : null),
    [currentUser, doctors]
  );

  const visibleUnscheduledPlans = useMemo(() => {
    const myDocId = loggedInDoctorRecord?.id || currentUser?.doctor_id || null;
    return unscheduledPlanItems.filter((item) => {
      if (unscheduledDoctorFilter === 'MINE' && myDocId && item.plan.doctor_id !== myDocId) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.plan.plan_number} ${item.plan.title} ${item.patient?.full_name_en || ''} ${item.patient?.file_number || ''} ${item.patient?.phone || ''} ${item.doctorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unscheduledPlanItems, unscheduledDoctorFilter, loggedInDoctorRecord, currentUser, searchQuery]);

  const filteredCases = useMemo(() => {
    const myDocId = loggedInDoctorRecord?.id || currentUser?.doctor_id || null;
    const todayStr = new Date().toISOString().split('T')[0];

    return caseFiles.filter((cf) => {
      if (!isSuperAdmin && cf.branch_id && cf.branch_id !== activeBranchId) return false;
      if (specialtyFilter !== 'ALL' && specialtyFilter !== 'UNSCHEDULED_PLANS' && cf.specialty !== specialtyFilter) return false;

      // Doctor Assigned Scope Filter (unless user actively typed a search query across patients)
      if (myDocId && !searchQuery.trim()) {
        if (doctorCaseScope === 'MY_CASES' && cf.doctor_id !== myDocId) return false;
        if (doctorCaseScope === 'OTHER_DOCTORS' && cf.doctor_id === myDocId) return false;
      }

      if (onlyTodayScheduledCases) {
        const hasTodayAppt = appointments.some(
          (a) => a.patient_id === cf.patient_id && a.appointment_date === todayStr && a.status !== 'CANCELLED'
        );
        const hasTodaySit = sittings.some(
          (s) => s.case_file_id === cf.id && s.scheduled_date === todayStr && s.status !== 'COMPLETED'
        );
        if (!hasTodayAppt && !hasTodaySit) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pt = patientsMap[cf.patient_id];
        const hay = `${cf.case_number} ${cf.chief_complaint} ${cf.clinical_diagnosis} ${pt?.full_name_en || ''} ${pt?.file_number || ''} ${pt?.cpr_number || ''} ${pt?.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    caseFiles,
    specialtyFilter,
    doctorCaseScope,
    onlyTodayScheduledCases,
    loggedInDoctorRecord,
    currentUser,
    appointments,
    sittings,
    searchQuery,
    patientsMap,
    isSuperAdmin,
    activeBranchId
  ]);

  const activeCase = selectedCaseId ? caseFiles.find((c) => c.id === selectedCaseId) || null : null;
  const activePatient = activeCase
    ? patientsMap[activeCase.patient_id]
    : focusedPatientIdOverride
    ? patientsMap[focusedPatientIdOverride]
    : null;
  const samePatientCases = useMemo(
    () => (activePatient ? caseFiles.filter((c) => c.patient_id === activePatient.id) : []),
    [caseFiles, activePatient]
  );

  const handleBackToAllCaseFiles = () => {
    setSelectedCaseId(null);
    setFocusedPatientIdOverride(null);
    if (onClearInitialPatient) {
      onClearInitialPatient();
    }
  };

  const activeCasePlans = useMemo(
    () => treatmentPlans.filter((tp) => tp.case_file_id === activeCase?.id),
    [treatmentPlans, activeCase]
  );
  const activeCaseLogs = useMemo(
    () => (Array.isArray(activeCase?.transaction_logs) ? activeCase.transaction_logs : []),
    [activeCase]
  );
  const activePatientVitals = useMemo(
    () => (activePatient?.id ? vitals.filter((v) => v.patient_id === activePatient.id) : []),
    [vitals, activePatient]
  );
  const activePatientAttachments = useMemo(
    () => (activePatient?.id ? attachments.filter((a) => a.patient_id === activePatient.id) : []),
    [attachments, activePatient]
  );

  // Append an Immutable Clinical/Financial Transaction Log to Case File + Super Admin Audit Log
  const appendCaseTransactionLog = async (targetCaseId, { action_type, summary, changes = [], reason = null }) => {
    if (!targetCaseId) return;
    const cf = await db.case_files.get(targetCaseId);
    if (!cf) return;

    const nowIso = new Date().toISOString();
    const txEntry = {
      id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      actor_id: currentUser?.id || 'staff',
      actor_name: currentUser?.full_name || 'Clinic Doctor / Staff',
      actor_role: currentUser?.role || 'DOCTOR',
      action_type,
      summary,
      reason: reason || null,
      changes: Array.isArray(changes) ? changes : []
    };

    const existingLogs = Array.isArray(cf.transaction_logs) ? cf.transaction_logs : [];
    const updatedCase = {
      ...cf,
      transaction_logs: [txEntry, ...existingLogs],
      updated_at: nowIso
    };

    await db.case_files.put(updatedCase);
    await syncEngine.queueChange('case_files', cf.id, 'UPDATE', updatedCase);

    await recordAuditEvent({
      action: action_type.includes('DELETE') ? 'DELETE' : action_type.includes('UNLOCK') || action_type.includes('OVERRIDE') ? 'APPROVE' : 'UPDATE',
      entity_type: 'case_files',
      entity_id: cf.id,
      summary: `[${cf.case_number}] ${summary}`,
      changed_fields: changes
    });
  };

  // Save Patient's Full Dental Chart (Original + 3D) & Log Transaction
  const handleSavePatientDentalChart = async (nextChartEntries, logInfo) => {
    if (!activePatient || !activeCase) return;
    const nowIso = new Date().toISOString();

    const updatedPatient = {
      ...activePatient,
      dental_chart: nextChartEntries,
      updated_at: nowIso
    };
    await db.patients.put(updatedPatient);
    await syncEngine.queueChange('patients', updatedPatient.id, 'UPDATE', updatedPatient);

    // Sync selected_teeth & tooth_conditions summary onto activeCase as well
    const distinctTeeth = Array.from(new Set(nextChartEntries.map((c) => c.tooth)));
    const condSummary = {};
    nextChartEntries.forEach((c) => {
      condSummary[c.tooth] = `${c.procedure_label} [${(c.areas || []).join(',')}] (${c.status})`;
    });

    const cfFresh = await db.case_files.get(activeCase.id);
    if (cfFresh) {
      await db.case_files.put({
        ...cfFresh,
        selected_teeth: distinctTeeth.length > 0 ? distinctTeeth : cfFresh.selected_teeth,
        tooth_conditions: condSummary,
        updated_at: nowIso
      });
    }

    await appendCaseTransactionLog(activeCase.id, {
      action_type: logInfo?.action_type || 'CHART_MARKED',
      summary: logInfo?.summary || 'Updated Full Patient Dental Chart',
      changes: [
        {
          field: 'patient.dental_chart',
          before: `${(activePatient.dental_chart || []).length} entries`,
          after: `${nextChartEntries.length} entries`
        }
      ]
    });

    await loadAllClinicalData();
    showToast('Patient Dental Chart saved & logged with timestamp!', 'success');
  };

  // Admin Toggle Unlock/Re-Lock Dental Chart for Doctor Edits
  const handleToggleAdminChartUnlock = async () => {
    if (!isAdminUser || !activeCase) return;
    const currentlyUnlocked = Boolean(activeCase.chart_unlocked_for_doctor);
    let reason = '';
    if (!currentlyUnlocked) {
      reason = await showPromptPopup({
        title: 'Unlock Patient Dental Chart for Doctor',
        message: `Enter authorization reason to open ${activePatient?.full_name_en || 'Patient'}'s locked Dental Chart entries so the Doctor can make revisions:`,
        inputLabel: 'Admin Unlock Reason *',
        defaultValue: 'Authorized clinical chart revision',
        confirmText: 'Unlock Dental Chart',
        variant: 'primary'
      });
      if (reason === null) return;
    }

    const nextFlag = !currentlyUnlocked;
    await db.case_files.update(activeCase.id, {
      chart_unlocked_for_doctor: nextFlag,
      updated_at: new Date().toISOString()
    });

    await appendCaseTransactionLog(activeCase.id, {
      action_type: nextFlag ? 'ADMIN_UNLOCKED_CHART' : 'ADMIN_RELOCKED_CHART',
      summary: nextFlag
        ? `Admin ${currentUser?.full_name} unlocked Patient Dental Chart for Doctor edits.`
        : `Admin ${currentUser?.full_name} re-locked Patient Dental Chart.`,
      reason: reason || null
    });

    await loadAllClinicalData();
    showToast(nextFlag ? 'Dental Chart unlocked for Doctor changes!' : 'Dental Chart re-locked!', 'info');
  };

  // Toggle Tooth in 32-Tooth FDI Chart (New Case Modal)
  const toggleTooth = (toothNum) => {
    setCaseSelectedTeeth((prev) =>
      prev.includes(toothNum) ? prev.filter((t) => t !== toothNum) : [...prev, toothNum]
    );
  };

  // Open New or Edit Case File Modal
  const handleOpenCaseModal = (existing = null) => {
    if (existing) {
      setEditingCase(existing);
      setCasePatientId(existing.patient_id);
      setCaseDoctorId(existing.doctor_id);
      setCaseSpecialty(existing.specialty || 'DENTAL');
      setCaseComplaint(existing.chief_complaint || '');
      setCaseDiagnosis(existing.clinical_diagnosis || '');
      setCaseSelectedTeeth(existing.selected_teeth || []);
      setCaseOrthoAppliance(existing.ortho_appliance_type || 'METAL_BRACES');
      setCaseNotes(existing.medical_notes || '');
    } else {
      setEditingCase(null);
      setCasePatientId(activePatient?.id || initialPatientId || patients[0]?.id || '');
      setCaseDoctorId(doctors[0]?.id || '');
      setCaseSpecialty(specialtyFilter === 'ORTHO' ? 'ORTHO' : 'DENTAL');
      setCaseComplaint('');
      setCaseDiagnosis('');
      setCaseSelectedTeeth([]);
      setCaseOrthoAppliance('METAL_BRACES');
      setCaseNotes('');
    }
    setIsCaseModalOpen(true);
  };

  const handleSaveCaseFile = async (e) => {
    e.preventDefault();
    if (!casePatientId || !caseComplaint.trim()) {
      showToast('Please select a Patient and enter the Chief Complaint.', 'error');
      return;
    }

    const doc = doctorsMap[caseDoctorId];
    const isNew = !editingCase;
    const caseId = editingCase ? editingCase.id : `cf-${Date.now()}`;
    const caseNumber = editingCase
      ? editingCase.case_number
      : await generateDocumentCode('CF', 'case_files', 'case_number', activeBranchId);
    const nowIso = new Date().toISOString();

    const initialLog = {
      id: `ctx-${Date.now()}`,
      timestamp: nowIso,
      actor_name: currentUser?.full_name || doc?.name || 'Doctor',
      actor_role: currentUser?.role || 'DOCTOR',
      action_type: isNew ? 'CASE_OPENED' : 'CASE_UPDATED',
      summary: isNew
        ? `Opened ${caseSpecialty} Case File ${caseNumber} — Chief Complaint: "${caseComplaint.trim()}"`
        : `Updated Case File ${caseNumber} clinical header/diagnosis.`
    };

    const prevLogs = Array.isArray(editingCase?.transaction_logs) ? editingCase.transaction_logs : [];

    const record = {
      ...(editingCase || {}),
      id: caseId,
      case_number: caseNumber,
      patient_id: casePatientId,
      doctor_id: caseDoctorId,
      doctor_name: doc?.name || currentUser?.full_name || 'Doctor',
      branch_id: editingCase?.branch_id || activeBranchId,
      specialty: caseSpecialty,
      chief_complaint: caseComplaint.trim(),
      clinical_diagnosis: caseDiagnosis.trim(),
      selected_teeth: caseSelectedTeeth,
      ortho_appliance_type: caseSpecialty === 'ORTHO' ? caseOrthoAppliance : null,
      medical_notes: caseNotes.trim(),
      status: editingCase?.status || 'OPEN',
      transaction_logs: [initialLog, ...prevLogs],
      created_by: editingCase?.created_by || currentUser?.full_name || 'Doctor',
      created_at: editingCase?.created_at || nowIso,
      updated_at: nowIso
    };

    await db.case_files.put(record);
    await syncEngine.queueChange('case_files', caseId, isNew ? 'INSERT' : 'UPDATE', record);

    setIsCaseModalOpen(false);
    setSelectedCaseId(caseId);
    await loadAllClinicalData();
    showToast(`Case File ${caseNumber} (${caseSpecialty}) saved!`, 'success');
  };

  const handleDeleteCaseFile = async (cf) => {
    const cfPlans = treatmentPlans.filter((p) => p.case_file_id === cf.id);
    const hasPaid = cfPlans.some((p) => Number(p.paid_amount || 0) > 0);
    if (hasPaid && !isAdminUser) {
      showToast('Locked: Case File has billed collections and cannot be deleted by Doctor. Contact Admin.', 'error');
      return;
    }
    const confirmed = await showConfirmPopup({
      title: `Delete Case File ${cf.case_number}?`,
      message: `This will permanently remove Case File ${cf.case_number} and its unbilled suggested/planned sittings. This event is recorded in the Super Admin Audit Trail.`,
      confirmText: 'Yes, Delete Case File',
      cancelText: 'Keep Case File',
      variant: 'danger'
    });
    if (!confirmed) return;
    for (const p of cfPlans) {
      const linkedSits = sittings.filter((s) => s.treatment_plan_id === p.id);
      for (const s of linkedSits) {
        await db.treatment_sittings.delete(s.id);
        await syncEngine.queueChange('treatment_sittings', s.id, 'DELETE', { id: s.id });
      }
      await db.treatment_plans.delete(p.id);
      await syncEngine.queueChange('treatment_plans', p.id, 'DELETE', { id: p.id });
    }
    await db.case_files.delete(cf.id);
    await syncEngine.queueChange('case_files', cf.id, 'DELETE', { id: cf.id });

    setSelectedCaseId(null);
    await loadAllClinicalData();
    showToast(`Case File ${cf.case_number} deleted and logged.`, 'info');
  };

  // Open Suggest / Assign Treatment Plan Modal (Uses Master Treatment Plan Catalog)
  const handleOpenSuggestPlan = () => {
    if (!activeCase) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const catalogList = activeMasterPlanTemplates.length > 0 ? activeMasterPlanTemplates : MULTI_SITTING_TEMPLATES;
    const defaultTpl =
      (activeCase.specialty === 'ORTHO'
        ? catalogList.find((t) => t.specialty === 'ORTHO')
        : catalogList.find((t) => t.specialty !== 'ORTHO')) || catalogList[0];

    const tplTitle = (defaultTpl?.name || defaultTpl?.label || 'Dental Treatment Plan')
      .replace(/^[^\w]+/, '')
      .trim();
    const sitCount = Math.max(1, Number(defaultTpl?.sittings || 1));
    const stepDays = Number(defaultTpl?.intervalDays ?? (activeCase.specialty === 'ORTHO' ? 28 : 7));

    setEditingPlan(null);
    setPlanTemplateId(defaultTpl?.id || '');
    setPlanTitle(tplTitle);
    setPlanTeethInput(
      activeCase.selected_teeth?.length > 0
        ? activeCase.selected_teeth.join(', ')
        : activeCase.specialty === 'ORTHO'
          ? 'UPPER_LOWER_ARCH'
          : '46'
    );
    setPlanTotalSittings(sitCount);
    setPlanGrossFee(Number(defaultTpl?.defaultFee || 0));
    setPlanDiscount(0);
    setPlanStageTitles(
      Array.isArray(defaultTpl?.stages) && defaultTpl.stages.length > 0
        ? defaultTpl.stages.slice(0, sitCount)
        : Array.from({ length: sitCount }, (_, idx) => `Sitting ${idx + 1}: ${tplTitle} — Stage ${idx + 1}`)
    );
    setPlanAutoStartDate(todayStr);
    setPlanAutoIntervalDays(stepDays);
    setPlanSittingDates(generateAutoSittingDates(todayStr, sitCount, stepDays));
    setPlanApproveImmediately(true);
    setPlanNotes('');
    setIsPlanModalOpen(true);
  };

  // Open Edit Treatment Plan / Specify Sitting Due Dates Modal (Works inside Case File OR from Unscheduled Plans List)
  const handleOpenEditPlan = (plan) => {
    if (!plan) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const existingSits = sittings
      .filter((s) => s.treatment_plan_id === plan.id)
      .sort((a, b) => a.sitting_number - b.sitting_number);
    const count = Math.max(1, Number(plan.total_sittings || existingSits.length || 1));

    const stages = Array.from({ length: count }, (_, idx) => {
      const s = existingSits.find((row) => row.sitting_number === idx + 1);
      return (
        s?.stage_title ||
        plan.stage_templates?.[idx] ||
        `Sitting ${idx + 1} of ${count}: ${plan.title}`
      );
    });

    const dates = Array.from({ length: count }, (_, idx) => {
      const s = existingSits.find((row) => row.sitting_number === idx + 1);
      return s?.scheduled_date || '';
    });

    setEditingPlan(plan);
    setPlanTemplateId('CUSTOM_EDIT');
    setPlanTitle(plan.title || '');
    setPlanTeethInput(plan.procedures?.[0]?.tooth_numbers?.join(', ') || '');
    setPlanTotalSittings(count);
    setPlanGrossFee(Number(plan.gross_amount ?? plan.approved_amount ?? 0));
    setPlanDiscount(Number(plan.discount_amount || 0));
    setPlanStageTitles(stages);
    setPlanSittingDates(dates);
    setPlanAutoStartDate(dates.find(Boolean) || todayStr);
    setPlanAutoIntervalDays(plan.specialty === 'ORTHO' ? 28 : 7);
    setPlanApproveImmediately(true);
    setPlanNotes(plan.notes || '');
    setIsPlanModalOpen(true);
  };

  // Enable / Disable an Assigned Patient Treatment Plan
  const handleToggleDisablePlan = async (plan) => {
    if (!plan) return;
    const currentlyDisabled = Boolean(plan.is_disabled || plan.clinical_status === 'DISABLED');

    if (!currentlyDisabled && Number(plan.paid_amount || 0) > 0 && !isAdminUser) {
      showToast('Only Clinic Admin can disable a Treatment Plan that already has collected payments.', 'error');
      return;
    }

    const reason = await showPromptPopup({
      title: currentlyDisabled
        ? `Re-Enable Treatment Plan ${plan.plan_number}`
        : `Disable Treatment Plan ${plan.plan_number}`,
      message: currentlyDisabled
        ? `Re-activate "${plan.title}" so its sittings and recall schedule resume?`
        : `Disable "${plan.title}"? Disabled plans are paused from active clinical & recall queues while preserving full audit history.`,
      inputLabel: currentlyDisabled ? 'Re-Activation Note *' : 'Reason for Disabling Plan *',
      defaultValue: currentlyDisabled
        ? 'Patient resumed clinical treatment plan'
        : 'Patient deferred / switched treatment option',
      confirmText: currentlyDisabled ? 'Enable Treatment Plan' : 'Disable Treatment Plan',
      variant: currentlyDisabled ? 'info' : 'warning'
    });
    if (reason === null) return;

    const nowIso = new Date().toISOString();
    const nextDisabled = !currentlyDisabled;
    const updatedPlan = {
      ...plan,
      is_disabled: nextDisabled,
      disabled_reason: nextDisabled ? reason : null,
      disabled_at: nextDisabled ? nowIso : null,
      clinical_status: nextDisabled
        ? 'DISABLED'
        : plan.approval_status === 'APPROVED'
          ? 'IN_PROGRESS'
          : 'NOT_STARTED',
      updated_at: nowIso
    };

    await db.treatment_plans.put(updatedPlan);
    await syncEngine.queueChange('treatment_plans', plan.id, 'UPDATE', updatedPlan);

    // Pause or resume pending follow-ups linked to this plan
    const planFups = await db.follow_ups.where('treatment_plan_id').equals(plan.id).toArray();
    for (const f of planFups) {
      if (nextDisabled && f.status !== 'BOOKED') {
        const paused = { ...f, status: 'PAUSED_PLAN_DISABLED', updated_at: nowIso };
        await db.follow_ups.put(paused);
        await syncEngine.queueChange('follow_ups', f.id, 'UPDATE', paused);
      } else if (!nextDisabled && f.status === 'PAUSED_PLAN_DISABLED') {
        const resumed = { ...f, status: 'PENDING', updated_at: nowIso };
        await db.follow_ups.put(resumed);
        await syncEngine.queueChange('follow_ups', f.id, 'UPDATE', resumed);
      }
    }

    await appendCaseTransactionLog(plan.case_file_id, {
      action_type: nextDisabled ? 'PLAN_DISABLED' : 'PLAN_ENABLED',
      summary: `${nextDisabled ? 'Disabled' : 'Re-enabled'} Treatment Plan ${plan.plan_number} (${plan.title})`,
      reason
    });

    await loadAllClinicalData();
    showToast(
      nextDisabled
        ? `Treatment Plan ${plan.plan_number} disabled.`
        : `Treatment Plan ${plan.plan_number} re-enabled!`,
      'info'
    );
  };

  const handleSelectPlanTemplate = (tplId) => {
    setPlanTemplateId(tplId);
    const catalogList = activeMasterPlanTemplates.length > 0 ? activeMasterPlanTemplates : MULTI_SITTING_TEMPLATES;
    const tpl = catalogList.find((t) => t.id === tplId) || MULTI_SITTING_TEMPLATES.find((t) => t.id === tplId);
    if (tpl) {
      const cleanName = (tpl.name || tpl.label || '').replace(/^[^\w]+/, '').trim();
      const count = Math.max(1, Number(tpl.sittings || 1));
      const stepDays = Number(tpl.intervalDays ?? (tpl.specialty === 'ORTHO' ? 28 : 7));
      setPlanTitle(cleanName);
      setPlanTotalSittings(count);
      setPlanGrossFee(Number(tpl.defaultFee || 0));
      setPlanAutoIntervalDays(stepDays);
      setPlanStageTitles(
        Array.isArray(tpl.stages) && tpl.stages.length > 0
          ? tpl.stages.slice(0, count)
          : Array.from({ length: count }, (_, idx) => `Sitting ${idx + 1}: ${cleanName} — Stage ${idx + 1}`)
      );
      setPlanSittingDates(generateAutoSittingDates(planAutoStartDate, count, stepDays));
    } else if (tplId.startsWith('srv:')) {
      const srv = services.find((s) => s.id === tplId.replace('srv:', ''));
      if (srv) {
        const count = Math.max(1, Number(srv.default_sittings || 1));
        const stepDays = count > 1 ? 7 : 0;
        setPlanTitle(srv.name);
        setPlanTotalSittings(count);
        setPlanGrossFee(Number(srv.price || 0));
        setPlanAutoIntervalDays(stepDays);
        setPlanStageTitles(
          Array.from({ length: count }, (_, idx) =>
            count === 1 ? `Sitting 1: ${srv.name}` : `Sitting ${idx + 1}: ${srv.name} — Stage ${idx + 1}`
          )
        );
        setPlanSittingDates(generateAutoSittingDates(planAutoStartDate, count, stepDays));
      }
    }
  };

  const handleSittingCountChange = (newCountRaw) => {
    const count = Math.max(1, Math.min(36, Number(newCountRaw) || 1));
    setPlanTotalSittings(count);
    setPlanStageTitles((prev) => {
      const next = [...prev];
      while (next.length < count) {
        next.push(`Sitting ${next.length + 1}: Clinical Procedure / Adjustment Stage ${next.length + 1}`);
      }
      return next.slice(0, count);
    });
    setPlanSittingDates((prev) => {
      const next = [...prev];
      while (next.length < count) {
        const prevDate = next[next.length - 1];
        next.push(
          prevDate && Number(planAutoIntervalDays) > 0
            ? addDaysToIsoDate(prevDate, Number(planAutoIntervalDays))
            : ''
        );
      }
      return next.slice(0, count);
    });
  };

  const handleAutoFillSittingDates = () => {
    const start = planAutoStartDate || new Date().toISOString().split('T')[0];
    setPlanSittingDates(generateAutoSittingDates(start, planTotalSittings, planAutoIntervalDays));
  };

  const handleClearAllSittingDates = () => {
    setPlanSittingDates((prev) =>
      prev.map((d, idx) => {
        if (editingPlan) {
          const existingSit = sittings.find(
            (s) => s.treatment_plan_id === editingPlan.id && s.sitting_number === idx + 1
          );
          if (existingSit?.status === 'COMPLETED') return d;
        }
        return '';
      })
    );
  };

  // Save New OR Edited Treatment Plan + Per-Sitting Due Dates + Sync Caller Follow-Ups
  const handleSaveTreatmentPlan = async (e) => {
    e.preventDefault();
    const targetCase = editingPlan
      ? caseFiles.find((c) => c.id === editingPlan.case_file_id) || activeCase
      : activeCase;
    if ((!targetCase && !editingPlan) || !planTitle.trim()) return;

    const gross = Math.max(0, Number(planGrossFee) || 0);
    const disc = Math.max(0, Math.min(gross, Number(planDiscount) || 0));
    const approvedNet = Number((gross - disc).toFixed(3));
    const teethArr = planTeethInput.split(',').map((s) => s.trim()).filter(Boolean);
    const nowIso = new Date().toISOString();
    const count = Math.max(1, Number(planTotalSittings) || 1);

    if (editingPlan) {
      const existingSits = sittings
        .filter((s) => s.treatment_plan_id === editingPlan.id)
        .sort((a, b) => a.sitting_number - b.sitting_number);
      const paid = Number(editingPlan.paid_amount || 0);
      const newBalance = Math.max(0, Number((approvedNet - paid).toFixed(3)));
      const shouldBeApproved = editingPlan.approval_status === 'APPROVED' || planApproveImmediately;
      const doneCount = existingSits.filter((s) => s.status === 'COMPLETED').length;

      const updatedPlan = {
        ...editingPlan,
        title: planTitle.trim(),
        procedures: [
          {
            id: editingPlan.procedures?.[0]?.id || `proc-${Date.now()}`,
            name: planTitle.trim(),
            tooth_numbers: teethArr,
            sittings_count: count,
            gross_fee: gross,
            discount: disc,
            net_fee: approvedNet
          }
        ],
        stage_templates: planStageTitles.slice(0, count),
        total_sittings: count,
        completed_sittings: doneCount,
        gross_amount: gross,
        discount_amount: disc,
        approved_amount: approvedNet,
        balance_amount: newBalance,
        approval_status: shouldBeApproved ? 'APPROVED' : editingPlan.approval_status,
        approved_at: shouldBeApproved ? editingPlan.approved_at || nowIso : null,
        approved_by_name: shouldBeApproved
          ? editingPlan.approved_by_name || currentUser?.full_name || 'Doctor / Admin'
          : null,
        clinical_status: editingPlan.is_disabled
          ? 'DISABLED'
          : doneCount >= count
            ? 'COMPLETED'
            : shouldBeApproved
              ? 'IN_PROGRESS'
              : 'NOT_STARTED',
        notes: planNotes.trim(),
        updated_at: nowIso
      };

      await db.treatment_plans.put(updatedPlan);
      await syncEngine.queueChange('treatment_plans', updatedPlan.id, 'UPDATE', updatedPlan);

      // Remove any trailing unbilled non-completed sittings if count was reduced
      for (const oldSit of existingSits) {
        if (oldSit.sitting_number > count && oldSit.status !== 'COMPLETED' && !oldSit.is_billed) {
          await db.treatment_sittings.delete(oldSit.id);
          await syncEngine.queueChange('treatment_sittings', oldSit.id, 'DELETE', { id: oldSit.id });
        }
      }

      if (shouldBeApproved) {
        await syncPlanSittingsAndFollowUps({
          planRecord: updatedPlan,
          stageTitles: planStageTitles.slice(0, count),
          sittingDates: planSittingDates.slice(0, count),
          existingSittings: existingSits.filter((s) => s.sitting_number <= count),
          db,
          syncEngine
        });
      }

      const scheduledCount = planSittingDates.slice(0, count).filter((d) => d && String(d).trim()).length;
      if (targetCase?.id) {
        await appendCaseTransactionLog(targetCase.id, {
          action_type: 'PLAN_UPDATED',
          summary: `Updated Plan ${updatedPlan.plan_number} (${updatedPlan.title}) — ${count} Sittings (${scheduledCount}/${count} Scheduled) • ${formatCurrency(approvedNet)}`
        });
      }

      setIsPlanModalOpen(false);
      setEditingPlan(null);
      await loadAllClinicalData();
      setSidebarRefreshTick((t) => t + 1);
      showToast(
        scheduledCount === count
          ? `Plan ${updatedPlan.plan_number} updated & all ${count} sitting due dates synced to Caller Queue!`
          : `Plan ${updatedPlan.plan_number} saved (${count - scheduledCount} sitting(s) remain in Unscheduled Pool).`,
        'success'
      );
      return;
    }

    const planId = `tp-${Date.now()}`;
    const planNumber = await generateDocumentCode('TP', 'treatment_plans', 'plan_number', targetCase.branch_id);

    const planRecord = {
      id: planId,
      plan_number: planNumber,
      case_file_id: targetCase.id,
      patient_id: targetCase.patient_id,
      doctor_id: targetCase.doctor_id,
      doctor_name: targetCase.doctor_name,
      branch_id: targetCase.branch_id || activeBranchId,
      specialty: targetCase.specialty,
      title: planTitle.trim(),
      is_disabled: false,
      procedures: [
        {
          id: `proc-${Date.now()}`,
          name: planTitle.trim(),
          tooth_numbers: teethArr,
          sittings_count: count,
          gross_fee: gross,
          discount: disc,
          net_fee: approvedNet
        }
      ],
      stage_templates: planStageTitles.slice(0, count),
      planned_sitting_dates: planSittingDates.slice(0, count),
      total_sittings: count,
      completed_sittings: 0,
      gross_amount: gross,
      discount_amount: disc,
      approved_amount: approvedNet,
      paid_amount: 0.0,
      balance_amount: approvedNet,
      approval_status: planApproveImmediately ? 'APPROVED' : 'SUGGESTED',
      approved_at: planApproveImmediately ? nowIso : null,
      approved_by_name: planApproveImmediately ? currentUser?.full_name || targetCase.doctor_name : null,
      patient_consent_signed: Boolean(planApproveImmediately),
      clinical_status: planApproveImmediately ? 'IN_PROGRESS' : 'NOT_STARTED',
      notes: planNotes.trim(),
      created_at: nowIso,
      updated_at: nowIso
    };

    await db.treatment_plans.put(planRecord);
    await syncEngine.queueChange('treatment_plans', planId, 'INSERT', planRecord);

    await db.case_files.update(targetCase.id, {
      status: planApproveImmediately ? 'IN_TREATMENT' : 'TREATMENT_PLANNED',
      updated_at: nowIso
    });

    if (planApproveImmediately) {
      await syncPlanSittingsAndFollowUps({
        planRecord,
        stageTitles: planStageTitles.slice(0, count),
        sittingDates: planSittingDates.slice(0, count),
        existingSittings: [],
        db,
        syncEngine
      });
    }

    const scheduledCount = planSittingDates.slice(0, count).filter((d) => d && String(d).trim()).length;
    await appendCaseTransactionLog(targetCase.id, {
      action_type: planApproveImmediately ? 'PLAN_APPROVED' : 'PLAN_SUGGESTED',
      summary: `${planApproveImmediately ? 'Assigned & Approved' : 'Suggested'} Treatment Plan ${planNumber} (${planTitle.trim()}) — ${count} Sittings (${scheduledCount} Scheduled) • ${formatCurrency(approvedNet)}`
    });

    setIsPlanModalOpen(false);
    await loadAllClinicalData();
    setSidebarRefreshTick((t) => t + 1);
    showToast(
      planApproveImmediately
        ? scheduledCount < count
          ? `Plan ${planNumber} Assigned! ${count - scheduledCount} unscheduled sitting(s) flagged in Unscheduled Pool.`
          : `Plan ${planNumber} Assigned & all ${count} sitting due dates sent to Caller Follow-Up Queue!`
        : `Suggested Plan ${planNumber} saved (awaiting approval & schedule).`,
      'success'
    );
  };

  // Approve a Suggested Treatment Plan
  const handleApprovePlan = async (plan) => {
    const nowIso = new Date().toISOString();
    const updated = {
      ...plan,
      approval_status: 'APPROVED',
      approved_at: nowIso,
      approved_by_name: currentUser?.full_name || 'Doctor / Admin',
      patient_consent_signed: true,
      clinical_status: 'IN_PROGRESS',
      updated_at: nowIso
    };

    await db.treatment_plans.put(updated);
    await syncEngine.queueChange('treatment_plans', plan.id, 'UPDATE', updated);

    const existingSits = sittings.filter((s) => s.treatment_plan_id === plan.id);
    if (existingSits.length === 0) {
      await syncPlanSittingsAndFollowUps({
        planRecord: updated,
        stageTitles: plan.stage_templates || [],
        sittingDates: plan.planned_sitting_dates || [],
        existingSittings: [],
        db,
        syncEngine
      });
    }

    await db.case_files.update(plan.case_file_id, {
      status: 'IN_TREATMENT',
      updated_at: nowIso
    });

    await appendCaseTransactionLog(plan.case_file_id, {
      action_type: 'PLAN_APPROVED',
      summary: `Approved Treatment Plan ${plan.plan_number} (${formatCurrency(plan.approved_amount)} • ${plan.total_sittings} Sittings)`
    });

    await loadAllClinicalData();
    showToast(`Treatment Plan ${plan.plan_number} Approved!`, 'success');
  };

  // Open "Add / Insert Clinical Sitting" Modal (Places sitting chronologically between dates!)
  const handleAddExtraSitting = (plan) => {
    if (!plan) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const planSits = orderPlanSittingsChronologically(
      sittings.filter((s) => s.treatment_plan_id === plan.id)
    );
    const nextNum = planSits.length + 1;
    setAddingSittingPlan(plan);
    setNewSitStageTitle(`Sitting ${nextNum}: Additional Clinical Sitting / Review`);
    setNewSitScheduledDate(todayStr);
    setNewSitInstallment(0);
    setNewSitNotes('');
  };

  const handleConfirmAddSitting = async (e) => {
    e.preventDefault();
    if (!addingSittingPlan || !newSitStageTitle.trim()) return;

    const plan = addingSittingPlan;
    const existingPlanSits = orderPlanSittingsChronologically(
      sittings.filter((s) => s.treatment_plan_id === plan.id)
    );
    const tempNum = existingPlanSits.length + 1;
    const nowIso = new Date().toISOString();
    const cleanSchedDate = newSitScheduledDate ? String(newSitScheduledDate).trim() : null;

    const newSitId = `sit-${plan.id}-${Date.now()}`;
    const draftSit = {
      id: newSitId,
      treatment_plan_id: plan.id,
      case_file_id: plan.case_file_id,
      patient_id: plan.patient_id,
      doctor_id: plan.doctor_id,
      branch_id: plan.branch_id,
      specialty: plan.specialty,
      sitting_number: tempNum,
      total_sittings: tempNum,
      tooth_numbers: plan.procedures?.[0]?.tooth_numbers?.join(', ') || '',
      stage_title: newSitStageTitle.trim(),
      status: cleanSchedDate ? 'SCHEDULED' : 'PENDING',
      scheduled_date: cleanSchedDate,
      completed_date: null,
      doctor_clinical_notes: newSitNotes.trim(),
      next_sitting_date: null,
      performed_by_doctor_name: currentUser?.full_name || plan.doctor_name,
      planned_installment: Math.max(0, Number(newSitInstallment) || 0),
      is_billed: false,
      process_confirmed: false,
      added_by_doctor_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
      _isNewlyInserted: true
    };

    // Order chronologically BEFORE saving so if scheduled between two existing dates, it slots right between them!
    const orderedAll = orderPlanSittingsChronologically([...existingPlanSits, draftSit]);
    const insertedSit = orderedAll.find((s) => s.id === newSitId) || draftSit;

    await db.treatment_sittings.put(insertedSit);
    await syncEngine.queueChange('treatment_sittings', insertedSit.id, 'INSERT', insertedSit);

    // Re-sequence all sittings of this plan & sync Caller Follow-Ups + Parent Plan
    const finalOrdered = await resequencePlanSittingsAndSync({
      planId: plan.id,
      db,
      syncEngine
    });
    const finalInserted = finalOrdered.find((s) => s.id === newSitId) || insertedSit;

    await appendCaseTransactionLog(plan.case_file_id, {
      action_type: 'SITTING_ADDED',
      summary: `Inserted Sitting #${finalInserted.sitting_number} of ${finalOrdered.length} ("${finalInserted.stage_title}"${cleanSchedDate ? `, Scheduled: ${cleanSchedDate}` : ', Unscheduled'}) in chronological order on Plan ${plan.plan_number}.`
    });

    setAddingSittingPlan(null);
    await loadAllClinicalData();
    showToast(
      cleanSchedDate
        ? `Inserted as Sitting #${finalInserted.sitting_number} of ${finalOrdered.length} (${formatDate(cleanSchedDate)}) in chronological date order!`
        : `Added Sitting #${finalInserted.sitting_number} (Unscheduled — assign date anytime).`,
      'success'
    );
  };

  // Delete a Sitting (Allowed for Doctor ONLY before Billing, before Confirmation, and within 24h; Admin Override if unbilled)
  const handleDeleteSitting = async (sit, plan, e) => {
    if (e) e.stopPropagation();
    const lockInfo = evaluateSittingLock(sit, plan, collections);

    if (lockInfo.isBilled) {
      showToast('Blocked: This sitting is linked to Billing and cannot be deleted!', 'error');
      return;
    }

    if (!lockInfo.canDoctorDelete && !isAdminUser) {
      showToast(`Locked: ${lockInfo.lockDetailReason}`, 'error', 5000);
      return;
    }

    let adminReason = '';
    if (!lockInfo.canDoctorDelete && isAdminUser) {
      adminReason = await showPromptPopup({
        title: `Admin Authorization — Delete Sitting #${sit.sitting_number}`,
        message: `Enter reason for deleting locked unbilled Sitting #${sit.sitting_number} ("${sit.stage_title}"):`,
        inputLabel: 'Admin Deletion Reason *',
        defaultValue: 'Duplicate unbilled sitting removed by Admin',
        confirmText: 'Authorize & Delete Sitting',
        variant: 'danger'
      });
      if (adminReason === null) return;
    } else {
      const confirmed = await showConfirmPopup({
        title: `Delete Sitting #${sit.sitting_number} Before Billing?`,
        message: `Remove "${sit.stage_title}" from Plan ${plan.plan_number}? Remaining sittings will re-sequence chronologically and this deletion will be logged with Date & Time.`,
        confirmText: 'Delete Sitting',
        cancelText: 'Keep Sitting',
        variant: 'danger'
      });
      if (!confirmed) return;
    }

    await db.treatment_sittings.delete(sit.id);
    await syncEngine.queueChange('treatment_sittings', sit.id, 'DELETE', { id: sit.id });

    // Also delete any pending follow-up tied to the deleted sitting
    const sitFups = await db.follow_ups.where('treatment_plan_id').equals(plan.id).toArray();
    for (const f of sitFups) {
      if (f.sitting_id === sit.id) {
        await db.follow_ups.delete(f.id);
        await syncEngine.queueChange('follow_ups', f.id, 'DELETE', { id: f.id });
      }
    }

    const reordered = await resequencePlanSittingsAndSync({
      planId: plan.id,
      db,
      syncEngine
    });

    if (reordered.length === 0) {
      await db.treatment_plans.update(plan.id, {
        total_sittings: 0,
        completed_sittings: 0,
        updated_at: new Date().toISOString()
      });
    }

    await appendCaseTransactionLog(plan.case_file_id, {
      action_type: adminReason ? 'ADMIN_OVERRIDE_SITTING_DELETED' : 'SITTING_DELETED',
      summary: `Deleted Sitting #${sit.sitting_number} ("${sit.stage_title}") from Plan ${plan.plan_number} before billing.`,
      reason: adminReason || null,
      changes: [
        { field: 'deleted_sitting', before: `#${sit.sitting_number} — ${sit.stage_title} (${sit.status})`, after: 'DELETED' },
        { field: 'plan.total_sittings', before: plan.total_sittings, after: reordered.length }
      ]
    });

    if (editingSitting?.id === sit.id) {
      setEditingSitting(null);
    }
    await loadAllClinicalData();
    showToast(`Sitting #${sit.sitting_number} deleted & remaining sittings re-sequenced.`, 'info');
  };

  // Admin: Open / Unlock a Locked Sitting for Doctor Modifications
  const handleConfirmAdminUnlockForDoctor = async (e) => {
    e.preventDefault();
    if (!isAdminUser || !unlockTargetSitting) return;
    if (!unlockReasonInput.trim()) {
      showToast('Please enter the reason for unlocking this sitting for the Doctor.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const untilIso = new Date(Date.now() + TWENTY_FOUR_HOURS_MS).toISOString();
    const updatedSit = {
      ...unlockTargetSitting,
      admin_unlocked_for_doctor: true,
      unlocked_by_id: currentUser?.id || 'admin',
      unlocked_by_name: currentUser?.full_name || 'Admin',
      unlocked_at: nowIso,
      unlocked_until: untilIso,
      unlock_reason: unlockReasonInput.trim(),
      updated_at: nowIso
    };

    await db.treatment_sittings.put(updatedSit);
    await syncEngine.queueChange('treatment_sittings', updatedSit.id, 'UPDATE', updatedSit);

    await appendCaseTransactionLog(unlockTargetSitting.case_file_id, {
      action_type: 'ADMIN_UNLOCKED_FOR_DOCTOR',
      summary: `Admin ${currentUser?.full_name} unlocked Sitting #${unlockTargetSitting.sitting_number} ("${unlockTargetSitting.stage_title}") for Doctor edits (24h window).`,
      reason: unlockReasonInput.trim(),
      changes: [
        { field: 'admin_unlocked_for_doctor', before: false, after: true }
      ]
    });

    setUnlockTargetSitting(null);
    setUnlockReasonInput('');
    if (editingSitting?.id === updatedSit.id) {
      setEditingSitting(updatedSit);
    }
    await loadAllClinicalData();
    showToast(`Sitting #${updatedSit.sitting_number} is now OPEN for Doctor changes!`, 'success');
  };

  // Admin: Re-Lock an Unlocked Sitting Immediately
  const handleAdminRelockSitting = async (sit, e) => {
    if (e) e.stopPropagation();
    if (!isAdminUser) return;
    const nowIso = new Date().toISOString();
    const updatedSit = {
      ...sit,
      admin_unlocked_for_doctor: false,
      unlocked_until: null,
      relocked_at: nowIso,
      updated_at: nowIso
    };

    await db.treatment_sittings.put(updatedSit);
    await syncEngine.queueChange('treatment_sittings', sit.id, 'UPDATE', updatedSit);

    await appendCaseTransactionLog(sit.case_file_id, {
      action_type: 'ADMIN_RELOCKED',
      summary: `Admin ${currentUser?.full_name} re-locked Sitting #${sit.sitting_number} ("${sit.stage_title}").`,
      changes: [{ field: 'admin_unlocked_for_doctor', before: true, after: false }]
    });

    if (editingSitting?.id === sit.id) {
      setEditingSitting(updatedSit);
    }
    await loadAllClinicalData();
    showToast(`Sitting #${sit.sitting_number} re-locked.`, 'info');
  };

  // Open Doctor Sitting Update Modal
  const handleOpenSittingModal = (sit) => {
    const today = new Date().toISOString().split('T')[0];
    const defaultNext = new Date(Date.now() + 86400000 * (sit.specialty === 'ORTHO' ? 28 : 7)).toISOString().split('T')[0];
    const planSits = sittings.filter((s) => s.treatment_plan_id === sit.treatment_plan_id);
    const completionCheck = validateSittingCompletionOrder(sit, planSits);

    setEditingSitting(sit);
    setSitStageTitle(sit.stage_title || '');
    // Only auto-promote PENDING -> IN_PROGRESS if this sitting has no unfinished previous sitting!
    setSitStatus(
      sit.status === 'PENDING' && completionCheck.canComplete
        ? 'IN_PROGRESS'
        : sit.status
    );
    setSitScheduledDate(sit.scheduled_date || '');
    setSitCompletedDate(sit.completed_date || today);
    setSitClinicalNotes(sit.doctor_clinical_notes || '');
    setSitNextDate(sit.next_sitting_date || defaultNext);
    setSitInstallment(sit.planned_installment || 0);
    setSitAdminOverrideReason('');
  };

  // Save Doctor Sitting Progress OR Confirm & Complete Procedure (Locks Sitting & Enforces Chronological Sequence)
  const handleSaveSittingUpdate = async (e, confirmAndLock = false) => {
    if (e) e.preventDefault();
    if (!editingSitting) return;

    const parentPlan = treatmentPlans.find((p) => p.id === editingSitting.treatment_plan_id);
    const lockInfo = evaluateSittingLock(editingSitting, parentPlan, collections);

    if (lockInfo.isLockedForDoctor && !isAdminUser) {
      showToast(`Locked: ${lockInfo.lockDetailReason}`, 'error', 5000);
      return;
    }

    if (lockInfo.isLockedForDoctor && isAdminUser && !sitAdminOverrideReason.trim()) {
      showToast('Admin Override requires entering a Change Reason for the Transaction Audit Log.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const finalStatus = confirmAndLock ? 'COMPLETED' : sitStatus;
    const isNowCompletedOrConfirmed = confirmAndLock || finalStatus === 'COMPLETED';
    const cleanSchedDate = sitScheduledDate ? String(sitScheduledDate).trim() : null;
    const cleanCompDate = sitCompletedDate ? String(sitCompletedDate).trim() : today;

    // STRICT CLINICAL VALIDATION: Block completing any sitting while an earlier/previous-dated sitting is unfinished!
    if (isNowCompletedOrConfirmed && editingSitting.status !== 'COMPLETED') {
      const currentPlanSits = await db.treatment_sittings
        .where('treatment_plan_id')
        .equals(editingSitting.treatment_plan_id)
        .toArray();
      const completionGuard = validateSittingCompletionOrder(
        editingSitting,
        currentPlanSits,
        cleanSchedDate,
        cleanCompDate
      );
      if (!completionGuard.canComplete) {
        showToast(completionGuard.reason, 'error', 6500);
        return;
      }
    }

    const resolvedStatus =
      !isNowCompletedOrConfirmed && finalStatus === 'PENDING' && cleanSchedDate
        ? 'SCHEDULED'
        : finalStatus;

    // Build field-by-field Before -> After diff for Transaction Log
    const fieldDiffs = [];
    if ((editingSitting.stage_title || '') !== sitStageTitle.trim()) {
      fieldDiffs.push({ field: 'stage_title', before: editingSitting.stage_title, after: sitStageTitle.trim() });
    }
    if (editingSitting.status !== resolvedStatus) {
      fieldDiffs.push({ field: 'status', before: editingSitting.status, after: resolvedStatus });
    }
    if ((editingSitting.scheduled_date || '') !== (cleanSchedDate || '')) {
      fieldDiffs.push({ field: 'scheduled_date', before: editingSitting.scheduled_date || 'Unscheduled', after: cleanSchedDate || 'Unscheduled' });
    }
    if ((editingSitting.doctor_clinical_notes || '') !== sitClinicalNotes.trim()) {
      fieldDiffs.push({ field: 'doctor_clinical_notes', before: editingSitting.doctor_clinical_notes || '(empty)', after: sitClinicalNotes.trim() });
    }
    if (Number(editingSitting.planned_installment || 0) !== Number(sitInstallment || 0)) {
      fieldDiffs.push({ field: 'planned_installment', before: editingSitting.planned_installment, after: Number(sitInstallment || 0) });
    }

    const updatedSit = {
      ...editingSitting,
      stage_title: sitStageTitle.trim(),
      status: resolvedStatus,
      scheduled_date: cleanSchedDate || (isNowCompletedOrConfirmed ? cleanCompDate : null),
      completed_date: isNowCompletedOrConfirmed ? cleanCompDate : null,
      doctor_clinical_notes: sitClinicalNotes.trim(),
      next_sitting_date: sitNextDate || null,
      planned_installment: Number(sitInstallment || 0),
      performed_by_doctor_name: currentUser?.role === 'DOCTOR' ? currentUser.full_name : editingSitting.performed_by_doctor_name,
      clinical_logged_at: editingSitting.clinical_logged_at || nowIso,
      process_confirmed: isNowCompletedOrConfirmed ? true : Boolean(editingSitting.process_confirmed),
      confirmed_at: isNowCompletedOrConfirmed ? (editingSitting.confirmed_at || nowIso) : editingSitting.confirmed_at || null,
      admin_unlocked_for_doctor: confirmAndLock ? false : editingSitting.admin_unlocked_for_doctor,
      updated_at: nowIso
    };

    await db.treatment_sittings.put(updatedSit);
    await syncEngine.queueChange('treatment_sittings', updatedSit.id, 'UPDATE', updatedSit);

    // Re-sequence all sittings chronologically so any date moved between two existing sittings goes right between them!
    let orderedPlanSits = await resequencePlanSittingsAndSync({
      planId: editingSitting.treatment_plan_id,
      db,
      syncEngine
    });
    const savedOrderedSit = orderedPlanSits.find((s) => s.id === updatedSit.id) || updatedSit;

    // If completed and Next Recall Date was specified, populate next unscheduled sitting (if blank) and re-sync!
    if (isNowCompletedOrConfirmed && sitNextDate) {
      const nextSit = orderedPlanSits.find((s) => s.sitting_number === savedOrderedSit.sitting_number + 1);
      if (nextSit && nextSit.status !== 'COMPLETED' && !nextSit.scheduled_date) {
        await db.treatment_sittings.update(nextSit.id, {
          scheduled_date: sitNextDate,
          status: 'SCHEDULED',
          updated_at: nowIso
        });
        orderedPlanSits = await resequencePlanSittingsAndSync({
          planId: editingSitting.treatment_plan_id,
          db,
          syncEngine
        });
      } else if (!nextSit) {
        // Post-treatment review follow-up after final sitting
        const fupId = `fup-review-${editingSitting.treatment_plan_id}`;
        const fupRecord = {
          id: fupId,
          patient_id: editingSitting.patient_id,
          case_file_id: editingSitting.case_file_id,
          treatment_plan_id: editingSitting.treatment_plan_id,
          sitting_id: savedOrderedSit.id,
          doctor_id: editingSitting.doctor_id,
          branch_id: editingSitting.branch_id,
          specialty: editingSitting.specialty,
          due_date: sitNextDate,
          next_call_date: sitNextDate,
          next_call_time: '10:00',
          reason: `Post-Treatment Review after ${savedOrderedSit.stage_title}`,
          status: 'PENDING',
          call_outcome: 'NOT_CALLED',
          doctor_notes: sitClinicalNotes.trim() || 'Post-treatment clinical review scheduled by doctor.',
          reception_notes: '',
          updated_at: nowIso
        };
        await db.follow_ups.put(fupRecord);
        await syncEngine.queueChange('follow_ups', fupId, 'INSERT', fupRecord);
      }
    }

    const doneCount = orderedPlanSits.filter((s) => s.status === 'COMPLETED').length;
    if (orderedPlanSits.length > 0 && doneCount >= orderedPlanSits.length) {
      await db.case_files.update(editingSitting.case_file_id, {
        status: 'COMPLETED',
        updated_at: nowIso
      });
    }

    const movedPositionNote =
      savedOrderedSit.sitting_number !== editingSitting.sitting_number
        ? ` (Re-sequenced chronologically from #${editingSitting.sitting_number} to #${savedOrderedSit.sitting_number})`
        : '';

    const logType = lockInfo.isLockedForDoctor && isAdminUser
      ? 'ADMIN_OVERRIDE_EDIT'
      : isNowCompletedOrConfirmed
        ? 'PROCEDURE_CONFIRMED_LOCKED'
        : lockInfo.isAdminUnlocked
          ? 'DOCTOR_EDIT_UNDER_ADMIN_UNLOCK'
          : 'SITTING_UPDATED';

    await appendCaseTransactionLog(editingSitting.case_file_id, {
      action_type: logType,
      summary: isNowCompletedOrConfirmed
        ? `Confirmed & Completed Sitting #${savedOrderedSit.sitting_number} ("${savedOrderedSit.stage_title}")${movedPositionNote} — Sitting is now LOCKED.`
        : `Updated Sitting #${savedOrderedSit.sitting_number} ("${savedOrderedSit.stage_title}") [${resolvedStatus}]${movedPositionNote}.`,
      reason: sitAdminOverrideReason.trim() || (lockInfo.isAdminUnlocked ? editingSitting.unlock_reason : null),
      changes: fieldDiffs
    });

    setEditingSitting(null);
    await loadAllClinicalData();
    showToast(
      isNowCompletedOrConfirmed
        ? `Sitting #${savedOrderedSit.sitting_number} Confirmed, Completed & Locked!`
        : savedOrderedSit.sitting_number !== editingSitting.sitting_number
          ? `Sitting scheduled on ${formatDate(cleanSchedDate)} & automatically placed at Sitting #${savedOrderedSit.sitting_number}!`
          : `Sitting #${savedOrderedSit.sitting_number} progress saved.`,
      'success'
    );
  };

  // Save or Reset Flexible Patient Payment Plan on a Treatment Plan
  const handleSaveCasePaymentPlan = async (plan, paymentPlanPayload) => {
    if (!plan) return;
    const nowIso = new Date().toISOString();
    const updatedPlan = {
      ...plan,
      payment_plan: paymentPlanPayload,
      updated_at: nowIso
    };
    await db.treatment_plans.put(updatedPlan);
    await syncEngine.queueChange('treatment_plans', plan.id, 'UPDATE', updatedPlan);

    await appendCaseTransactionLog(plan.case_file_id, {
      action_type: 'PAYMENT_PLAN_UPDATED',
      summary: paymentPlanPayload
        ? `Configured ${paymentPlanPayload.mode === 'EQUAL_MONTHLY' ? 'Equal Monthly' : 'Custom Monthly'} Payment Plan for ${plan.plan_number} (${paymentPlanPayload.installments.length} installments totaling ${formatCurrency(paymentPlanPayload.total_amount)})`
        : `Reset Payment Plan for ${plan.plan_number} back to Standard Per-Sitting billing`
    });

    setPaymentPlanTarget(null);
    await loadAllClinicalData();
    showToast(
      paymentPlanPayload
        ? `Payment Plan saved for ${plan.plan_number} (${paymentPlanPayload.installments.length} scheduled payments)!`
        : `Payment Plan reset to standard per-sitting billing for ${plan.plan_number}.`,
      'success'
    );
  };

  // Quick Record Split Payment Collection from Case File & Immediately Lock Billed Sitting(s)
  const handleQuickCollectPayment = async (e) => {
    e.preventDefault();
    if (!collectTargetPlan) return;

    const validation = buildValidatedPaymentSplits(collectSplits, currentUser);
    if (!validation.ok) {
      showToast(validation.error, 'error', 5500);
      return;
    }

    const {
      persistedSplits,
      directTotal,
      insuranceTotal,
      grandTotal,
      primaryMethodLabel
    } = validation;

    const receiptNo = await generateDocumentCode('RCP', 'collections', 'receipt_number', collectTargetPlan.branch_id);
    const colId = `col-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const isPlanAdvanceOnly = collectSittingId === 'PLAN_ADVANCE';
    const specificSitId =
      collectSittingId && collectSittingId !== 'ALL_COMPLETED' && collectSittingId !== 'PLAN_ADVANCE'
        ? collectSittingId
        : null;

    // Guard against completing & locking a specific sitting out of sequential/date order!
    const planSits = sittings.filter((s) => s.treatment_plan_id === collectTargetPlan.id);
    if (specificSitId) {
      const targetSitObj = planSits.find((s) => s.id === specificSitId);
      if (targetSitObj && targetSitObj.status !== 'COMPLETED') {
        const check = validateSittingCompletionOrder(targetSitObj, planSits);
        if (!check.canComplete) {
          showToast(
            `${check.reason} Choose "Plan Advance / Installment Only (Do Not Complete Pending Sitting)" if collecting an advance payment.`,
            'error',
            6500
          );
          return;
        }
      }
    }

    const primaryRef =
      persistedSplits
        .map((sp) => sp.reference_no || sp.preauth_code)
        .filter(Boolean)
        .join(' / ') || null;

    const colRecord = {
      id: colId,
      receipt_number: receiptNo,
      patient_id: collectTargetPlan.patient_id,
      case_file_id: collectTargetPlan.case_file_id,
      treatment_plan_id: collectTargetPlan.id,
      sitting_id: specificSitId,
      doctor_id: collectTargetPlan.doctor_id,
      branch_id: collectTargetPlan.branch_id,
      specialty: collectTargetPlan.specialty,
      payment_date: today,
      payment_method: primaryMethodLabel,
      payment_splits: persistedSplits,
      amount: grandTotal,
      direct_amount: directTotal,
      insurance_amount: insuranceTotal,
      reference_no: primaryRef,
      collected_by_id: currentUser?.id || null,
      collected_by_name: currentUser?.full_name || 'Clinic Staff',
      admin_approval: 'APPROVED',
      notes: collectNotes.trim() || `Installment payment for ${collectTargetPlan.plan_number} (${collectTargetPlan.title})`,
      created_at: nowIso,
      updated_at: nowIso
    };

    await db.collections.put(colRecord);
    await syncEngine.queueChange('collections', colId, 'INSERT', colRecord);

    // Recalculate realized paid vs Insurance Not Received Till Date & Customer Outstanding!
    const recalc = await recalculateAndPersistPlanFinancials({
      planId: collectTargetPlan.id,
      db,
      syncEngine
    });
    const newPaid = recalc?.summary?.realizedPaidAmount ?? Number(collectTargetPlan.paid_amount || 0);
    const newBal = recalc?.summary?.customerOutstanding ?? Number(collectTargetPlan.balance_amount || 0);

    // Mark target sitting (or all completed sittings of this plan) as Billed & Locked!
    const lockedLabels = [];
    if (!isPlanAdvanceOnly) {
      for (const ps of planSits) {
        if (specificSitId ? ps.id === specificSitId : ps.status === 'COMPLETED') {
          await db.treatment_sittings.update(ps.id, {
            status: 'COMPLETED',
            completed_date: ps.completed_date || today,
            process_confirmed: true,
            confirmed_at: ps.confirmed_at || nowIso,
            is_billed: true,
            billed_at: nowIso,
            billed_receipt_no: receiptNo,
            admin_unlocked_for_doctor: false,
            updated_at: nowIso
          });
          lockedLabels.push(`Sitting #${ps.sitting_number}`);
        }
      }
    }

    // Recalculate completed count if a specific sitting was completed & billed together
    const refreshedPlanSits = await db.treatment_sittings
      .where('treatment_plan_id')
      .equals(collectTargetPlan.id)
      .toArray();
    await db.treatment_plans.update(collectTargetPlan.id, {
      completed_sittings: refreshedPlanSits.filter((s) => s.status === 'COMPLETED').length
    });

    const methodSummaryLabel = formatReceiptMethodLabel(colRecord);
    await appendCaseTransactionLog(collectTargetPlan.case_file_id, {
      action_type: 'BILLED_AND_LOCKED',
      summary: `Recorded Receipt ${receiptNo} (${formatCurrency(grandTotal)} via ${methodSummaryLabel}${
        insuranceTotal > 0 ? ` — Insurance ${formatCurrency(insuranceTotal)} pending reconciliation` : ''
      }) for Plan ${collectTargetPlan.plan_number}${lockedLabels.length > 0 ? `. Locked ${lockedLabels.join(', ')}.` : ''}`,
      changes: [
        { field: 'paid_amount', before: collectTargetPlan.paid_amount, after: newPaid },
        { field: 'balance_amount', before: collectTargetPlan.balance_amount, after: newBal }
      ]
    });

    setCollectTargetPlan(null);
    setCollectSittingId('ALL_COMPLETED');
    setCollectSplits([createDefaultSplitLine('', 'CASH')]);
    setCollectNotes('');
    await loadAllClinicalData();
    setCaseReceiptPreview(colRecord);

    if (insuranceTotal > 0) {
      showToast(
        `Receipt ${receiptNo} issued! Direct: ${formatCurrency(directTotal)} settled. Insurance: ${formatCurrency(
          insuranceTotal
        )} stays in Customer Outstanding ("Insurance Amount Not Received Till Date") until reconciled.`,
        'info',
        6500
      );
    } else {
      showToast(`Receipt ${receiptNo} (${formatCurrency(grandTotal)} • ${methodSummaryLabel}) recorded & completed sitting(s) locked!`, 'success');
    }
  };

  const editingSittingPlan = editingSitting
    ? treatmentPlans.find((p) => p.id === editingSitting.treatment_plan_id)
    : null;
  const editingLockState = editingSitting
    ? evaluateSittingLock(editingSitting, editingSittingPlan, collections)
    : null;
  const editingPlanSittings = useMemo(
    () =>
      editingSitting
        ? orderPlanSittingsChronologically(
            sittings.filter((s) => s.treatment_plan_id === editingSitting.treatment_plan_id)
          )
        : [],
    [editingSitting, sittings]
  );
  const editingCompletionCheck = useMemo(
    () =>
      editingSitting
        ? validateSittingCompletionOrder(
            editingSitting,
            editingPlanSittings,
            sitScheduledDate,
            sitCompletedDate
          )
        : null,
    [editingSitting, editingPlanSittings, sitScheduledDate, sitCompletedDate]
  );

  const addSittingPreview = useMemo(() => {
    if (!addingSittingPlan) return null;
    const existing = orderPlanSittingsChronologically(
      sittings.filter((s) => s.treatment_plan_id === addingSittingPlan.id)
    );
    return previewInsertedSittingPosition(existing, newSitScheduledDate);
  }, [addingSittingPlan, sittings, newSitScheduledDate]);

  return (
    <div className="space-y-4">
      {!activePatient ? (
        /* =====================================================================
           MODE 1: ALL PATIENT CASE FILES DIRECTORY (SELECT A PATIENT CASE FILE)
           ===================================================================== */
        <>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            {/* Doctor Assigned Scope Row when logged in as a Doctor */}
            {loggedInDoctorRecord && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase text-slate-500">
                    Doctor View ({loggedInDoctorRecord.name}):
                  </span>
                  {[
                    { id: 'MY_CASES', label: '👨‍⚕️ My Assigned Patients' },
                    { id: 'OTHER_DOCTORS', label: '👥 Other Doctors' },
                    { id: 'ALL_CASES', label: '🌐 All Clinic Patients' }
                  ].map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setDoctorCaseScope(sc.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer border ${
                        doctorCaseScope === sc.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOnlyTodayScheduledCases((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer border ${
                      onlyTodayScheduledCases
                        ? 'bg-[#1C8DCD] text-white border-[#1C8DCD]'
                        : 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                    }`}
                  >
                    📅 Today's Scheduled Only
                  </button>
                </div>
                <span className="text-[11px] text-slate-400">
                  Typing in Search automatically searches across all clinic patients
                </span>
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSpecialtyFilter('ALL')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  specialtyFilter === 'ALL'
                    ? 'bg-[#0a2540] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                All Cases ({caseFiles.length})
              </button>
              <button
                onClick={() => setSpecialtyFilter('DENTAL')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  specialtyFilter === 'DENTAL'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900'
                }`}
              >
                🦷 Dental / RCT / Implants ({caseFiles.filter((c) => c.specialty !== 'ORTHO').length})
              </button>
              <button
                onClick={() => setSpecialtyFilter('ORTHO')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  specialtyFilter === 'ORTHO'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-900'
                }`}
              >
                😁 Orthodontics Multi-Sitting ({caseFiles.filter((c) => c.specialty === 'ORTHO').length})
              </button>
              <button
                onClick={() => setSpecialtyFilter('UNSCHEDULED_PLANS')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                  specialtyFilter === 'UNSCHEDULED_PLANS'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : unscheduledPlanItems.length > 0
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Unscheduled Plans — Action Required ({unscheduledPlanItems.length})</span>
              </button>
              <button
                onClick={() => setActiveTab('services')}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
                title="Add, Edit or Disable Master Treatment Plans & Pricing"
              >
                ⚙ Master Plans & Pricing
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient, CPR, case #..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium outline-none focus:border-orange-500"
                />
              </div>
              <button
                onClick={() => handleOpenCaseModal(null)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0a2540] to-[#163a5f] hover:from-orange-600 hover:to-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Open New Case File</span>
              </button>
            </div>
            </div>
          </div>

          {/* ADMIN & DOCTOR ALERT BANNER WHEN UNSCHEDULED TREATMENT PLANS EXIST */}
          {unscheduledPlanItems.length > 0 && specialtyFilter !== 'UNSCHEDULED_PLANS' && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200">
                    {unscheduledPlanItems.length} Assigned Treatment Plan{unscheduledPlanItems.length > 1 ? 's' : ''} Have Unscheduled Sittings — Doctor / Admin Action Needed
                  </h4>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                    {unscheduledPlanItems.reduce((sum, i) => sum + i.unscheduledCount, 0)} sitting(s) are currently lying without due dates. Specify sitting dates so the Receptionist / Caller can follow up on time.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSpecialtyFilter('UNSCHEDULED_PLANS')}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold shrink-0 cursor-pointer"
              >
                Review & Specify Dates ({unscheduledPlanItems.length})
              </button>
            </div>
          )}

          {specialtyFilter === 'UNSCHEDULED_PLANS' ? (
            /* ===============================================================
               ADMIN & DOCTOR ACTION LIST: UNSCHEDULED TREATMENT PLANS
               =============================================================== */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/70 shadow-xs overflow-hidden">
              <div className="p-4 bg-rose-50/70 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-rose-600 text-white">
                    DOCTOR & ADMIN ACTION LIST
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                    Unscheduled Treatment Plans — Sitting Dates Not Specified ({visibleUnscheduledPlans.length})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Assign due dates for remaining sittings so the Caller / Receptionist knows when each stage of the Treatment Plan is due.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {currentUser?.doctor_id && (
                    <>
                      <button
                        onClick={() => setUnscheduledDoctorFilter('ALL')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                          unscheduledDoctorFilter === 'ALL'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        All Branch Plans ({unscheduledPlanItems.length})
                      </button>
                      <button
                        onClick={() => setUnscheduledDoctorFilter('MINE')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                          unscheduledDoctorFilter === 'MINE'
                            ? 'bg-rose-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        My Plans Only
                      </button>
                    </>
                  )}
                </div>
              </div>

              {visibleUnscheduledPlans.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-sm font-black text-slate-800 dark:text-white">
                    All Active Treatment Plans Have Scheduled Sitting Dates!
                  </p>
                  <p className="text-xs text-slate-500">
                    Zero treatment plans are waiting without a schedule.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 text-[11px] font-black uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-3 px-4">Patient & File</th>
                        <th className="py-3 px-4">Assigned Doctor</th>
                        <th className="py-3 px-4">Treatment Plan & Missing Schedule</th>
                        <th className="py-3 px-4">Waiting</th>
                        <th className="py-3 px-4">Plan Balance</th>
                        <th className="py-3 px-4 text-right">Action Required</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {visibleUnscheduledPlans.map((item) => (
                        <tr key={item.plan.id} className="hover:bg-rose-50/30 dark:hover:bg-slate-800/50">
                          <td className="py-3.5 px-4">
                            <div className="font-extrabold text-slate-900 dark:text-white">
                              {item.patient?.full_name_en || 'Patient'}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {item.patient?.file_number || '-'} • {item.patient?.phone || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase mr-1.5 ${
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
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-black text-blue-700 dark:text-blue-400">
                                {item.plan.plan_number}
                              </span>
                              <span className="font-extrabold text-slate-900 dark:text-white">
                                {item.plan.title}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 text-[10px] font-black">
                                ⚠ {item.unscheduledCount} of {item.totalSittings} Sittings Unscheduled
                              </span>
                              {item.isSuggestedOnly && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Suggested — Not Yet Approved
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                              {item.daysWaiting === 0 ? 'Today' : `${item.daysWaiting}d without schedule`}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono font-black text-rose-600 dark:text-rose-400">
                            {formatCurrency(item.plan.balance_amount)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenEditPlan(item.plan)}
                                className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                              >
                                <Calendar className="w-3.5 h-3.5" />
                                <span>Specify Sitting Dates</span>
                              </button>
                              <button
                                onClick={() => {
                                  setFocusedPatientIdOverride(item.plan.patient_id);
                                  setSelectedCaseId(item.plan.case_file_id);
                                  setCaseWorkspaceTab('PLANS');
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                Case File
                              </button>
                              <button
                                onClick={() => handleToggleDisablePlan(item.plan)}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 text-slate-600 hover:text-rose-700 text-[11px] font-bold cursor-pointer"
                                title="Disable this Treatment Plan"
                              >
                                Disable
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : filteredCases.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center text-xs text-slate-500 space-y-3">
              <Stethoscope className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No case files match this filter.</p>
              <button
                onClick={() => handleOpenCaseModal(null)}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold cursor-pointer"
              >
                + Open New Case File
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredCases.map((cf) => {
                const pt = patientsMap[cf.patient_id];
                const cfPlans = treatmentPlans.filter((p) => p.case_file_id === cf.id);
                const totalSits = cfPlans.reduce((s, p) => s + Number(p.total_sittings || 0), 0);
                const doneSits = cfPlans.reduce((s, p) => s + Number(p.completed_sittings || 0), 0);

                return (
                  <div
                    key={cf.id}
                    onClick={() => {
                      setFocusedPatientIdOverride(cf.patient_id);
                      setSelectedCaseId(cf.id);
                    }}
                    className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[#1C8DCD] hover:shadow-md transition cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          cf.specialty === 'ORTHO'
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300'
                            : 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                        }`}>
                          {cf.specialty === 'ORTHO' ? '😁 ORTHO' : '🦷 DENTAL'}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-slate-500">{cf.case_number}</span>
                      </div>

                      <div className="flex items-start gap-2.5 mt-2.5">
                        <img
                          src={pt?.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80'}
                          alt={pt?.full_name_en || 'Patient'}
                          className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shadow-2xs shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                              {pt?.full_name_en || 'Patient'}
                            </span>
                            {pt && <GenderBadge gender={resolvePersonGender(pt)} size="xs" compact={true} />}
                          </div>
                          <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 truncate">
                            File: {pt?.file_number || '-'} • CPR: {pt?.cpr_number || '-'}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-2">
                        {cf.chief_complaint}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium truncate">{cf.doctor_name}</span>
                      <span className="font-bold text-orange-600 dark:text-orange-400 shrink-0 flex items-center gap-1">
                        <span>{doneSits}/{totalSits} Sittings</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* =====================================================================
           MODE 2: SINGLE-PATIENT CASE FILE WORKSPACE (NO OTHER PATIENTS SHOWN!)
           Left Side: Next Appointment + Last Visit Timeline + Payments + Attachments
           ===================================================================== */
        <>
          {/* Single-Patient Top Navigation Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleBackToAllCaseFiles}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Case Files</span>
              </button>

              <span className="px-3 py-1.5 rounded-xl bg-[#1C8DCD]/10 dark:bg-[#1C8DCD]/20 text-[#1C8DCD] dark:text-sky-300 text-xs font-extrabold border border-[#1C8DCD]/25">
                {activePatient.full_name_en} • {activePatient.file_number}
              </span>

              {/* Switcher ONLY if THIS SAME PATIENT has multiple Case Files (e.g. Dental + Ortho) */}
              {samePatientCases.length > 1 && (
                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400">Patient's Cases:</span>
                  {samePatientCases.map((ownCf) => (
                    <button
                      key={ownCf.id}
                      type="button"
                      onClick={() => setSelectedCaseId(ownCf.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                        activeCase?.id === ownCf.id
                          ? 'bg-orange-600 text-white shadow-2xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {ownCf.specialty === 'ORTHO' ? '😁' : '🦷'} {ownCf.case_number}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleOpenCaseModal(null)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0a2540] to-[#163a5f] hover:from-orange-600 hover:to-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ New Case for {activePatient.full_name_en.split(' ')[0]}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT SIDEBAR: EXCLUSIVELY THIS PATIENT'S NEXT APPT, LAST VISIT TIMELINE, PAYMENT HISTORY & ADDED ATTACHMENTS */}
            <div className="lg:col-span-3 space-y-3.5">
              <PatientClinicalSidebar
                patient={activePatient}
                refreshKey={sidebarRefreshTick}
                onUploadClick={() => {
                  if (activeCase) {
                    if (caseWorkspaceTab !== 'ALL' && caseWorkspaceTab !== 'VITALS_FILES') {
                      setCaseWorkspaceTab('VITALS_FILES');
                    }
                    setCaseVitalsTrigger({ type: 'UPLOAD', nonce: Date.now() });
                  } else if (onOpenPatientFile) {
                    onOpenPatientFile(activePatient.id);
                  }
                }}
                onCollectClick={
                  activeCasePlans.length > 0
                    ? () => {
                        const targetPlan =
                          activeCasePlans.find((p) => Number(p.balance_amount || 0) > 0) || activeCasePlans[0];
                        setCollectTargetPlan(targetPlan);
                        setCollectSittingId('ALL_COMPLETED');
                        setCollectAmount(String(targetPlan.balance_amount || ''));
                      }
                    : null
                }
              />
            </div>

            {/* RIGHT WORKSPACE: CASE HEADER + 3D/ANATOMICAL DENTAL CHART + MULTI-SITTING LOCK TRACKER + TRANSACTION LOG */}
            <div className="lg:col-span-9 space-y-4">
              {!activeCase ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
                  <Stethoscope className="w-10 h-10 text-[#1C8DCD] mx-auto" />
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    No Dental / Ortho Case File Opened Yet for {activePatient.full_name_en}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Open a Dental or Orthodontic Case File to chart procedures on the 3D Odontogram and track multi-sitting treatments.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenCaseModal(null)}
                    className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Open First Case File for {activePatient.full_name_en}</span>
                  </button>
                </div>
              ) : (
                <>
              {/* Case File Header Banner */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-start gap-4">
                    <img
                      src={activePatient?.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=160&auto=format&fit=crop&q=80'}
                      alt={activePatient?.full_name_en || 'Patient'}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-slate-200 dark:border-slate-700 shadow-sm shrink-0"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase ${
                          activeCase.specialty === 'ORTHO'
                            ? 'bg-orange-600 text-white'
                            : 'bg-[#0a2540] text-white'
                        }`}>
                          {activeCase.specialty === 'ORTHO' ? '😁 ORTHODONTIC CASE FILE' : '🦷 DENTAL CLINICAL CASE FILE'}
                        </span>
                        <span className="font-mono text-xs font-extrabold text-orange-600 dark:text-orange-400">
                          {activeCase.case_number}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                          {activeCase.status}
                        </span>
                        {activePatient && (
                          <>
                            <DepartmentBadge department={patientDepartmentMap[activePatient.id] || activeCase.specialty} size="xs" />
                            <GenderBadge gender={resolvePersonGender(activePatient)} size="xs" />
                          </>
                        )}
                      </div>

                      <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-2">
                        {activePatient?.full_name_en || 'Unknown Patient'}{' '}
                        {activePatient?.full_name_ar && (
                          <span className="text-sm font-semibold text-slate-500">({activePatient.full_name_ar})</span>
                        )}
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 mt-1">
                        <span><strong>File:</strong> {activePatient?.file_number}</span>
                        <span>• <strong>CPR:</strong> {activePatient?.cpr_number || 'N/A'}</span>
                        <span>• <strong>Phone:</strong> {activePatient?.phone}</span>
                        <span>• <strong>Lead Doctor:</strong> {activeCase.doctor_name}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (caseWorkspaceTab !== 'ALL' && caseWorkspaceTab !== 'VITALS_FILES') {
                          setCaseWorkspaceTab('VITALS_FILES');
                        }
                        setCaseVitalsTrigger({ type: 'UPLOAD', nonce: Date.now() });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                      title="Upload OPG / IOPA / CBCT X-Rays, Intraoral Photos, PDFs, or Reports directly from this Case File"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload X-Ray / File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (caseWorkspaceTab !== 'ALL' && caseWorkspaceTab !== 'VITALS_FILES') {
                          setCaseWorkspaceTab('VITALS_FILES');
                        }
                        setCaseVitalsTrigger({ type: 'VITALS', nonce: Date.now() });
                      }}
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                      title="Record Patient Vitals inside this Case File"
                    >
                      <Activity className="w-4 h-4" />
                      <span>Log Vitals</span>
                    </button>
                    {onOpenPatientFile && activeCase?.patient_id && (
                      <button
                        type="button"
                        onClick={() => onOpenPatientFile(activeCase.patient_id)}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                        title="Open Full Patient File (Demographics, Vitals & All X-Rays)"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#1C8DCD]" />
                        <span>Patient File</span>
                      </button>
                    )}
                    <button
                      onClick={handleOpenSuggestPlan}
                      className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Suggest Treatment Plan</span>
                    </button>
                    <button
                      onClick={() => handleOpenCaseModal(activeCase)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 cursor-pointer"
                      title="Edit Case File"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteCaseFile(activeCase)}
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 cursor-pointer"
                      title="Delete Case File"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Clinical Findings & Selected FDI Teeth */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
                    <span className="font-extrabold uppercase text-[10px] tracking-wider text-slate-400 block mb-1">
                      Chief Complaint & Clinical Diagnosis
                    </span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{activeCase.chief_complaint}</p>
                    {activeCase.clinical_diagnosis && (
                      <p className="text-blue-700 dark:text-blue-300 font-bold mt-1">
                        Dx: {activeCase.clinical_diagnosis}
                      </p>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
                    <span className="font-extrabold uppercase text-[10px] tracking-wider text-slate-400 block mb-1">
                      Charted FDI Teeth / Arch & Governance Rules
                    </span>
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {(activeCase.selected_teeth || []).length > 0 ? (
                        activeCase.selected_teeth.map((t) => (
                          <span key={t} className="px-2 py-0.5 rounded bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 font-mono font-black text-[11px]">
                            #{t}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-500">Full Arch / General Exam</span>
                      )}
                      {activeCase.ortho_appliance_type && (
                        <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-bold text-[11px]">
                          {activeCase.ortho_appliance_type.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-rose-500 shrink-0" />
                      <span>Sittings lock upon Billing, Confirmation, or after 24h • Admin Unlock & Transaction Log Active</span>
                    </p>
                  </div>
                </div>

                {/* Workspace Section Navigation Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {[
                    { id: 'ALL', label: '⚡ Full Case Workspace' },
                    { id: 'CHART', label: '🦷 Dental Chart (Original + 3D)' },
                    { id: 'PLANS', label: `📋 Plans & Sittings (${activeCasePlans.length})` },
                    { id: 'VITALS_FILES', label: `🩻 Vitals, X-Rays & Uploads (${activePatientAttachments.length + activePatientVitals.length})` },
                    { id: 'LOGS', label: `📜 Transaction & Lock Logs (${activeCaseLogs.length})` }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCaseWorkspaceTab(tab.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        caseWorkspaceTab === tab.id
                          ? 'bg-[#1C8DCD] text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* SECTION 1: FULL PATIENT DENTAL CHART (ORIGINAL ANATOMICAL + 3D VIEW + PATIENT IMAGES) */}
              {(caseWorkspaceTab === 'ALL' || caseWorkspaceTab === 'CHART') && (
                <Dental3DOdontogramChart
                  patient={activePatient}
                  activeCase={activeCase}
                  currentUser={currentUser}
                  isAdminUser={isAdminUser}
                  patientAttachments={activePatientAttachments}
                  onTriggerUploadImage={() => {
                    if (caseWorkspaceTab !== 'ALL') {
                      setCaseWorkspaceTab('ALL');
                    }
                    setCaseVitalsTrigger({ type: 'UPLOAD', nonce: Date.now() });
                  }}
                  onSavePatientChart={handleSavePatientDentalChart}
                  onToggleAdminChartUnlock={handleToggleAdminChartUnlock}
                  showPromptPopup={showPromptPopup}
                />
              )}

              {/* SECTION 2: TREATMENT PLANS & MULTI-SITTING LOCK TRACKER */}
              {(caseWorkspaceTab === 'ALL' || caseWorkspaceTab === 'PLANS') && (
                <>
                  {activeCasePlans.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
                      <Layers className="w-10 h-10 text-orange-500 mx-auto" />
                      <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                        No Treatment Plan Suggested Yet
                      </h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Suggest a multi-sitting Dental (e.g. 3–4 Sitting Root Canal, Implant, Crown) or Orthodontic (12-Sitting Braces/Aligners) plan.
                      </p>
                      <button
                        onClick={handleOpenSuggestPlan}
                        className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>Suggest First Treatment Plan</span>
                      </button>
                    </div>
                  ) : (
                    activeCasePlans.map((plan) => {
                      const planSittings = orderPlanSittingsChronologically(
                        sittings.filter((s) => s.treatment_plan_id === plan.id)
                      );
                      const planCollections = collections.filter((c) => c.treatment_plan_id === plan.id);
                      const planFin = computePlanFinancialSummary(plan, planCollections);
                      const paymentPlanProgress = computePaymentPlanProgress(plan, planFin.realizedPaidAmount);
                      const firstUnfinishedSitting = planSittings.find((s) => s.status !== 'COMPLETED') || null;
                      const isPlanDisabled = Boolean(plan.is_disabled || plan.clinical_status === 'DISABLED');
                      const unscheduledSittingCount = planSittings.filter(
                        (s) => s.status !== 'COMPLETED' && (!s.scheduled_date || !String(s.scheduled_date).trim())
                      ).length;
                      const pct = plan.total_sittings > 0
                        ? Math.round(((plan.completed_sittings || 0) / plan.total_sittings) * 100)
                        : 0;

                      return (
                        <div
                          key={plan.id}
                          className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden shadow-xs ${
                            isPlanDisabled
                              ? 'border-slate-300 dark:border-slate-700 opacity-70'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {/* Plan Summary Bar */}
                          <div className="p-5 bg-gradient-to-r from-slate-50 to-white dark:from-slate-800/80 dark:to-slate-900 border-b border-slate-200 dark:border-slate-800">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-black text-blue-700 dark:text-blue-400">
                                    {plan.plan_number}
                                  </span>
                                  {isPlanDisabled ? (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 border border-slate-400">
                                      ⛔ DISABLED PLAN
                                    </span>
                                  ) : (
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                      plan.approval_status === 'APPROVED'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300'
                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300'
                                    }`}>
                                      {plan.approval_status === 'APPROVED' ? '✔ APPROVED TREATMENT PLAN' : '⏳ SUGGESTED (AWAITING APPROVAL)'}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold">
                                    {plan.total_sittings} Planned Sittings
                                  </span>
                                  {!isPlanDisabled && unscheduledSittingCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditPlan(plan)}
                                      className="px-2.5 py-0.5 rounded-full bg-rose-100 hover:bg-rose-200 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border border-rose-300 text-[10px] font-black cursor-pointer"
                                    >
                                      ⚠ {unscheduledSittingCount} Unscheduled Sitting{unscheduledSittingCount > 1 ? 's' : ''} — Set Dates
                                    </button>
                                  )}
                                </div>
                                <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-1.5">
                                  {plan.title}
                                </h3>
                                {isPlanDisabled && plan.disabled_reason && (
                                  <p className="text-[11px] font-semibold text-rose-600 mt-0.5">
                                    Disabled Reason: {plan.disabled_reason}
                                  </p>
                                )}
                              </div>

                              {/* Approval, Edit Schedule, Disable or Financial Actions */}
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  onClick={() => handleOpenEditPlan(plan)}
                                  className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                                  title="Edit Plan Pricing, Number of Sittings & Per-Sitting Due Dates"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit Plan & Dates</span>
                                </button>
                                <button
                                  onClick={() => handleToggleDisablePlan(plan)}
                                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                                    isPlanDisabled
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700'
                                  }`}
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  <span>{isPlanDisabled ? 'Enable Plan' : 'Disable'}</span>
                                </button>
                                {!isPlanDisabled && plan.approval_status !== 'APPROVED' ? (
                                  <button
                                    onClick={() => handleApprovePlan(plan)}
                                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>Approve Plan & Generate {plan.total_sittings} Sittings</span>
                                  </button>
                                ) : !isPlanDisabled ? (
                                  <>
                                    <button
                                      onClick={() => {
                                        const nextInstAmt = paymentPlanProgress?.nextDueInstallment?.due_portion;
                                        const suggestAmt =
                                          nextInstAmt && nextInstAmt > 0 && nextInstAmt <= planFin.customerOutstanding
                                            ? nextInstAmt.toFixed(3)
                                            : planFin.unallocatedDirectCopay > 0
                                            ? planFin.unallocatedDirectCopay.toFixed(3)
                                            : planFin.customerOutstanding > 0
                                            ? planFin.customerOutstanding.toFixed(3)
                                            : '';
                                        setCollectTargetPlan(plan);
                                        setCollectSittingId('ALL_COMPLETED');
                                        setCollectSplits([createDefaultSplitLine(suggestAmt, 'CASH')]);
                                        setCollectNotes(
                                          paymentPlanProgress?.nextDueInstallment
                                            ? `${paymentPlanProgress.nextDueInstallment.label} for ${plan.plan_number}`
                                            : ''
                                        );
                                      }}
                                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Wallet className="w-3.5 h-3.5" />
                                      <span>Collect & Bill Sitting</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPaymentPlanTarget(plan)}
                                      className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer border transition ${
                                        paymentPlanProgress
                                          ? 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-2xs'
                                          : 'bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                                      }`}
                                      title="Create or edit flexible Monthly / Custom Payment Plan for this treatment plan"
                                    >
                                      <Calendar className="w-3.5 h-3.5" />
                                      <span>{paymentPlanProgress ? 'Edit Payment Plan' : 'Payment Plan'}</span>
                                    </button>
                                    <button
                                      onClick={() => handleAddExtraSitting(plan)}
                                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                      title="Schedule or insert an additional sitting (automatically placed in chronological date order)"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>+ Insert Sitting</span>
                                    </button>
                                    <button
                                      onClick={() => setActiveTab('follow_ups')}
                                      className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                    >
                                      <PhoneCall className="w-3.5 h-3.5" />
                                      <span>Follow-ups</span>
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </div>

                            {/* Financial & Sitting Metrics Strip */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Approved Net Fee</span>
                                <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                                  {formatCurrency(planFin.approvedAmount)}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Settled & Reconciled Paid</span>
                                <span className="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400">
                                  {formatCurrency(planFin.realizedPaidAmount)}
                                </span>
                                {planFin.insuranceReconciled > 0 && (
                                  <span className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 block">
                                    Incl. Ins Rec: {formatCurrency(planFin.insuranceReconciled)}
                                  </span>
                                )}
                              </div>
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer Outstanding</span>
                                <span className={`font-mono text-sm font-black ${
                                  planFin.customerOutstanding > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                                }`}>
                                  {formatCurrency(planFin.customerOutstanding)}
                                </span>
                                {planFin.insuranceNotReceivedTillDate > 0 && (
                                  <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 block">
                                    ⚠ Insurance Not Received Till Date
                                  </span>
                                )}
                              </div>
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Sitting Progress</span>
                                <span className="text-sm font-black text-orange-600 dark:text-orange-400">
                                  {plan.completed_sittings || 0} / {plan.total_sittings} Done ({pct}%)
                                </span>
                              </div>
                            </div>

                            {/* Flexible Patient Payment Plan Schedule Strip */}
                            {paymentPlanProgress && (
                              <div className="mt-3 p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black uppercase">
                                      {paymentPlanProgress.mode === 'EQUAL_MONTHLY' ? 'Equal Monthly Plan' : 'Custom Payment Plan'}
                                    </span>
                                    <span className="font-extrabold text-indigo-900 dark:text-indigo-200">
                                      {paymentPlanProgress.paidCount} / {paymentPlanProgress.totalCount} Installments Paid
                                    </span>
                                    {paymentPlanProgress.nextDueInstallment && (
                                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                        • Next Due: <strong>{paymentPlanProgress.nextDueInstallment.label}</strong> ({formatCurrency(paymentPlanProgress.nextDueInstallment.due_portion)} on {formatDate(paymentPlanProgress.nextDueInstallment.due_date)})
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {paymentPlanProgress.nextDueInstallment && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCollectTargetPlan(plan);
                                          setCollectSittingId('PLAN_ADVANCE');
                                          setCollectSplits([
                                            createDefaultSplitLine(
                                              paymentPlanProgress.nextDueInstallment.due_portion.toFixed(3),
                                              'CASH'
                                            )
                                          ]);
                                          setCollectNotes(
                                            `${paymentPlanProgress.nextDueInstallment.label} for ${plan.plan_number}`
                                          );
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer"
                                      >
                                        Collect Next ({formatCurrency(paymentPlanProgress.nextDueInstallment.due_portion)})
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setPaymentPlanTarget(plan)}
                                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-[11px] font-extrabold cursor-pointer"
                                    >
                                      Adjust Plan
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {paymentPlanProgress.installments.map((inst) => (
                                    <span
                                      key={inst.id}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                                        inst.status === 'PAID'
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                          : inst.status === 'OVERDUE'
                                          ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                                          : inst.status === 'PARTIAL'
                                          ? 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
                                          : 'bg-white text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'
                                      }`}
                                    >
                                      {inst.status === 'PAID' ? '✔ ' : inst.status === 'OVERDUE' ? '⚠ ' : ''}
                                      {inst.type === 'DOWN_PAYMENT' ? 'Down' : `M${inst.index}`}: {formatCurrency(inst.amount)} ({formatDate(inst.due_date)})
                                      {inst.status === 'PARTIAL' ? ` • Bal ${formatCurrency(inst.due_portion)}` : ''}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Insurance Amount Not Received Till Date Banner */}
                            {planFin.insuranceNotReceivedTillDate > 0 && (
                              <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-start sm:items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                                  <div>
                                    <span className="font-extrabold">
                                      Insurance Amount Not Received Till Date: {formatCurrency(planFin.insuranceNotReceivedTillDate)}
                                    </span>
                                    <span className="text-[11px] block sm:inline sm:ml-2 text-amber-800 dark:text-amber-300">
                                      ({planFin.insuranceConfirmedUnreconciled > 0
                                        ? `Confirmed Insurance Amount: ${formatCurrency(planFin.insuranceConfirmedUnreconciled)}`
                                        : ''
                                      }
                                      {planFin.insuranceConfirmedUnreconciled > 0 && planFin.insurancePendingVerification > 0 ? ' • ' : ''}
                                      {planFin.insurancePendingVerification > 0
                                        ? `Pending Verification: ${formatCurrency(planFin.insurancePendingVerification)}`
                                        : ''
                                      }) — Customer Outstanding clears only after Insurance reconciliation.
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('collections')}
                                  className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                                >
                                  Verify / Reconcile Insurance →
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Multi-Sitting Step-by-Step Timeline with Lock / Delete / Admin Unlock Controls */}
                          {plan.approval_status === 'APPROVED' && (
                            <div className="p-5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                                  <Layers className="w-3.5 h-3.5 text-orange-500" />
                                  Doctor Multi-Sitting Schedule ({planSittings.length} Sittings)
                                </h4>
                                <span className="text-[11px] text-slate-400">
                                  Deletable before Billing • Locks on Billing, Confirmation, or after 24h • Admin can Unlock for Doctor
                                </span>
                              </div>

                              <div className="space-y-2">
                                {planSittings.map((sit) => {
                                  const isDone = sit.status === 'COMPLETED';
                                  const isInProg = sit.status === 'IN_PROGRESS';
                                  const lockState = evaluateSittingLock(sit, plan, collections);
                                  const isNextToComplete = Boolean(
                                    !isDone && firstUnfinishedSitting && firstUnfinishedSitting.id === sit.id
                                  );
                                  const isBlockedByPrevious = Boolean(
                                    !isDone && firstUnfinishedSitting && firstUnfinishedSitting.id !== sit.id
                                  );

                                  return (
                                    <div
                                      key={sit.id}
                                      onClick={() => handleOpenSittingModal(sit)}
                                      className={`p-3.5 rounded-xl border transition flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer ${
                                        isDone
                                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                                          : isInProg || isNextToComplete
                                            ? 'bg-orange-50/70 dark:bg-orange-950/30 border-orange-400 ring-1 ring-orange-400/30'
                                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                                      }`}
                                    >
                                      <div className="flex items-start gap-3">
                                        <div className={`w-8 h-8 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 mt-0.5 ${
                                          isDone
                                            ? 'bg-emerald-600 text-white'
                                            : isInProg || isNextToComplete
                                              ? 'bg-orange-500 text-white'
                                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                        }`}>
                                          #{sit.sitting_number}
                                        </div>
                                        <div>
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                                              {sit.stage_title}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                              isDone
                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200'
                                                : isInProg
                                                  ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/70 dark:text-orange-200'
                                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                            }`}>
                                              {sit.status}
                                            </span>
                                            {isNextToComplete && (
                                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 border border-indigo-300 text-[10px] font-black">
                                                ▶ Next Eligible to Complete
                                              </span>
                                            )}
                                            {isBlockedByPrevious && firstUnfinishedSitting && (
                                              <span
                                                className="px-2 py-0.5 rounded-full bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 text-[10px] font-bold"
                                                title={`Cannot complete until Sitting #${firstUnfinishedSitting.sitting_number} is finished`}
                                              >
                                                ⏳ Complete Sitting #{firstUnfinishedSitting.sitting_number} First
                                              </span>
                                            )}

                                            {/* Lock / Admin Unlock / 24h Countdown Pill */}
                                            {lockState.isAdminUnlocked ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border border-amber-300 text-[10px] font-black">
                                                <Unlock className="w-3 h-3 text-amber-600" />
                                                <span>{lockState.lockBadgeText}</span>
                                              </span>
                                            ) : lockState.isLockedForDoctor ? (
                                              <span
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-800 text-[10px] font-black"
                                                title={lockState.lockDetailReason}
                                              >
                                                <Lock className="w-3 h-3 text-rose-600" />
                                                <span>{lockState.lockBadgeText}</span>
                                              </span>
                                            ) : lockState.remainingWindowText ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200 text-[10px] font-bold">
                                                <Clock className="w-3 h-3" />
                                                <span>{lockState.remainingWindowText}</span>
                                              </span>
                                            ) : null}
                                          </div>

                                          {sit.doctor_clinical_notes && (
                                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                                              🩺 {sit.doctor_clinical_notes}
                                            </p>
                                          )}

                                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                                            {sit.completed_date && (
                                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                                ✔ Completed: {formatDate(sit.completed_date)}
                                              </span>
                                            )}
                                            {!sit.completed_date && sit.scheduled_date && (
                                              <span>📅 Scheduled: {formatDate(sit.scheduled_date)}</span>
                                            )}
                                            {sit.next_sitting_date && (
                                              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                                ➔ Next Recall: {formatDate(sit.next_sitting_date)}
                                              </span>
                                            )}
                                            {sit.billed_receipt_no && (
                                              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold">
                                                Receipt: {sit.billed_receipt_no}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      {/* Action Buttons on Sitting Row */}
                                      <div className="flex flex-wrap items-center gap-1.5 self-end lg:self-center shrink-0" onClick={(e) => e.stopPropagation()}>
                                        {sit.planned_installment > 0 && (
                                          <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300 mr-1">
                                            {formatCurrency(sit.planned_installment)}
                                          </span>
                                        )}

                                        {/* Delete Before Billing Button (Doctor within 24h before confirm/bill, or Admin if unbilled) */}
                                        {!lockState.isBilled && (lockState.canDoctorDelete || isAdminUser) && (
                                          <button
                                            type="button"
                                            onClick={(e) => handleDeleteSitting(sit, plan, e)}
                                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                                            title="Delete Sitting (Allowed before Billing & Confirmation)"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            <span>Delete</span>
                                          </button>
                                        )}

                                        {/* Admin Unlock / Re-Lock Button for Doctor */}
                                        {isAdminUser && lockState.rawLocked && (
                                          lockState.isAdminUnlocked ? (
                                            <button
                                              type="button"
                                              onClick={(e) => handleAdminRelockSitting(sit, e)}
                                              className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border border-amber-300 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                                            >
                                              <Lock className="w-3 h-3" />
                                              <span>Re-Lock</span>
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setUnlockTargetSitting(sit);
                                                setUnlockReasonInput('');
                                              }}
                                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                                              title="Admin Only: Open this locked sitting so the Doctor can make authorized edits"
                                            >
                                              <Unlock className="w-3 h-3" />
                                              <span>Open for Doctor</span>
                                            </button>
                                          )
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => handleOpenSittingModal(sit)}
                                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                            lockState.isLockedForDoctor && !isAdminUser
                                              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                              : 'bg-white dark:bg-slate-800 border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50'
                                          }`}
                                        >
                                          {lockState.isLockedForDoctor && !isAdminUser ? 'View Locked' : 'Update Sitting'}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {/* SECTION 2B: VITALS, X-RAYS & FILE UPLOADS DIRECTLY INSIDE CASE FILE */}
              {(caseWorkspaceTab === 'ALL' || caseWorkspaceTab === 'VITALS_FILES') && activeCase?.patient_id && (
                <VitalsAndAttachmentsManager
                  activePatientId={activeCase.patient_id}
                  caseFileId={activeCase.id}
                  caseNumber={activeCase.case_number}
                  embeddedMode={true}
                  externalTrigger={caseVitalsTrigger}
                  onRecordActivity={async (evt) => {
                    if (evt?.summary) {
                      await appendCaseTransactionLog(activeCase.id, {
                        action_type: evt.type || 'CASE_FILE_ATTACHMENT',
                        summary: evt.summary
                      });
                    }
                    await loadAllClinicalData();
                  }}
                />
              )}

              {/* SECTION 3: IMMUTABLE CASE & SITTING TRANSACTION AUDIT LOG (DATE, TIME, ACTOR & DIFFS) */}
              {(caseWorkspaceTab === 'ALL' || caseWorkspaceTab === 'LOGS') && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-[#1C8DCD]" />
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                        Case, Dental Chart & Sitting Transaction Log ({activeCaseLogs.length} Recorded Events)
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Tracks every Dental Chart mark, Sitting add/edit/delete, Confirmation, Billing lock, and Admin Unlock with Date & Time
                    </span>
                  </div>

                  {activeCaseLogs.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      No transaction logs recorded on this case file yet — every new action will appear here with exact Date, Time, User, and Changes made.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {activeCaseLogs.map((log) => (
                        <div
                          key={log.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded font-mono font-black text-[10px] uppercase ${
                                String(log.action_type).includes('DELETE')
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                  : String(log.action_type).includes('UNLOCK') || String(log.action_type).includes('OVERRIDE')
                                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                                    : String(log.action_type).includes('BILL') || String(log.action_type).includes('CONFIRM')
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                      : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                              }`}>
                                {log.action_type}
                              </span>
                              <span className="font-extrabold text-slate-900 dark:text-white">
                                {log.actor_name}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                                {log.actor_role}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {formatDateTime ? formatDateTime(log.timestamp) : new Date(log.timestamp).toLocaleString()}
                            </span>
                          </div>

                          <p className="font-semibold text-slate-800 dark:text-slate-200">{log.summary}</p>

                          {log.reason && (
                            <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                              Authorization Reason: {log.reason}
                            </p>
                          )}

                          {Array.isArray(log.changes) && log.changes.length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-1.5">
                              {log.changes.map((chg, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-600 dark:text-slate-300"
                                >
                                  <strong>{chg.field}:</strong> {String(chg.before ?? '—')} → <strong className="text-emerald-600 dark:text-emerald-400">{String(chg.after ?? '—')}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* MODAL 1: OPEN / EDIT CASE FILE WITH 32-TOOTH FDI CHART (WIDE CLINICAL MODAL) */}
      {isCaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 sm:p-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[93vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3.5 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-base sm:text-xl text-slate-900 dark:text-white">
                {editingCase ? `Edit Case File ${editingCase.case_number}` : 'Open New Dental / Orthodontic Case File'}
              </h3>
              <button onClick={() => setIsCaseModalOpen(false)} className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCaseFile} className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 min-w-0">
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Patient *</label>
                  <SearchablePatientSelect
                    patients={patients}
                    selectedPatientId={casePatientId}
                    onSelect={(id) => setCasePatientId(id)}
                    patientDepartmentMap={patientDepartmentMap}
                  />
                </div>

                <div className="lg:col-span-5 min-w-0">
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Specialty Department *</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCaseSpecialty('DENTAL')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        caseSpecialty === 'DENTAL'
                          ? 'bg-[#1C8DCD] text-white border-[#1C8DCD] shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      🦷 Dental / RCT
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaseSpecialty('ORTHO')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        caseSpecialty === 'ORTHO'
                          ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      😁 Orthodontics
                    </button>
                  </div>
                </div>
              </div>

              <div className={`grid grid-cols-1 ${caseSpecialty === 'ORTHO' ? 'lg:grid-cols-12' : ''} gap-4`}>
                <div className={caseSpecialty === 'ORTHO' ? 'lg:col-span-7 min-w-0' : 'w-full min-w-0'}>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Attending Doctor *</label>
                  <select
                    value={caseDoctorId}
                    onChange={(e) => setCaseDoctorId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.name} ({d.specialty})</option>
                    ))}
                  </select>
                </div>

                {caseSpecialty === 'ORTHO' && (
                  <div className="lg:col-span-5 min-w-0">
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Ortho Appliance System</label>
                    <select
                      value={caseOrthoAppliance}
                      onChange={(e) => setCaseOrthoAppliance(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="METAL_BRACES">Fixed Metal Braces (MBT/Roth)</option>
                      <option value="CERAMIC_BRACES">Aesthetic Ceramic Braces</option>
                      <option value="INVISALIGN">Invisalign Clear Aligners</option>
                      <option value="ILLUSION_ALIGNERS">Illusion Clear Aligners</option>
                      <option value="RETENTION">Post-Ortho Retention Phase</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Interactive 32-Tooth Adult FDI Selector */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    Quick FDI Tooth Tagging (Detailed 2D + 3D Chart Available Inside Case File)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCaseSelectedTeeth([...FDI_UPPER_RIGHT, ...FDI_UPPER_LEFT, ...FDI_LOWER_RIGHT, ...FDI_LOWER_LEFT])}
                      className="px-2 py-1 rounded bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-bold cursor-pointer"
                    >
                      Select Full Arch
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaseSelectedTeeth([])}
                      className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex justify-end gap-1 flex-wrap">
                    {FDI_UPPER_RIGHT.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTooth(t)}
                        className={`w-7 h-8 rounded-md font-mono text-[11px] font-black border transition cursor-pointer ${
                          caseSelectedTeeth.includes(t)
                            ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-start gap-1 flex-wrap border-l border-slate-300 dark:border-slate-600 pl-2">
                    {FDI_UPPER_LEFT.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTooth(t)}
                        className={`w-7 h-8 rounded-md font-mono text-[11px] font-black border transition cursor-pointer ${
                          caseSelectedTeeth.includes(t)
                            ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-dashed border-slate-300 dark:border-slate-700">
                  <div className="flex justify-end gap-1 flex-wrap">
                    {FDI_LOWER_RIGHT.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTooth(t)}
                        className={`w-7 h-8 rounded-md font-mono text-[11px] font-black border transition cursor-pointer ${
                          caseSelectedTeeth.includes(t)
                            ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-start gap-1 flex-wrap border-l border-slate-300 dark:border-slate-600 pl-2">
                    {FDI_LOWER_LEFT.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTooth(t)}
                        className={`w-7 h-8 rounded-md font-mono text-[11px] font-black border transition cursor-pointer ${
                          caseSelectedTeeth.includes(t)
                            ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Chief Complaint *</label>
                <input
                  type="text"
                  required
                  value={caseComplaint}
                  onChange={(e) => setCaseComplaint(e.target.value)}
                  placeholder="e.g. Severe throbbing pain on lower molar #46 / Anterior crowding seeking braces"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Clinical Diagnosis (ICD-10 / Dental)</label>
                  <input
                    type="text"
                    value={caseDiagnosis}
                    onChange={(e) => setCaseDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Irreversible Pulpitis #46 / Class II Malocclusion"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Clinical Examination Notes</label>
                  <input
                    type="text"
                    value={caseNotes}
                    onChange={(e) => setCaseNotes(e.target.value)}
                    placeholder="Radiographic OPG/IOPA findings, precautions..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCaseModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Patient Case File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGN / EDIT TREATMENT PLAN, PRICING, NO. OF SITTINGS & PER-SITTING DUE DATES */}
      {isPlanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                  {editingPlan
                    ? `Edit Treatment Plan & Sitting Schedule — ${editingPlan.plan_number}`
                    : 'Assign Treatment Plan, Pricing & Sitting Due Dates'}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingPlan
                    ? `${patientsMap[editingPlan.patient_id]?.full_name_en || 'Patient'} • Doctor: ${editingPlan.doctor_name || 'Assigned Doctor'}`
                    : `Case ${activeCase?.case_number} • ${activePatient?.full_name_en}`}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsPlanModalOpen(false);
                  setEditingPlan(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTreatmentPlan} className="space-y-4">
              {!editingPlan && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold uppercase text-slate-500">
                      Select Master Treatment Plan (or Single Clinic Service)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlanModalOpen(false);
                        setActiveTab('services');
                      }}
                      className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      + Manage Master Plans & Pricing Catalog
                    </button>
                  </div>
                  <select
                    value={planTemplateId}
                    onChange={(e) => handleSelectPlanTemplate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <optgroup label="Active Master Treatment Plans (Plans & Services Catalog)">
                      {activeMasterPlanTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          [{t.specialty}] {t.name} ({t.sittings} {Number(t.sittings) === 1 ? 'Sitting' : 'Sittings'}) — BD {Number(t.defaultFee || 0).toFixed(3)}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Individual Clinic Services">
                      {services.filter((s) => s.is_active !== false).map((s) => (
                        <option key={s.id} value={`srv:${s.id}`}>
                          {s.name} ({s.default_sittings || 1} Sitting) — BD {Number(s.price || 0).toFixed(3)}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Treatment Plan Title *</label>
                  <input
                    type="text"
                    required
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">No. of Sittings (1–36) *</label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={planTotalSittings}
                    onChange={(e) => handleSittingCountChange(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-800 text-sm font-black text-orange-700 dark:text-orange-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Target Teeth / Arch</label>
                  <input
                    type="text"
                    value={planTeethInput}
                    onChange={(e) => setPlanTeethInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Gross Plan Fee (BHD)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={planGrossFee}
                    onChange={(e) => setPlanGrossFee(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Discount (BHD)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={planDiscount}
                    onChange={(e) => setPlanDiscount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Plan Clinical Notes</label>
                  <input
                    type="text"
                    value={planNotes}
                    onChange={(e) => setPlanNotes(e.target.value)}
                    placeholder="Instructions for caller / reception..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              {/* PER-SITTING DUE DATES & CALLER SCHEDULE GENERATOR */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-700">
                  <div>
                    <div className="text-xs font-black uppercase text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-orange-600" />
                      <span>Per-Sitting Stages & Due Dates ({planStageTitles.length} Sittings)</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Scheduled dates sync automatically to the Caller Follow-Up Queue. Any sitting left blank enters the <strong>Unscheduled Plans Pool</strong> for Doctor/Admin/Receptionist action.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={planAutoStartDate}
                      onChange={(e) => setPlanAutoStartDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                      title="Sitting 1 Start Date"
                    />
                    <select
                      value={planAutoIntervalDays}
                      onChange={(e) => setPlanAutoIntervalDays(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                      title="Days between sittings"
                    >
                      <option value={0}>Same Day / Manual</option>
                      <option value={3}>Every 3 Days</option>
                      <option value={7}>Every 7 Days (Weekly)</option>
                      <option value={14}>Every 14 Days (2 Weeks)</option>
                      <option value={21}>Every 21 Days (3 Weeks)</option>
                      <option value={28}>Every 28 Days (Monthly Ortho)</option>
                      <option value={30}>Every 30 Days</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAutoFillSittingDates}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      ⚡ Auto-Fill Dates
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllSittingDates}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold cursor-pointer"
                    >
                      Leave Unscheduled
                    </button>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {planStageTitles.map((st, idx) => {
                    const existingSit = editingPlan
                      ? sittings.find(
                          (s) => s.treatment_plan_id === editingPlan.id && s.sitting_number === idx + 1
                        )
                      : null;
                    const isCompleted = existingSit?.status === 'COMPLETED';
                    const dateVal = planSittingDates[idx] || '';

                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-700"
                      >
                        <div className="sm:col-span-1 text-[11px] font-black text-slate-500 px-1">
                          #{idx + 1}
                        </div>
                        <div className="sm:col-span-7">
                          <input
                            type="text"
                            disabled={isCompleted}
                            value={st}
                            onChange={(e) => {
                              const copy = [...planStageTitles];
                              copy[idx] = e.target.value;
                              setPlanStageTitles(copy);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-60"
                          />
                        </div>
                        <div className="sm:col-span-4 flex items-center gap-1.5">
                          <input
                            type="date"
                            disabled={isCompleted}
                            value={dateVal}
                            onChange={(e) => {
                              const copy = [...planSittingDates];
                              copy[idx] = e.target.value;
                              setPlanSittingDates(copy);
                            }}
                            className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold disabled:opacity-60 ${
                              dateVal
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                            }`}
                          />
                          {isCompleted ? (
                            <span className="text-[10px] font-black text-emerald-600 px-1.5">DONE</span>
                          ) : !dateVal ? (
                            <span className="text-[10px] font-black text-rose-600 px-1" title="No date specified — will appear in Unscheduled Pool">
                              UNSCHED
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {(!editingPlan || editingPlan.approval_status !== 'APPROVED') && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planApproveImmediately}
                    onChange={(e) => setPlanApproveImmediately(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Patient consented — Approve Plan immediately, generate all {planTotalSittings} sittings & sync scheduled due dates to Caller Follow-Ups
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold flex flex-wrap items-center gap-3">
                  <span>
                    Net Plan Amount:{' '}
                    <span className="font-mono text-base font-black text-emerald-600">
                      {formatCurrency(Math.max(0, (Number(planGrossFee) || 0) - (Number(planDiscount) || 0)))}
                    </span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {planSittingDates.filter((d) => d && String(d).trim()).length}/{planTotalSittings} Sittings Scheduled
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlanModalOpen(false);
                      setEditingPlan(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer">
                    {editingPlan
                      ? 'Save Plan & Sitting Dates'
                      : planApproveImmediately
                        ? 'Assign & Approve Plan'
                        : 'Save Suggested Plan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: DOCTOR SITTING CLINICAL LOG, CONFIRMATION LOCK & ADMIN OVERRIDE */}
      {editingSitting && editingLockState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                  Sitting #{editingSitting.sitting_number} of {editingSitting.total_sittings}
                </span>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-1">
                  Clinical Sitting Record & Confirmation Governance
                </h3>
              </div>
              <button onClick={() => setEditingSitting(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Lock Governance Banner */}
            {editingLockState.isAdminUnlocked ? (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Unlock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold block">Admin Unlocked for Doctor Modifications</span>
                    <span className="text-[11px]">{editingLockState.lockDetailReason}</span>
                  </div>
                </div>
                {isAdminUser && (
                  <button
                    type="button"
                    onClick={() => handleAdminRelockSitting(editingSitting)}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    Re-Lock
                  </button>
                )}
              </div>
            ) : editingLockState.isLockedForDoctor ? (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black block">{editingLockState.lockBadgeText}</span>
                      <span className="text-[11px]">{editingLockState.lockDetailReason}</span>
                    </div>
                  </div>
                  {isAdminUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setUnlockTargetSitting(editingSitting);
                        setUnlockReasonInput('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Open for Doctor</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-900 dark:text-sky-200 flex items-center justify-between gap-2">
                <span>
                  <strong>Doctor Editable Window:</strong> Deletable before billing. Automatically locks once Confirmed/Completed, Billed, or after 24 hours.
                </span>
                {editingLockState.remainingWindowText && (
                  <span className="font-mono font-bold shrink-0">{editingLockState.remainingWindowText}</span>
                )}
              </div>
            )}

            <form onSubmit={(e) => handleSaveSittingUpdate(e, false)} className="space-y-3.5">
              {/* Sequential & Previous-Dated Sitting Completion Blocker Banner */}
              {editingCompletionCheck && !editingCompletionCheck.canComplete && editingSitting.status !== 'COMPLETED' && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-black block">
                      Sequential Completion Rule Active — Finish Previous Sitting First
                    </span>
                    <span className="text-[11px]">
                      {editingCompletionCheck.reason} You can still update this sitting's Scheduled Date or Clinical Notes below (changing the date will automatically re-sequence it chronologically).
                    </span>
                  </div>
                </div>
              )}

              {/* Live Chronological Re-Positioning Hint when Doctor changes Scheduled Date */}
              {editingCompletionCheck &&
                editingSitting.status !== 'COMPLETED' &&
                editingCompletionCheck.resolvedNumber !== editingSitting.sitting_number && (
                  <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800 text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                    📍 Chronological Placement: Saving Scheduled Date <strong>{sitScheduledDate ? formatDate(sitScheduledDate) : 'Unscheduled'}</strong> will automatically move this sitting from <strong>#{editingSitting.sitting_number}</strong> to <strong>Sitting #{editingCompletionCheck.resolvedNumber}</strong>!
                  </div>
                )}

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Sitting Stage Title</label>
                <input
                  type="text"
                  required
                  disabled={editingLockState.isLockedForDoctor && !isAdminUser}
                  value={sitStageTitle}
                  onChange={(e) => setSitStageTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Sitting Status</label>
                  <select
                    disabled={editingLockState.isLockedForDoctor && !isAdminUser}
                    value={sitStatus}
                    onChange={(e) => setSitStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-60"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="SCHEDULED">SCHEDULED</option>
                    <option value="IN_PROGRESS">IN CHAIR / IN PROGRESS</option>
                    <option
                      value="COMPLETED"
                      disabled={Boolean(editingCompletionCheck && !editingCompletionCheck.canComplete && editingSitting.status !== 'COMPLETED')}
                    >
                      {editingCompletionCheck && !editingCompletionCheck.canComplete && editingSitting.status !== 'COMPLETED'
                        ? `🔒 COMPLETED (Finish #${editingCompletionCheck.primaryBlocker?.sitting_number} First)`
                        : '✔ COMPLETED (Locks Sitting)'}
                    </option>
                    <option value="MISSED">MISSED / NO SHOW</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    disabled={(editingLockState.isLockedForDoctor && !isAdminUser) || editingSitting.status === 'COMPLETED'}
                    value={sitScheduledDate}
                    onChange={(e) => setSitScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Completed Date
                  </label>
                  <input
                    type="date"
                    disabled={
                      (editingLockState.isLockedForDoctor && !isAdminUser) ||
                      (editingCompletionCheck && !editingCompletionCheck.canComplete && editingSitting.status !== 'COMPLETED')
                    }
                    value={sitCompletedDate}
                    onChange={(e) => setSitCompletedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Doctor Clinical Notes for this Sitting</label>
                <textarea
                  rows={3}
                  disabled={editingLockState.isLockedForDoctor && !isAdminUser}
                  value={sitClinicalNotes}
                  onChange={(e) => setSitClinicalNotes(e.target.value)}
                  placeholder="Enter canal lengths, rotary file sizes, ortho wire gauge, elastics, patient response..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                <div>
                  <label className="block text-[11px] font-extrabold text-blue-800 dark:text-blue-300 mb-1">
                    Next Sitting Recall Date
                  </label>
                  <input
                    type="date"
                    disabled={editingLockState.isLockedForDoctor && !isAdminUser}
                    value={sitNextDate}
                    onChange={(e) => setSitNextDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-xs font-bold disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-blue-800 dark:text-blue-300 mb-1">
                    Sitting Installment (BHD)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    disabled={editingLockState.isLockedForDoctor && !isAdminUser}
                    value={sitInstallment}
                    onChange={(e) => setSitInstallment(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-xs font-mono font-bold disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Mandatory Admin Audit Reason if Admin is directly editing a locked sitting */}
              {editingLockState.isLockedForDoctor && isAdminUser && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-amber-900 dark:text-amber-200">
                    Admin Override Audit Reason (Recorded with Date & Time) *
                  </label>
                  <input
                    type="text"
                    required
                    value={sitAdminOverrideReason}
                    onChange={(e) => setSitAdminOverrideReason(e.target.value)}
                    placeholder="e.g. Correcting clinical note / installment per Doctor request..."
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-medium"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  {!editingLockState.isBilled && (editingLockState.canDoctorDelete || isAdminUser) && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSitting(editingSitting, editingSittingPlan, e)}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Before Billing</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSitting(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>

                  {(!editingLockState.isLockedForDoctor || isAdminUser) && (
                    <>
                      {!editingLockState.isLockedForDoctor && sitStatus !== 'COMPLETED' && (
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Save Schedule / Progress
                        </button>
                      )}
                      {editingLockState.isLockedForDoctor && isAdminUser ? (
                        <button
                          type="button"
                          onClick={(e) => handleSaveSittingUpdate(e, false)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Save Admin Override</span>
                        </button>
                      ) : editingCompletionCheck && !editingCompletionCheck.canComplete && editingSitting.status !== 'COMPLETED' ? (
                        <button
                          type="button"
                          disabled
                          title={editingCompletionCheck.reason}
                          className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-extrabold flex items-center gap-1.5 cursor-not-allowed"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Finish Sitting #{editingCompletionCheck.primaryBlocker?.sitting_number} First</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => handleSaveSittingUpdate(e, true)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Confirm & Complete (Locks)</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3C: INSERT / SCHEDULE ADDITIONAL CLINICAL SITTING (AUTOMATIC BETWEEN-DATE PLACEMENT) */}
      {addingSittingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                  {addingSittingPlan.plan_number} • CHRONOLOGICAL SITTING INSERTION
                </span>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-1">
                  Schedule / Insert Additional Clinical Sitting
                </h3>
              </div>
              <button onClick={() => setAddingSittingPlan(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAddSitting} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">
                  Sitting Stage / Procedure Title *
                </label>
                <input
                  type="text"
                  required
                  value={newSitStageTitle}
                  onChange={(e) => setNewSitStageTitle(e.target.value)}
                  placeholder="e.g. Sitting: Intracanal Dressing Change / Occlusal Review"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">
                    Scheduled Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={newSitScheduledDate}
                    onChange={(e) => setNewSitScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">
                    Planned Installment (BHD)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={newSitInstallment}
                    onChange={(e) => setNewSitInstallment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
              </div>

              {/* Live Chronological Insertion Preview */}
              {addSittingPreview && (
                <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-1">
                  <div className="font-black text-indigo-900 dark:text-indigo-200">
                    📍 Automatic Position: Will be placed as Sitting #{addSittingPreview.insertedNumber} of {addSittingPreview.newTotal}
                  </div>
                  <div className="text-[11px] text-indigo-800 dark:text-indigo-300">
                    {newSitScheduledDate ? (
                      <>
                        {addSittingPreview.prevSitting
                          ? `After #${addSittingPreview.prevSitting.sitting_number} (${addSittingPreview.prevSitting.scheduled_date || addSittingPreview.prevSitting.completed_date || 'Unscheduled'})`
                          : 'Placed at start of pending schedule'}
                        {addSittingPreview.nextSitting
                          ? ` and BEFORE shifted Sitting #${addSittingPreview.nextSitting.sitting_number} (${addSittingPreview.nextSitting.scheduled_date || 'Unscheduled'})`
                          : ' (at end of current dates)'}
                        .
                      </>
                    ) : (
                      'No date specified yet — will be added at the end until a date is scheduled.'
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">
                  Doctor Clinical Instructions / Notes
                </label>
                <textarea
                  rows={2}
                  value={newSitNotes}
                  onChange={(e) => setNewSitNotes(e.target.value)}
                  placeholder="Optional reason or instructions for this sitting..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddingSittingPlan(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold cursor-pointer"
                >
                  Insert as Sitting #{addSittingPreview?.insertedNumber || 1}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3B: ADMIN AUTHORIZATION TO OPEN / UNLOCK SITTING FOR DOCTOR */}
      {unlockTargetSitting && isAdminUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-emerald-300 dark:border-emerald-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Unlock className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Open Locked Sitting for Doctor
                </h3>
              </div>
              <button onClick={() => setUnlockTargetSitting(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAdminUnlockForDoctor} className="space-y-3.5 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                You are granting Doctor edit access for <strong>Sitting #{unlockTargetSitting.sitting_number} ({unlockTargetSitting.stage_title})</strong> for up to 24 hours. Every modification will be recorded in the Transaction & Super Admin Audit Logs.
              </p>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">
                  Admin Unlock Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={unlockReasonInput}
                  onChange={(e) => setUnlockReasonInput(e.target.value)}
                  placeholder="e.g. Doctor requested update to working length / clinical notes..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUnlockTargetSitting(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock for Doctor & Log</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: SPLIT PAYMENT COLLECTION, INSURANCE VERIFICATION & SITTING BILLING LOCK */}
      {collectTargetPlan && (() => {
        const modalPlanCols = collections.filter((c) => c.treatment_plan_id === collectTargetPlan.id);
        const modalFin = computePlanFinancialSummary(collectTargetPlan, modalPlanCols);
        const targetGap =
          modalFin.unallocatedDirectCopay > 0
            ? modalFin.unallocatedDirectCopay
            : modalFin.customerOutstanding;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 my-auto max-h-[92vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                    Collect Treatment Plan (Split Payment / Insurance) & Lock Sitting
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {collectTargetPlan.plan_number} • {collectTargetPlan.title}
                  </p>
                </div>
                <button onClick={() => setCollectTargetPlan(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Financial Standing Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Approved Plan</span>
                  <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                    {formatCurrency(modalFin.approvedAmount)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">Settled Paid</span>
                  <span className="font-mono text-sm font-black text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(modalFin.realizedPaidAmount)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900">
                  <span className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-400 block">Ins. Not Received</span>
                  <span className="font-mono text-sm font-black text-purple-700 dark:text-purple-300">
                    {formatCurrency(modalFin.insuranceNotReceivedTillDate)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                  <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400 block">Customer Outstanding</span>
                  <span className="font-mono text-sm font-black text-rose-700 dark:text-rose-300">
                    {formatCurrency(modalFin.customerOutstanding)}
                  </span>
                </div>
              </div>

              <form onSubmit={handleQuickCollectPayment} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Sitting / Procedure Being Billed (Locks Upon Billing)
                  </label>
                  <select
                    value={collectSittingId}
                    onChange={(e) => setCollectSittingId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="ALL_COMPLETED">All Completed Sittings on Plan</option>
                    <option value="PLAN_ADVANCE">Plan Advance / Installment Only (Do Not Complete Pending Sitting)</option>
                    {(() => {
                      const cPlanSits = orderPlanSittingsChronologically(
                        sittings.filter((s) => s.treatment_plan_id === collectTargetPlan.id)
                      );
                      return cPlanSits.map((s) => {
                        const check = validateSittingCompletionOrder(s, cPlanSits);
                        const blocked = s.status !== 'COMPLETED' && !check.canComplete;
                        return (
                          <option key={s.id} value={s.id} disabled={blocked}>
                            Sitting #{s.sitting_number}: {s.stage_title} ({s.status}
                            {s.is_billed ? ' • Billed' : ''}
                            {blocked ? ` • Blocked: Finish #${check.primaryBlocker?.sitting_number} First` : ''})
                          </option>
                        );
                      });
                    })()}
                  </select>
                </div>

                {/* Multi-Method Split Payment & Insurance Builder */}
                <SplitPaymentLinesEditor
                  splits={collectSplits}
                  setSplits={setCollectSplits}
                  targetBalance={targetGap}
                  formatCurrency={formatCurrency}
                />

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Collection Remarks / Notes</label>
                  <input
                    type="text"
                    value={collectNotes}
                    onChange={(e) => setCollectNotes(e.target.value)}
                    placeholder="e.g. Sitting installment — Cash + QR Pay / Insurance copay"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setCollectTargetPlan(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5 shadow-sm"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Save Split Receipt & Lock Sitting</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL 5: OFFICIAL A5 RECEIPT PREVIEW & PRINT AFTER CASE COLLECTION */}
      {caseReceiptPreview && (
        <OfficialA5ReceiptModal
          receipt={caseReceiptPreview}
          patient={patientsMap[caseReceiptPreview.patient_id]}
          plan={treatmentPlans.find((p) => p.id === caseReceiptPreview.treatment_plan_id) || null}
          planCollections={collections.filter((c) => c.treatment_plan_id === caseReceiptPreview.treatment_plan_id)}
          doctor={doctorsMap[caseReceiptPreview.doctor_id] || null}
          branch={(branches || []).find((b) => b.id === caseReceiptPreview.branch_id) || activeBranch}
          settings={settings}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onClose={() => setCaseReceiptPreview(null)}
        />
      )}
      {/* MODAL 6: FLEXIBLE PATIENT PAYMENT PLAN MODAL */}
      {paymentPlanTarget && (() => {
        const ppCols = collections.filter((c) => c.treatment_plan_id === paymentPlanTarget.id);
        const ppFin = computePlanFinancialSummary(paymentPlanTarget, ppCols);
        return (
          <TreatmentPaymentPlanModal
            plan={paymentPlanTarget}
            patient={patientsMap[paymentPlanTarget.patient_id]}
            realizedPaidAmount={ppFin.realizedPaidAmount}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            onSave={(payload) => handleSaveCasePaymentPlan(paymentPlanTarget, payload)}
            onRemove={() => handleSaveCasePaymentPlan(paymentPlanTarget, null)}
            onClose={() => setPaymentPlanTarget(null)}
          />
        );
      })()}
    </div>
  );
}
