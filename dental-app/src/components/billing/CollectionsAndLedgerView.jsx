import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import SplitPaymentLinesEditor from './SplitPaymentLinesEditor';
import OfficialA5ReceiptModal from './OfficialA5ReceiptModal';
import TreatmentPaymentPlanModal from './TreatmentPaymentPlanModal';
import { computePaymentPlanProgress } from '../../utils/paymentPlanUtils';
import {
  createDefaultSplitLine,
  normalizeCollectionSplits,
  formatReceiptMethodLabel,
  getPaymentMethodMeta,
  computePlanFinancialSummary,
  computeBranchCollectionBreakup,
  recalculateAndPersistPlanFinancials,
  buildValidatedPaymentSplits
} from '../../utils/paymentReconciliationUtils';
import {
  Wallet,
  Printer,
  CheckCircle2,
  Trash2,
  Search,
  X,
  ShieldCheck,
  AlertTriangle,
  Building2,
  CreditCard,
  Banknote,
  QrCode,
  FileCheck2,
  Calendar,
  BarChart3
} from 'lucide-react';

function getTodayIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getWeekRangeLocal() {
  const now = new Date();
  const to = getTodayIsoLocal();
  const start = new Date(now);
  // Start of current 7-day rolling / calendar week (Saturday in Bahrain -> 6 days back if Friday, else Saturday)
  const dayOfWeek = now.getDay(); // 0=Sun..6=Sat
  const daysSinceSat = (dayOfWeek + 1) % 7;
  start.setDate(now.getDate() - daysSinceSat);
  const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  return { from, to };
}

function getMonthRangeLocal() {
  const now = new Date();
  const to = getTodayIsoLocal();
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  return { from, to };
}

function getIsoWeekKey(isoDate) {
  if (!isoDate) return 'Unknown';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const dayOfWeek = d.getDay();
  const daysSinceSat = (dayOfWeek + 1) % 7;
  const weekStart = new Date(d);
  weekStart.setDate(d.getDate() - daysSinceSat);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  const fmt = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return `${fmt(weekStart)}|${fmt(weekEnd)}`;
}

export default function CollectionsAndLedgerView({ onOpenPatientFile = null }) {
  const {
    activeBranchId,
    activeBranch,
    branches,
    settings,
    isSuperAdmin,
    currentUser,
    formatCurrency,
    formatDate,
    formatDateTime,
    generateDocumentCode,
    recordAuditEvent,
    showToast,
    showConfirmPopup
  } = useApp();

  const isAdminOrSuperAdmin =
    isSuperAdmin ||
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'BRANCH_ADMIN' ||
    currentUser?.role === 'ADMIN';

  const [plans, setPlans] = useState([]);
  const [collections, setCollections] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [viewMode, setViewMode] = useState('PLANS'); // 'PLANS' | 'INSURANCE_QUEUE' | 'RECEIPTS' | 'DATE_WISE'
  const [methodFilter, setMethodFilter] = useState('ALL'); // 'ALL' | 'CASH' | 'QR_PAY' | 'BANK_TRANSFER' | 'CHEQUE' | 'INSURANCE_PAY'
  const [searchQuery, setSearchQuery] = useState('');

  // Role-Aware Cash Collection Date Filter:
  // Receptionists default strictly to TODAY'S transactions (+ Date Between option);
  // Admin & Super Admin see ALL collections by default with Today / Week / Month / Date Between / All + Date-Wise Breakdown!
  const [datePreset, setDatePreset] = useState(() => (isAdminOrSuperAdmin ? 'ALL' : 'TODAY')); // 'TODAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM'
  const [dateFrom, setDateFrom] = useState(() => (isAdminOrSuperAdmin ? '' : getTodayIsoLocal()));
  const [dateTo, setDateTo] = useState(() => (isAdminOrSuperAdmin ? '' : getTodayIsoLocal()));
  const [dateWiseGroupBy, setDateWiseGroupBy] = useState('DAY'); // 'DAY' | 'WEEK' | 'MONTH'

  useEffect(() => {
    if (isAdminOrSuperAdmin) {
      setDatePreset('ALL');
      setDateFrom('');
      setDateTo('');
    } else {
      const today = getTodayIsoLocal();
      setDatePreset('TODAY');
      setDateFrom(today);
      setDateTo(today);
    }
  }, [currentUser?.id, isAdminOrSuperAdmin]);

  const applyDatePreset = (preset) => {
    setDatePreset(preset);
    if (preset === 'TODAY') {
      const t = getTodayIsoLocal();
      setDateFrom(t);
      setDateTo(t);
    } else if (preset === 'WEEK') {
      const { from, to } = getWeekRangeLocal();
      setDateFrom(from);
      setDateTo(to);
    } else if (preset === 'MONTH') {
      const { from, to } = getMonthRangeLocal();
      setDateFrom(from);
      setDateTo(to);
    } else if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
    }
  };

  // Collect Split Payment Modal State
  const [activePlan, setActivePlan] = useState(null);
  const [paymentSplits, setPaymentSplits] = useState(() => [createDefaultSplitLine('', 'CASH')]);
  const [payNotes, setPayNotes] = useState('');

  // Stage 2 Modal: Verify from Insurance Company & Confirm -> Moves to "Insurance Amount"
  const [verifyingClaim, setVerifyingClaim] = useState(null); // { collection, split }
  const [verifyApprovalCode, setVerifyApprovalCode] = useState('');
  const [verifyConfirmedAmount, setVerifyConfirmedAmount] = useState('');
  const [verifyNotes, setVerifyNotes] = useState('');

  // Stage 3 Modal: Reconcile Insurance Payout -> Clears Customer Outstanding!
  const [reconcilingClaim, setReconcilingClaim] = useState(null); // { collection, split }
  const [reconcileDate, setReconcileDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [reconcileMode, setReconcileMode] = useState('BANK_TRANSFER');
  const [reconcileBankRef, setReconcileBankRef] = useState('');
  const [reconcileAmount, setReconcileAmount] = useState('');
  const [reconcileNotes, setReconcileNotes] = useState('');

  // Printable Official Receipt Modal
  const [receiptPreview, setReceiptPreview] = useState(null);
  // Flexible Patient Payment Plan Modal
  const [paymentPlanTarget, setPaymentPlanTarget] = useState(null);

  const loadFinancials = async () => {
    const [tps, cols, pts, docs] = await Promise.all([
      db.treatment_plans.toArray(),
      db.collections.reverse().toArray(),
      db.patients.toArray(),
      db.doctors.toArray()
    ]);
    setPlans(tps.filter((p) => p.approval_status === 'APPROVED' && !p.is_disabled));
    setCollections(cols);
    setPatients(pts);
    setDoctors(docs);
  };

  useEffect(() => {
    loadFinancials();
  }, [activeBranchId]);

  const patientsMap = useMemo(() => {
    const m = {};
    patients.forEach((p) => { m[p.id] = p; });
    return m;
  }, [patients]);

  const plansMap = useMemo(() => {
    const m = {};
    plans.forEach((p) => { m[p.id] = p; });
    return m;
  }, [plans]);

  const doctorsMap = useMemo(() => {
    const m = {};
    doctors.forEach((d) => { m[d.id] = d; });
    return m;
  }, [doctors]);

  const branchPlans = useMemo(
    () => plans.filter((p) => isSuperAdmin || !p.branch_id || p.branch_id === activeBranchId),
    [plans, isSuperAdmin, activeBranchId]
  );

  const branchCollections = useMemo(
    () => collections.filter((c) => isSuperAdmin || !c.branch_id || c.branch_id === activeBranchId),
    [collections, isSuperAdmin, activeBranchId]
  );

  const collectionsByPlanMap = useMemo(() => {
    const m = {};
    branchCollections.forEach((c) => {
      if (!c.treatment_plan_id) return;
      if (!m[c.treatment_plan_id]) m[c.treatment_plan_id] = [];
      m[c.treatment_plan_id].push(c);
    });
    return m;
  }, [branchCollections]);

  // Exact per-plan financial summaries (Customer Outstanding vs Insurance Not Received Till Date)
  const planFinancialMap = useMemo(() => {
    const m = {};
    branchPlans.forEach((p) => {
      m[p.id] = computePlanFinancialSummary(p, collectionsByPlanMap[p.id] || []);
    });
    return m;
  }, [branchPlans, collectionsByPlanMap]);

  // Date-Filtered Collections (Receptionist defaults to Today; Admin/Super Admin supports Today / Week / Month / Date Between / All)
  const periodCollections = useMemo(() => {
    if (datePreset === 'ALL' && isAdminOrSuperAdmin) return branchCollections;
    return branchCollections.filter((c) => {
      const pDate = String(c.payment_date || (c.created_at ? c.created_at.split('T')[0] : '')).slice(0, 10);
      if (!pDate) return false;
      if (dateFrom && pDate < dateFrom) return false;
      if (dateTo && pDate > dateTo) return false;
      return true;
    });
  }, [branchCollections, datePreset, dateFrom, dateTo, isAdminOrSuperAdmin]);

  const activePeriodLabel = useMemo(() => {
    if (datePreset === 'ALL' && isAdminOrSuperAdmin) return 'All Collections';
    if (datePreset === 'TODAY') return `Today (${formatDate(dateFrom || getTodayIsoLocal())})`;
    if (datePreset === 'WEEK') return `This Week (${formatDate(dateFrom)} – ${formatDate(dateTo)})`;
    if (datePreset === 'MONTH') return `This Month (${formatDate(dateFrom)} – ${formatDate(dateTo)})`;
    if (dateFrom && dateTo && dateFrom === dateTo) return formatDate(dateFrom);
    if (dateFrom && dateTo) return `${formatDate(dateFrom)} – ${formatDate(dateTo)}`;
    if (dateFrom) return `From ${formatDate(dateFrom)}`;
    if (dateTo) return `Up to ${formatDate(dateTo)}`;
    return 'All Collections';
  }, [datePreset, dateFrom, dateTo, isAdminOrSuperAdmin, formatDate]);

  // Period-Scoped Collection Method Breakup (Drives Cash/QR/Bank/Cheque/Insurance cards & Receipt Register)
  const collectionBreakup = useMemo(
    () => computeBranchCollectionBreakup(periodCollections),
    [periodCollections]
  );

  // Lifetime Branch Breakup (Used strictly for total Customer Outstanding / Insurance Not Received Till Date KPI)
  const allBranchBreakup = useMemo(
    () => computeBranchCollectionBreakup(branchCollections),
    [branchCollections]
  );

  // Date-Wise / Week-Wise / Month-Wise Collection Breakdown (Admin & Super Admin Analytics)
  const dateWiseRows = useMemo(() => {
    const groups = {};
    periodCollections.forEach((col) => {
      const pDate = String(col.payment_date || (col.created_at ? col.created_at.split('T')[0] : '')).slice(0, 10);
      if (!pDate) return;

      let key = pDate;
      let label = formatDate(pDate);
      let drillFrom = pDate;
      let drillTo = pDate;

      if (dateWiseGroupBy === 'WEEK') {
        const wk = getIsoWeekKey(pDate);
        const [ws, we] = wk.split('|');
        key = wk;
        label = `Week: ${formatDate(ws)} – ${formatDate(we)}`;
        drillFrom = ws;
        drillTo = we;
      } else if (dateWiseGroupBy === 'MONTH') {
        const ym = pDate.slice(0, 7);
        const [yr, mo] = ym.split('-').map(Number);
        const lastDay = new Date(yr, mo, 0).getDate();
        key = ym;
        label = new Date(yr, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
        drillFrom = `${ym}-01`;
        drillTo = `${ym}-${String(lastDay).padStart(2, '0')}`;
      }

      if (!groups[key]) {
        groups[key] = {
          key,
          label,
          drillFrom,
          drillTo,
          collections: []
        };
      }
      groups[key].collections.push(col);
    });

    return Object.values(groups)
      .map((g) => ({
        ...g,
        count: g.collections.length,
        breakup: computeBranchCollectionBreakup(g.collections)
      }))
      .sort((a, b) => String(b.drillFrom).localeCompare(String(a.drillFrom)));
  }, [periodCollections, dateWiseGroupBy, formatDate]);

  const totalApproved = useMemo(
    () => branchPlans.reduce((s, p) => s + Number(p.approved_amount || 0), 0),
    [branchPlans]
  );

  const totalCustomerOutstanding = useMemo(
    () =>
      branchPlans.reduce((s, p) => {
        const fin = planFinancialMap[p.id];
        return s + (fin ? fin.customerOutstanding : Math.max(0, Number(p.balance_amount || 0)));
      }, 0),
    [branchPlans, planFinancialMap]
  );

  // All Insurance Split Lines (Pending Verification, Confirmed Unreconciled, AND Reconciled History)
  const allInsuranceClaimRows = useMemo(() => {
    const rows = [];
    branchCollections.forEach((col) => {
      const splits = normalizeCollectionSplits(col);
      splits.forEach((sp) => {
        if (sp.method === 'INSURANCE_PAY') {
          rows.push({
            id: `${col.id}-${sp.id}`,
            collection: col,
            split: sp,
            patient: patientsMap[col.patient_id],
            plan: plansMap[col.treatment_plan_id],
            status: sp.insurance_status || 'PENDING_VERIFICATION'
          });
        }
      });
    });
    const statusOrder = { PENDING_VERIFICATION: 0, VERIFIED_CONFIRMED: 1, RECONCILED: 2 };
    return rows.sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9));
  }, [branchCollections, patientsMap, plansMap]);

  const pendingInsuranceCount = useMemo(
    () => allInsuranceClaimRows.filter((r) => r.status !== 'RECONCILED').length,
    [allInsuranceClaimRows]
  );

  // Save or Reset Patient Payment Plan from Collections & Receipts
  const handleSavePaymentPlan = async (plan, paymentPlanPayload) => {
    if (!plan) return;
    const nowIso = new Date().toISOString();
    const updatedPlan = {
      ...plan,
      payment_plan: paymentPlanPayload,
      updated_at: nowIso
    };
    await db.treatment_plans.put(updatedPlan);
    await syncEngine.queueChange('treatment_plans', plan.id, 'UPDATE', updatedPlan);

    if (recordAuditEvent) {
      await recordAuditEvent({
        action: 'UPDATE',
        entity_type: 'treatment_plans',
        entity_id: plan.id,
        summary: paymentPlanPayload
          ? `Saved ${paymentPlanPayload.mode === 'EQUAL_MONTHLY' ? 'Equal Monthly' : 'Custom Monthly'} Payment Plan for ${plan.plan_number} (${paymentPlanPayload.installments.length} installments)`
          : `Reset Payment Plan for ${plan.plan_number} to Standard Per-Sitting`
      });
    }

    setPaymentPlanTarget(null);
    await loadFinancials();
    showToast(
      paymentPlanPayload
        ? `Payment Plan saved for ${plan.plan_number} (${paymentPlanPayload.installments.length} installments)!`
        : `Payment Plan reset for ${plan.plan_number}.`,
      'success'
    );
  };

  // Open Collect Split Payment Modal for a Plan
  const handleOpenCollectModal = (plan) => {
    const fin = planFinancialMap[plan.id] || computePlanFinancialSummary(plan, []);
    const ppProgress = computePaymentPlanProgress(plan, fin.realizedPaidAmount);
    const nextInstAmt = ppProgress?.nextDueInstallment?.due_portion;
    const defaultToCollect =
      nextInstAmt && nextInstAmt > 0 && nextInstAmt <= fin.customerOutstanding
        ? nextInstAmt
        : fin.unallocatedDirectCopay > 0
        ? fin.unallocatedDirectCopay
        : fin.customerOutstanding;
    setActivePlan(plan);
    setPaymentSplits([
      createDefaultSplitLine(defaultToCollect > 0 ? defaultToCollect.toFixed(3) : '', 'CASH')
    ]);
    setPayNotes(
      ppProgress?.nextDueInstallment
        ? `${ppProgress.nextDueInstallment.label} for ${plan.plan_number}`
        : ''
    );
  };

  // Save Split-Payment Receipt & Recalculate Plan Financials
  const handleRecordCollection = async (e) => {
    e.preventDefault();
    if (!activePlan) return;

    const validation = buildValidatedPaymentSplits(paymentSplits, currentUser);
    if (!validation.ok) {
      showToast(validation.error, 'error', 5500);
      return;
    }

    const { persistedSplits, directTotal, insuranceTotal, grandTotal, primaryMethodLabel } = validation;
    const receiptNumber = await generateDocumentCode('RCP', 'collections', 'receipt_number', activePlan.branch_id);
    const colId = `col-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];

    const record = {
      id: colId,
      receipt_number: receiptNumber,
      patient_id: activePlan.patient_id,
      case_file_id: activePlan.case_file_id,
      treatment_plan_id: activePlan.id,
      doctor_id: activePlan.doctor_id,
      branch_id: activePlan.branch_id || activeBranchId,
      specialty: activePlan.specialty,
      payment_date: today,
      payment_method: primaryMethodLabel,
      payment_splits: persistedSplits,
      direct_amount: directTotal,
      insurance_amount: insuranceTotal,
      amount: grandTotal,
      reference_no: persistedSplits.map((s) => s.reference_no || s.preauth_code).filter(Boolean).join(', ') || null,
      collected_by_id: currentUser?.id || null,
      collected_by_name: currentUser?.full_name || 'Reception Cashier',
      admin_approval: 'APPROVED',
      notes: payNotes.trim() || `Installment receipt for ${activePlan.plan_number}`,
      created_at: nowIso,
      updated_at: nowIso
    };

    await db.collections.put(record);
    await syncEngine.queueChange('collections', colId, 'INSERT', record);

    // Recalculate exact Plan Paid vs Customer Outstanding (Insurance stays outstanding until Reconciled!)
    await recalculateAndPersistPlanFinancials({
      planId: activePlan.id,
      db,
      syncEngine
    });

    // Lock completed sittings on this plan once billed & append Case Transaction Log
    const planSits = await db.treatment_sittings
      .where('treatment_plan_id')
      .equals(activePlan.id)
      .toArray();
    const newlyBilledNums = [];
    for (const ps of planSits) {
      if (ps.status === 'COMPLETED' && !ps.is_billed) {
        await db.treatment_sittings.update(ps.id, {
          is_billed: true,
          billed_at: nowIso,
          billed_receipt_no: receiptNumber,
          admin_unlocked_for_doctor: false
        });
        newlyBilledNums.push(`#${ps.sitting_number}`);
      }
    }

    const splitSummaryDesc = persistedSplits
      .map((s) => `${getPaymentMethodMeta(s.method).short}: ${formatCurrency(s.amount)}`)
      .join(' + ');

    if (activePlan.case_file_id) {
      const cf = await db.case_files.get(activePlan.case_file_id);
      if (cf) {
        const prevLogs = Array.isArray(cf.transaction_logs) ? cf.transaction_logs : [];
        const txEntry = {
          id: `ctx-${Date.now()}`,
          timestamp: nowIso,
          actor_name: currentUser?.full_name || 'Reception Cashier',
          actor_role: currentUser?.role || 'RECEPTIONIST',
          action_type: 'BILLED_AND_LOCKED',
          summary: `Receipt ${receiptNumber}: Recorded ${formatCurrency(grandTotal)} [${splitSummaryDesc}] for Plan ${activePlan.plan_number}${insuranceTotal > 0 ? ` (Insurance ${formatCurrency(insuranceTotal)} pending reconciliation — Customer Outstanding clears upon reconciliation)` : ''}${newlyBilledNums.length > 0 ? ` — Locked Sitting(s) ${newlyBilledNums.join(', ')}` : ''}`
        };
        await db.case_files.update(cf.id, {
          transaction_logs: [txEntry, ...prevLogs],
          updated_at: nowIso
        });
      }
    }

    await recordAuditEvent({
      action: 'PAYMENT',
      entity_type: 'collections',
      entity_id: colId,
      summary: `Cashier Receipt ${receiptNumber}: ${formatCurrency(grandTotal)} [${splitSummaryDesc}] on Plan ${activePlan.plan_number}`
    });

    setActivePlan(null);
    setPayNotes('');
    await loadFinancials();
    setReceiptPreview(record);
    showToast(
      insuranceTotal > 0
        ? `Receipt ${receiptNumber} saved! Insurance ${formatCurrency(insuranceTotal)} marked "Not Received Till Date" until reconciled.`
        : `Receipt ${receiptNumber} (${formatCurrency(grandTotal)}) generated!`,
      'success',
      5500
    );
  };

  // STAGE 2 HANDLER: Verify from Insurance Company & Confirm by User -> Moves to "Insurance Amount"
  const handleConfirmInsuranceVerification = async (e) => {
    e.preventDefault();
    if (!verifyingClaim) return;
    const { collection, split } = verifyingClaim;
    const confAmt = Number(Number(verifyConfirmedAmount || split.amount || 0).toFixed(3));
    if (confAmt <= 0) {
      showToast('Enter a valid confirmed Insurance amount greater than BD 0.000.', 'error');
      return;
    }
    if (!verifyApprovalCode.trim()) {
      showToast('Please enter the Insurance Company Approval / Verification Reference.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const allSplits = normalizeCollectionSplits(collection).map((sp) =>
      sp.id === split.id
        ? {
            ...sp,
            insurance_status: 'VERIFIED_CONFIRMED',
            verified_confirmed_amount: confAmt,
            preauth_code: verifyApprovalCode.trim(),
            verification_ref: verifyApprovalCode.trim(),
            verified_by_name: currentUser?.full_name || 'Clinic Staff',
            verified_at: nowIso,
            verification_notes: verifyNotes.trim() || null
          }
        : sp
    );

    const updatedCol = {
      ...collection,
      payment_splits: allSplits,
      updated_at: nowIso
    };

    await db.collections.put(updatedCol);
    await syncEngine.queueChange('collections', updatedCol.id, 'UPDATE', updatedCol);

    if (collection.treatment_plan_id) {
      await recalculateAndPersistPlanFinancials({
        planId: collection.treatment_plan_id,
        db,
        syncEngine
      });
    }

    await recordAuditEvent({
      action: 'INSURANCE_VERIFIED_CONFIRMED',
      entity_type: 'collections',
      entity_id: collection.id,
      summary: `Verified & Confirmed Insurance Claim (${split.insurance_company} • Approval ${verifyApprovalCode.trim()}) for ${formatCurrency(confAmt)} on Receipt ${collection.receipt_number}. Moved to Insurance Amount (Pending Reconciliation).`
    });

    setVerifyingClaim(null);
    await loadFinancials();
    showToast(
      `Confirmed ${formatCurrency(confAmt)} moved to Insurance Amount! Customer Outstanding remains open ("Insurance Amount Not Received Till Date") until reconciled.`,
      'success',
      6000
    );
  };

  // STAGE 3 HANDLER: Reconcile Insurance Payment Received -> Clears Customer Outstanding!
  const handleConfirmInsuranceReconciliation = async (e) => {
    e.preventDefault();
    if (!reconcilingClaim) return;
    const { collection, split } = reconcilingClaim;
    const recAmt = Number(Number(reconcileAmount || split.verified_confirmed_amount || split.amount || 0).toFixed(3));
    if (recAmt <= 0) {
      showToast('Enter a valid reconciled settlement amount.', 'error');
      return;
    }
    if (!reconcileBankRef.trim()) {
      showToast('Please enter the Settlement Bank Transfer / Cheque Reference Number.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const allSplits = normalizeCollectionSplits(collection).map((sp) =>
      sp.id === split.id
        ? {
            ...sp,
            insurance_status: 'RECONCILED',
            reconciled_amount: recAmt,
            reconciled_date: reconcileDate,
            reconciled_mode: reconcileMode,
            reconciled_bank_ref: reconcileBankRef.trim(),
            reconciled_by_name: currentUser?.full_name || 'Accounts / Admin',
            reconciled_at: nowIso,
            reconcile_notes: reconcileNotes.trim() || null
          }
        : sp
    );

    const updatedCol = {
      ...collection,
      payment_splits: allSplits,
      updated_at: nowIso
    };

    await db.collections.put(updatedCol);
    await syncEngine.queueChange('collections', updatedCol.id, 'UPDATE', updatedCol);

    let clearedBalance = 0;
    if (collection.treatment_plan_id) {
      const res = await recalculateAndPersistPlanFinancials({
        planId: collection.treatment_plan_id,
        db,
        syncEngine
      });
      clearedBalance = res?.summary?.customerOutstanding ?? 0;
    }

    await recordAuditEvent({
      action: 'INSURANCE_RECONCILED',
      entity_type: 'collections',
      entity_id: collection.id,
      summary: `Reconciled Insurance Settlement of ${formatCurrency(recAmt)} (${split.insurance_company} • Bank Ref: ${reconcileBankRef.trim()}) for Receipt ${collection.receipt_number}. Customer Outstanding updated to ${formatCurrency(clearedBalance)}.`
    });

    setReconcilingClaim(null);
    await loadFinancials();
    showToast(
      `Insurance payment ${formatCurrency(recAmt)} reconciled! Customer Outstanding is now ${clearedBalance === 0 ? 'CLEARED (BD 0.000)' : formatCurrency(clearedBalance)}.`,
      'success',
      6000
    );
  };

  const handleDeleteReceipt = async (col) => {
    const confirmed = await showConfirmPopup({
      title: `Void & Delete Receipt ${col.receipt_number}?`,
      message: `Are you sure you want to void Receipt ${col.receipt_number} (${formatCurrency(col.amount)})? Plan & Insurance balances will adjust automatically and this action will be logged in the Super Admin Audit Trail.`,
      confirmText: 'Void & Delete Receipt',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!confirmed) return;

    const targetPlanId = col.treatment_plan_id;
    await db.collections.delete(col.id);
    await syncEngine.queueChange('collections', col.id, 'DELETE', { id: col.id });

    if (targetPlanId) {
      await recalculateAndPersistPlanFinancials({
        planId: targetPlanId,
        db,
        syncEngine
      });
    }

    await loadFinancials();
    showToast(`Receipt ${col.receipt_number} voided and balances recalculated.`, 'info');
  };

  return (
    <div className="space-y-4">
      {/* =====================================================================
          0. ROLE-AWARE COLLECTION DATE RANGE BAR (TODAY DEFAULT FOR RECEPTIONIST • DAY/WEEK/MONTH/DATE-BETWEEN FOR ADMIN)
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0a2540] dark:text-sky-300 pr-1">
            <Calendar className="w-4 h-4 text-[#1C8DCD]" />
            <span>Collection Period:</span>
          </div>

          <button
            type="button"
            onClick={() => applyDatePreset('TODAY')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              datePreset === 'TODAY'
                ? 'bg-[#0a2540] text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            Today's Transactions
          </button>

          {isAdminOrSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => applyDatePreset('WEEK')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  datePreset === 'WEEK'
                    ? 'bg-[#1C8DCD] text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('MONTH')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  datePreset === 'MONTH'
                    ? 'bg-[#1C8DCD] text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  datePreset === 'ALL'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                All Collections
              </button>
            </>
          )}
        </div>

        {/* Date Between Inputs */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-bold uppercase text-slate-500">Date Between:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setDatePreset('CUSTOM');
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold"
            aria-label="Collection From Date"
          />
          <span className="text-slate-400 font-bold">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setDatePreset('CUSTOM');
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold"
            aria-label="Collection To Date"
          />
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[11px] font-extrabold">
            {periodCollections.length} Receipt{periodCollections.length === 1 ? '' : 's'} • {activePeriodLabel}
          </span>
        </div>
      </div>

      {/* =====================================================================
          1. EXECUTIVE FINANCIAL & INSURANCE RECONCILIATION SUMMARY CARDS
         ===================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#0a2540]">
          <span className="text-[11px] font-extrabold uppercase text-slate-400">Approved Plans Total</span>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            {formatCurrency(totalApproved)}
          </div>
          <span className="text-[11px] text-slate-500">{branchPlans.length} Approved Treatment Plans</span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-emerald-600">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-extrabold uppercase text-slate-400">Realized & Reconciled</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-black uppercase truncate max-w-[130px]">
              {activePeriodLabel}
            </span>
          </div>
          <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(collectionBreakup.TOTAL_DIRECT_AND_RECONCILED)}
          </div>
          <span className="text-[11px] text-slate-500">
            Direct Paid + {formatCurrency(collectionBreakup.INSURANCE_RECONCILED)} Reconciled Insurance
          </span>
        </div>

        <button
          type="button"
          onClick={() => setViewMode('INSURANCE_QUEUE')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-2xl border border-purple-200 dark:border-purple-800 border-l-4 border-l-purple-600 hover:shadow-md transition cursor-pointer"
        >
          <span className="text-[11px] font-extrabold uppercase text-purple-700 dark:text-purple-300 block">
            Confirmed Insurance Amount (Unreconciled)
          </span>
          <div className="text-2xl font-black font-mono text-purple-700 dark:text-purple-300 mt-1">
            {formatCurrency(allBranchBreakup.INSURANCE_CONFIRMED_UNRECONCILED)}
          </div>
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 block mt-0.5">
            + {formatCurrency(allBranchBreakup.INSURANCE_PENDING_VERIFICATION)} Awaiting Verification ({pendingInsuranceCount} Claims)
          </span>
        </button>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-rose-600">
          <span className="text-[11px] font-extrabold uppercase text-slate-400">Customer Outstanding Balance</span>
          <div className="text-2xl font-black font-mono text-rose-600 dark:text-rose-400 mt-1">
            {formatCurrency(totalCustomerOutstanding)}
          </div>
          <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
            Includes {formatCurrency(allBranchBreakup.TOTAL_INSURANCE_NOT_RECEIVED)} Insurance Not Received Till Date
          </span>
        </div>
      </div>

      {/* =====================================================================
          2. 5-METHOD COLLECTION BREAKUP STRIP (CASH, QR PAY, BANK TRANSFER, CHEQUE, INSURANCE PAY)
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Collection Method Breakup — <span className="text-[#1C8DCD]">{activePeriodLabel}</span> (Click any method to filter receipts)
          </span>
          {methodFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setMethodFilter('ALL')}
              className="text-xs font-extrabold text-[#1C8DCD] hover:underline cursor-pointer"
            >
              Show All Payment Methods
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
          {[
            { id: 'CASH', label: 'Cash', amount: collectionBreakup.CASH, sub: 'Settled Cash', icon: Banknote, color: 'text-emerald-700 dark:text-emerald-400' },
            { id: 'QR_PAY', label: 'QR Pay', amount: collectionBreakup.QR_PAY, sub: 'BenefitPay / Scan', icon: QrCode, color: 'text-sky-700 dark:text-sky-400' },
            { id: 'BANK_TRANSFER', label: 'Bank Transfer', amount: collectionBreakup.BANK_TRANSFER, sub: 'IBAN / POS Wire', icon: Building2, color: 'text-indigo-700 dark:text-indigo-400' },
            { id: 'CHEQUE', label: 'Cheque', amount: collectionBreakup.CHEQUE, sub: 'Bank Cheques', icon: FileCheck2, color: 'text-amber-700 dark:text-amber-400' },
            {
              id: 'INSURANCE_PAY',
              label: 'Insurance Pay',
              amount:
                collectionBreakup.INSURANCE_RECONCILED +
                collectionBreakup.INSURANCE_CONFIRMED_UNRECONCILED +
                collectionBreakup.INSURANCE_PENDING_VERIFICATION,
              sub: `Not Recv: ${formatCurrency(collectionBreakup.TOTAL_INSURANCE_NOT_RECEIVED)}`,
              icon: ShieldCheck,
              color: 'text-purple-700 dark:text-purple-300'
            }
          ].map((m) => {
            const IconComp = m.icon;
            const isSelected = methodFilter === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMethodFilter((prev) => (prev === m.id ? 'ALL' : m.id));
                  if (m.id === 'INSURANCE_PAY') {
                    setViewMode('INSURANCE_QUEUE');
                  } else {
                    setViewMode('RECEIPTS');
                  }
                }}
                className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#0a2540] text-white border-[#0a2540] shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-[#1C8DCD]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-extrabold uppercase ${isSelected ? 'text-sky-200' : 'text-slate-500'}`}>
                    {m.label}
                  </span>
                  <IconComp className={`w-4 h-4 ${isSelected ? 'text-white' : m.color}`} />
                </div>
                <div className={`font-mono text-sm sm:text-base font-black mt-1 ${isSelected ? 'text-white' : m.color}`}>
                  {formatCurrency(m.amount)}
                </div>
                <span className={`text-[10px] font-semibold block truncate mt-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                  {m.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          3. SUB-NAVIGATION TABS & SEARCH
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setViewMode('PLANS')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              viewMode === 'PLANS' ? 'bg-[#0a2540] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Approved Plans & Customer Outstanding ({branchPlans.length})
          </button>
          <button
            onClick={() => setViewMode('INSURANCE_QUEUE')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'INSURANCE_QUEUE'
                ? 'bg-purple-600 text-white'
                : pendingInsuranceCount > 0
                  ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Insurance Verify & Reconcile ({pendingInsuranceCount} Open)</span>
          </button>
          <button
            onClick={() => setViewMode('RECEIPTS')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              viewMode === 'RECEIPTS' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Cashier Receipt Register ({periodCollections.length})
          </button>
          {isAdminOrSuperAdmin && (
            <button
              onClick={() => setViewMode('DATE_WISE')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'DATE_WISE' ? 'bg-[#1C8DCD] text-white' : 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Date-Wise Summary ({dateWiseRows.length})</span>
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search patient, file #, plan #, insurer, receipt..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
      </div>

      {/* =====================================================================
          VIEW 1: APPROVED TREATMENT PLANS & CUSTOMER OUTSTANDING LEDGER
         ===================================================================== */}
      {viewMode === 'PLANS' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
                className="uppercase text-[11px] font-bold"
              >
                <tr>
                  <th className="py-3 px-4">Plan # & Specialty</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Treatment Plan & Doctor</th>
                  <th className="py-3 px-3.5">Sittings</th>
                  <th className="py-3 px-3.5 text-right">Approved Fee</th>
                  <th className="py-3 px-3.5 text-right">Settled Paid</th>
                  <th className="py-3 px-4">Insurance Claim Status</th>
                  <th className="py-3 px-4 text-right">Customer Outstanding</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branchPlans
                  .filter((p) => {
                    if (!searchQuery.trim()) return true;
                    const pt = patientsMap[p.patient_id];
                    return `${p.plan_number} ${p.title} ${pt?.full_name_en || ''} ${pt?.file_number || ''}`
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase());
                  })
                  .map((p) => {
                    const pt = patientsMap[p.patient_id];
                    const fin = planFinancialMap[p.id] || computePlanFinancialSummary(p, []);
                    const ppProgress = computePaymentPlanProgress(p, fin.realizedPaidAmount);

                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-extrabold text-blue-700 dark:text-blue-400">{p.plan_number}</div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            p.specialty === 'ORTHO' ? 'bg-orange-100 text-orange-800' : 'bg-blue-100 text-blue-800'
                          }`}>
                            {p.specialty || 'DENTAL'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {onOpenPatientFile && pt?.id ? (
                            <button
                              type="button"
                              onClick={() => onOpenPatientFile(pt.id)}
                              className="text-left font-extrabold text-slate-900 dark:text-white hover:text-[#1C8DCD] hover:underline cursor-pointer"
                            >
                              {pt.full_name_en}
                            </button>
                          ) : (
                            <div className="font-bold text-slate-900 dark:text-white">{pt?.full_name_en || 'Patient'}</div>
                          )}
                          <div className="text-[11px] text-slate-500">{pt?.file_number} • {pt?.phone}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{p.title}</div>
                          <div className="text-[11px] text-slate-500">{p.doctor_name}</div>
                          {ppProgress && (
                            <div className="mt-1 inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                              <span>
                                📅 Payment Plan ({ppProgress.paidCount}/{ppProgress.totalCount} Paid)
                              </span>
                              {ppProgress.nextDueInstallment && (
                                <span>
                                  • Next: {formatCurrency(ppProgress.nextDueInstallment.due_portion)} ({formatDate(ppProgress.nextDueInstallment.due_date)})
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3.5 font-bold text-orange-600">
                          {p.completed_sittings || 0} / {p.total_sittings}
                        </td>
                        <td className="py-3.5 px-3.5 text-right font-mono font-bold">{formatCurrency(fin.approvedAmount)}</td>
                        <td className="py-3.5 px-3.5 text-right font-mono font-bold text-emerald-600">
                          {formatCurrency(fin.realizedPaidAmount)}
                        </td>

                        {/* Insurance Claim Status Column */}
                        <td className="py-3.5 px-4">
                          {fin.insuranceNotReceivedTillDate > 0 ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 text-[10px] font-black">
                                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>Insurance Amount Not Received Till Date: {formatCurrency(fin.insuranceNotReceivedTillDate)}</span>
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                {fin.insurancePendingVerification > 0 && (
                                  <span className="text-purple-700 dark:text-purple-300 font-bold">
                                    ⏳ Unverified: {formatCurrency(fin.insurancePendingVerification)}
                                  </span>
                                )}
                                {fin.insuranceConfirmedUnreconciled > 0 && (
                                  <span className="text-indigo-700 dark:text-indigo-300 font-bold">
                                    ✔ Confirmed Insurance Amt: {formatCurrency(fin.insuranceConfirmedUnreconciled)}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setViewMode('INSURANCE_QUEUE')}
                                  className="font-extrabold text-[#1C8DCD] hover:underline cursor-pointer"
                                >
                                  Verify / Reconcile →
                                </button>
                              </div>
                            </div>
                          ) : fin.insuranceReconciled > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Insurance Reconciled ({formatCurrency(fin.insuranceReconciled)})</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Direct / Self-Pay</span>
                          )}
                        </td>

                        {/* Customer Outstanding (Clears ONLY after direct pay OR Insurance Reconciliation!) */}
                        <td className="py-3.5 px-4 text-right">
                          <div className={`font-mono font-black text-sm ${
                            fin.customerOutstanding > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                          }`}>
                            {formatCurrency(fin.customerOutstanding)}
                          </div>
                          {fin.insuranceNotReceivedTillDate > 0 && fin.unallocatedDirectCopay === 0 && (
                            <span className="text-[9px] font-extrabold text-amber-700 dark:text-amber-300 block">
                              Pending Insurance Reconcile
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPaymentPlanTarget(p)}
                              className={`px-2.5 py-1.5 rounded-xl font-extrabold cursor-pointer border text-[11px] ${
                                ppProgress
                                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600'
                                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100'
                              }`}
                              title="Create or edit Monthly / Custom Payment Plan"
                            >
                              {ppProgress ? 'Edit Plan' : 'Payment Plan'}
                            </button>
                            {fin.customerOutstanding > 0 ? (
                              fin.unallocatedDirectCopay > 0 ? (
                                <button
                                  onClick={() => handleOpenCollectModal(p)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
                                >
                                  Collect Split / BHD
                                </button>
                              ) : (
                                <>
                                  <button
                                    onClick={() => setViewMode('INSURANCE_QUEUE')}
                                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold cursor-pointer"
                                  >
                                    Reconcile Insurance
                                  </button>
                                  <button
                                    onClick={() => handleOpenCollectModal(p)}
                                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                                    title="Collect additional direct payment if needed"
                                  >
                                    + Collect
                                  </button>
                                </>
                              )
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                ✔ CLEARED IN FULL
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'INSURANCE_QUEUE' ? (
        /* =====================================================================
           VIEW 2: 3-STAGE INSURANCE VERIFICATION & RECONCILIATION QUEUE
           ===================================================================== */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-purple-200 dark:border-purple-900/70 overflow-hidden shadow-xs">
          <div className="p-4 bg-purple-50/70 dark:bg-purple-950/30 border-b border-purple-200 dark:border-purple-900/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="px-2 py-0.5 rounded bg-purple-600 text-white text-[10px] font-black uppercase">
                INSURANCE VERIFICATION & SETTLEMENT RECONCILIATION
              </span>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1">
                Step 1: Verify with Insurance & Confirm (Moves to Insurance Amount) ➔ Step 2: Reconcile Payout (Clears Customer Outstanding)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Until an Insurance claim is Reconciled, the patient's plan displays <strong>"Insurance Amount Not Received Till Date"</strong> and Customer Outstanding remains open.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 uppercase text-[11px] font-black text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Receipt & Date</th>
                  <th className="py-3 px-4">Patient & Plan</th>
                  <th className="py-3 px-4">Insurance Company & Policy</th>
                  <th className="py-3 px-4">Lifecycle Stage</th>
                  <th className="py-3 px-4 text-right">Claim / Confirmed Amt</th>
                  <th className="py-3 px-4 text-right">Verification / Reconciliation Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allInsuranceClaimRows
                  .filter((r) => {
                    if (!searchQuery.trim()) return true;
                    const q = searchQuery.toLowerCase();
                    return `${r.collection.receipt_number} ${r.patient?.full_name_en || ''} ${r.split.insurance_company || ''} ${r.split.preauth_code || ''} ${r.plan?.plan_number || ''}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .map((row) => {
                    const { collection: col, split: sp, patient: pt, plan: tp, status } = row;
                    const claimAmt = Number(sp.reconciled_amount ?? sp.verified_confirmed_amount ?? sp.amount ?? 0);

                    return (
                      <tr key={row.id} className="hover:bg-purple-50/30 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-extrabold text-slate-900 dark:text-white">{col.receipt_number}</div>
                          <div className="text-[11px] text-slate-500">{formatDate(col.payment_date)}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-extrabold text-slate-900 dark:text-white">{pt?.full_name_en || 'Patient'}</div>
                          <div className="text-[11px] text-slate-500">
                            {pt?.file_number} • <span className="font-mono text-blue-600">{tp?.plan_number || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-purple-900 dark:text-purple-200">{sp.insurance_company || 'Insurance'}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {sp.policy_member_no ? `Policy: ${sp.policy_member_no}` : 'Policy: -'}
                            {sp.preauth_code ? ` • Approval: ${sp.preauth_code}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {status === 'PENDING_VERIFICATION' ? (
                            <div className="space-y-0.5">
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                                1. Awaiting Insurance Verification
                              </span>
                              <div className="text-[10px] font-bold text-rose-600">
                                ⚠ Insurance Amount Not Received Till Date
                              </div>
                            </div>
                          ) : status === 'VERIFIED_CONFIRMED' ? (
                            <div className="space-y-0.5">
                              <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-900 dark:bg-purple-950 dark:text-purple-200 border border-purple-300 text-[10px] font-black uppercase">
                                2. Confirmed in Insurance Amount (Unreconciled)
                              </span>
                              <div className="text-[10px] font-bold text-rose-600">
                                ⚠ Insurance Amount Not Received Till Date • Verified by {sp.verified_by_name || 'Staff'}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                                ✔ 3. Reconciled & Settled
                              </span>
                              <div className="text-[10px] text-slate-500 font-mono">
                                Ref: {sp.reconciled_bank_ref} • {sp.reconciled_date ? formatDate(sp.reconciled_date) : ''}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-black text-sm text-purple-700 dark:text-purple-300">
                          {formatCurrency(claimAmt)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {status === 'PENDING_VERIFICATION' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyingClaim({ collection: col, split: sp });
                                setVerifyApprovalCode(sp.preauth_code || '');
                                setVerifyConfirmedAmount(String(sp.amount || ''));
                                setVerifyNotes('');
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold cursor-pointer shadow-2xs"
                            >
                              ✔ Verify & Confirm Insurance
                            </button>
                          ) : status === 'VERIFIED_CONFIRMED' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReconcilingClaim({ collection: col, split: sp });
                                setReconcileAmount(String(sp.verified_confirmed_amount ?? sp.amount ?? ''));
                                setReconcileBankRef('');
                                setReconcileNotes('');
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer shadow-2xs"
                            >
                              🏦 Reconcile & Clear Customer Outstanding
                            </button>
                          ) : (
                            <span className="text-[11px] font-extrabold text-emerald-600">
                              ✔ Customer Cleared
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                {allInsuranceClaimRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-semibold">
                      No Insurance Pay claims recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'DATE_WISE' && isAdminOrSuperAdmin ? (
        /* =====================================================================
           VIEW 4 (ADMIN & SUPER ADMIN): DATE-WISE / WEEK-WISE / MONTH-WISE SUMMARY
           ===================================================================== */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#1C8DCD]" />
                <span>Admin Collection Summary ({activePeriodLabel})</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Grouped by {dateWiseGroupBy === 'DAY' ? 'Date' : dateWiseGroupBy === 'WEEK' ? 'Week' : 'Month'} • Click any row to open those exact receipts
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold">
              {[
                { id: 'DAY', label: 'Date-Wise' },
                { id: 'WEEK', label: 'Week-Wise' },
                { id: 'MONTH', label: 'Month-Wise' }
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setDateWiseGroupBy(g.id)}
                  className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                    dateWiseGroupBy === g.id
                      ? 'bg-[#0a2540] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
                className="uppercase text-[11px] font-bold"
              >
                <tr>
                  <th className="py-3 px-4">{dateWiseGroupBy === 'DAY' ? 'Date' : dateWiseGroupBy === 'WEEK' ? 'Week Range' : 'Month'}</th>
                  <th className="py-3 px-3 text-center">Receipts</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">QR Pay</th>
                  <th className="py-3 px-3 text-right">Bank Transfer</th>
                  <th className="py-3 px-3 text-right">Cheque</th>
                  <th className="py-3 px-3 text-right">Ins. Reconciled</th>
                  <th className="py-3 px-3 text-right">Ins. Not Recv</th>
                  <th className="py-3 px-4 text-right">Settled Total (BHD)</th>
                  <th className="py-3 px-4 text-right">Drill-Down</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dateWiseRows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                      {row.count}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(row.breakup.CASH)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-sky-700 dark:text-sky-400">
                      {formatCurrency(row.breakup.QR_PAY)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-indigo-700 dark:text-indigo-400">
                      {formatCurrency(row.breakup.BANK_TRANSFER)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                      {formatCurrency(row.breakup.CHEQUE)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-purple-700 dark:text-purple-300">
                      {formatCurrency(row.breakup.INSURANCE_RECONCILED)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                      {formatCurrency(row.breakup.TOTAL_INSURANCE_NOT_RECEIVED)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-emerald-700 dark:text-emerald-400 text-sm">
                      {formatCurrency(row.breakup.TOTAL_DIRECT_AND_RECONCILED)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setDateFrom(row.drillFrom);
                          setDateTo(row.drillTo);
                          setDatePreset('CUSTOM');
                          setViewMode('RECEIPTS');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-extrabold cursor-pointer hover:bg-sky-100"
                      >
                        View Receipts →
                      </button>
                    </td>
                  </tr>
                ))}
                {dateWiseRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500 font-semibold">
                      No collections recorded in the selected period ({activePeriodLabel}).
                    </td>
                  </tr>
                )}
              </tbody>
              {dateWiseRows.length > 0 && (
                <tfoot className="bg-slate-100 dark:bg-slate-800/80 font-black border-t-2 border-slate-300 dark:border-slate-700">
                  <tr>
                    <td className="py-3 px-4 uppercase text-[11px]">Period Grand Total</td>
                    <td className="py-3 px-3 text-center font-mono">{periodCollections.length}</td>
                    <td className="py-3 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(collectionBreakup.CASH)}</td>
                    <td className="py-3 px-3 text-right font-mono text-sky-700 dark:text-sky-400">{formatCurrency(collectionBreakup.QR_PAY)}</td>
                    <td className="py-3 px-3 text-right font-mono text-indigo-700 dark:text-indigo-400">{formatCurrency(collectionBreakup.BANK_TRANSFER)}</td>
                    <td className="py-3 px-3 text-right font-mono text-amber-700 dark:text-amber-400">{formatCurrency(collectionBreakup.CHEQUE)}</td>
                    <td className="py-3 px-3 text-right font-mono text-purple-700 dark:text-purple-300">{formatCurrency(collectionBreakup.INSURANCE_RECONCILED)}</td>
                    <td className="py-3 px-3 text-right font-mono text-rose-600 dark:text-rose-400">{formatCurrency(collectionBreakup.TOTAL_INSURANCE_NOT_RECEIVED)}</td>
                    <td className="py-3 px-4 text-right font-mono text-sm text-emerald-700 dark:text-emerald-400">{formatCurrency(collectionBreakup.TOTAL_DIRECT_AND_RECONCILED)}</td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : (
        /* =====================================================================
           VIEW 3: CASHIER RECEIPT REGISTER (DATE-FILTERED WITH SPLIT BREAKUP PILLS)
           ===================================================================== */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
                className="uppercase text-[11px] font-bold"
              >
                <tr>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Split Payment Method Breakup</th>
                  <th className="py-3 px-4">Collected By & Notes</th>
                  <th className="py-3 px-4 text-right">Total Receipt (BHD)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(() => {
                  const visibleReceipts = periodCollections.filter((c) => {
                    const splits = normalizeCollectionSplits(c);
                    if (methodFilter !== 'ALL' && !splits.some((s) => s.method === methodFilter)) {
                      return false;
                    }
                    if (!searchQuery.trim()) return true;
                    const pt = patientsMap[c.patient_id];
                    return `${c.receipt_number} ${pt?.full_name_en || ''} ${formatReceiptMethodLabel(c)} ${c.notes || ''}`
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase());
                  });
                  if (visibleReceipts.length === 0) {
                    return (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500 font-semibold">
                          No receipts found for <strong>{activePeriodLabel}</strong>
                          {methodFilter !== 'ALL' ? ` with method ${methodFilter}` : ''}.
                        </td>
                      </tr>
                    );
                  }
                  return visibleReceipts.map((c) => {
                    const pt = patientsMap[c.patient_id];
                    const splits = normalizeCollectionSplits(c);

                    return (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 px-4 font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                          {c.receipt_number}
                        </td>
                        <td className="py-3.5 px-4">{formatDate(c.payment_date)}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{pt?.full_name_en || 'Patient'}</div>
                          <div className="text-[11px] text-slate-500">{pt?.file_number}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {splits.map((sp) => {
                              const meta = getPaymentMethodMeta(sp.method);
                              return (
                                <span
                                  key={sp.id}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${meta.badgeClass}`}
                                >
                                  {meta.short}: {formatCurrency(sp.amount)}
                                  {sp.method === 'INSURANCE_PAY' && sp.insurance_status !== 'RECONCILED'
                                    ? ' (Not Recv)'
                                    : sp.method === 'INSURANCE_PAY'
                                      ? ' (Reconciled)'
                                      : ''}
                                </span>
                              );
                            })}
                          </div>
                          {c.reference_no && (
                            <div className="text-[10px] font-mono text-slate-400 mt-1">Ref: {c.reference_no}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-700 dark:text-slate-300">{c.collected_by_name}</div>
                          <div className="text-[11px] text-slate-500">{c.notes}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-sm font-black text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(c.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => setReceiptPreview(c)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold cursor-pointer inline-flex items-center gap-1"
                            title="Preview & Print Official A5 Receipt"
                          >
                            <Printer className="w-3 h-3" />
                            <span>A5 Receipt</span>
                          </button>
                          <button
                            onClick={() => handleDeleteReceipt(c)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 cursor-pointer"
                            title="Delete / Void Receipt"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: COLLECT TREATMENT PLAN INSTALLMENT (SPLIT PAYMENT + INSURANCE)
         ===================================================================== */}
      {activePlan && (() => {
        const fin = planFinancialMap[activePlan.id] || computePlanFinancialSummary(activePlan, []);
        const pt = patientsMap[activePlan.patient_id];
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 sm:p-7 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                    SPLIT PAYMENT & INSURANCE COLLECTION
                  </span>
                  <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white mt-1">
                    Collect Treatment Plan Installment — {activePlan.plan_number}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pt?.full_name_en || 'Patient'} ({pt?.file_number || '-'}) • {activePlan.title}
                  </p>
                </div>
                <button onClick={() => setActivePlan(null)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Plan Standing Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Approved Plan</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white">{formatCurrency(fin.approvedAmount)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <span className="text-[10px] font-bold uppercase text-emerald-600 block">Settled Paid</span>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">{formatCurrency(fin.realizedPaidAmount)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900">
                  <span className="text-[10px] font-bold uppercase text-purple-600 block">Ins. Not Recv</span>
                  <span className="font-mono font-black text-purple-700 dark:text-purple-300">{formatCurrency(fin.insuranceNotReceivedTillDate)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                  <span className="text-[10px] font-bold uppercase text-rose-600 block">Customer Outstanding</span>
                  <span className="font-mono font-black text-rose-700 dark:text-rose-400">{formatCurrency(fin.customerOutstanding)}</span>
                </div>
              </div>

              <form onSubmit={handleRecordCollection} className="space-y-4">
                <SplitPaymentLinesEditor
                  splits={paymentSplits}
                  setSplits={setPaymentSplits}
                  targetBalance={fin.unallocatedDirectCopay > 0 ? fin.unallocatedDirectCopay : fin.customerOutstanding}
                  formatCurrency={formatCurrency}
                />

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Receipt Remarks / Sitting Notes</label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="e.g. Sitting 2 split payment (Cash + BenefitPay QR + Insurance claim)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActivePlan(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                  >
                    Save Split Payment & Issue Receipt
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          MODAL 2: VERIFY FROM INSURANCE COMPANY & CONFIRM BY USER (MOVES TO INSURANCE AMOUNT)
         ===================================================================== */}
      {verifyingClaim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 border border-purple-300 dark:border-purple-800 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="px-2 py-0.5 rounded bg-purple-600 text-white text-[10px] font-black uppercase">
                  STEP 1 • INSURANCE COMPANY VERIFICATION
                </span>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-1">
                  Verify & Confirm Insurance Claim
                </h3>
                <p className="text-xs text-slate-500">
                  {verifyingClaim.split.insurance_company} • Receipt {verifyingClaim.collection.receipt_number}
                </p>
              </div>
              <button onClick={() => setVerifyingClaim(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmInsuranceVerification} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                Once confirmed, this amount moves into the <strong>Confirmed Insurance Amount</strong> bucket. Customer Outstanding will still show <strong>"Insurance Amount Not Received Till Date"</strong> until payment is reconciled.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">
                    Insurance Approval / Claim Ref *
                  </label>
                  <input
                    type="text"
                    required
                    value={verifyApprovalCode}
                    onChange={(e) => setVerifyApprovalCode(e.target.value)}
                    placeholder="e.g. GIG-APR-88412"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">
                    Confirmed Insurance Amount (BHD) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={verifyConfirmedAmount}
                    onChange={(e) => setVerifyConfirmedAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-800 font-mono font-black text-purple-800 dark:text-purple-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">Verification Notes</label>
                <input
                  type="text"
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Verified via insurer portal / approval desk..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setVerifyingClaim(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold cursor-pointer">
                  ✔ Confirm & Move to Insurance Amount
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: RECONCILE INSURANCE SETTLEMENT -> CLEARS CUSTOMER OUTSTANDING!
         ===================================================================== */}
      {reconcilingClaim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 border border-emerald-300 dark:border-emerald-800 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase">
                  STEP 2 • INSURANCE PAYOUT RECONCILIATION
                </span>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-1">
                  Reconcile Insurance Payment & Clear Customer Outstanding
                </h3>
                <p className="text-xs text-slate-500">
                  {reconcilingClaim.split.insurance_company} • Approval: {reconcilingClaim.split.preauth_code || '-'}
                </p>
              </div>
              <button onClick={() => setReconcilingClaim(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmInsuranceReconciliation} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                Reconciling confirms that the Insurance Company funds have been received by the clinic and <strong>clears this amount from Customer Outstanding</strong>.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">Settlement Date *</label>
                  <input
                    type="date"
                    required
                    value={reconcileDate}
                    onChange={(e) => setReconcileDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">Received Via *</label>
                  <select
                    value={reconcileMode}
                    onChange={(e) => setReconcileMode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer / EFT</option>
                    <option value="CHEQUE">Insurance Settlement Cheque</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">Bank / Batch Settlement Ref *</label>
                  <input
                    type="text"
                    required
                    value={reconcileBankRef}
                    onChange={(e) => setReconcileBankRef(e.target.value)}
                    placeholder="e.g. EFT-2026-9012"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-500 mb-1">Reconciled Amount (BHD) *</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={reconcileAmount}
                    onChange={(e) => setReconcileAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 font-mono font-black text-emerald-800 dark:text-emerald-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">Reconciliation Notes</label>
                <input
                  type="text"
                  value={reconcileNotes}
                  onChange={(e) => setReconcileNotes(e.target.value)}
                  placeholder="e.g. Monthly GIG batch transfer reconciled by Accounts..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setReconcilingClaim(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer">
                  🏦 Confirm Reconciliation & Clear Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          PRINTABLE OFFICIAL A5 SPLIT-PAYMENT RECEIPT MODAL
         ===================================================================== */}
      {receiptPreview && (
        <OfficialA5ReceiptModal
          receipt={receiptPreview}
          patient={patientsMap[receiptPreview.patient_id]}
          plan={plansMap[receiptPreview.treatment_plan_id] || null}
          planCollections={
            receiptPreview.treatment_plan_id
              ? collections.filter((c) => c.treatment_plan_id === receiptPreview.treatment_plan_id)
              : []
          }
          doctor={
            doctorsMap[
              receiptPreview.doctor_id || plansMap[receiptPreview.treatment_plan_id]?.doctor_id
            ] || null
          }
          branch={
            (branches || []).find((b) => b.id === receiptPreview.branch_id) || activeBranch
          }
          settings={settings}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onClose={() => setReceiptPreview(null)}
        />
      )}

      {/* =====================================================================
          FLEXIBLE PATIENT PAYMENT PLAN MODAL (EQUAL MONTHLY OR CUSTOM AMOUNTS)
         ===================================================================== */}
      {paymentPlanTarget && (
        <TreatmentPaymentPlanModal
          plan={paymentPlanTarget}
          patient={patientsMap[paymentPlanTarget.patient_id]}
          realizedPaidAmount={
            (planFinancialMap[paymentPlanTarget.id] || computePlanFinancialSummary(paymentPlanTarget, [])).realizedPaidAmount
          }
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onSave={(payload) => handleSavePaymentPlan(paymentPlanTarget, payload)}
          onRemove={() => handleSavePaymentPlan(paymentPlanTarget, null)}
          onClose={() => setPaymentPlanTarget(null)}
        />
      )}
    </div>
  );
}
