// ============================================================================
// SPLIT PAYMENT, COLLECTION BREAKUP & 3-STAGE INSURANCE RECONCILIATION ENGINE
// Methods: CASH | QR_PAY | BANK_TRANSFER | CHEQUE | INSURANCE_PAY
// Insurance Lifecycle:
//   1. PENDING_VERIFICATION -> Submitted, awaiting Insurance Company verification
//   2. VERIFIED_CONFIRMED   -> Verified with Insurance & Confirmed by User -> Moves to "Insurance Amount"
//                              (Customer Outstanding does NOT clear yet; shows "Insurance Amount Not Received Till Date")
//   3. RECONCILED           -> Insurance payout received & reconciled -> Clears Customer Outstanding!
// ============================================================================

export const PAYMENT_METHOD_OPTIONS = [
  { id: 'CASH', label: 'Cash (BHD)', short: 'Cash', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' },
  { id: 'QR_PAY', label: 'QR Pay (BenefitPay / Scan)', short: 'QR Pay', badgeClass: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' },
  { id: 'BANK_TRANSFER', label: 'Bank Transfer / IBAN / POS', short: 'Bank Transfer', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800' },
  { id: 'CHEQUE', label: 'Cheque', short: 'Cheque', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' },
  { id: 'INSURANCE_PAY', label: 'Insurance Pay (Verify & Reconcile)', short: 'Insurance Pay', badgeClass: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800' }
];

export const BAHRAIN_INSURANCE_COMPANIES = [
  'GIG Bahrain (Gulf Insurance Group)',
  'Solidarity Bahrain',
  'MedNet Bahrain',
  'NextCare',
  'GlobeMed Bahrain',
  'Bupa Global / Arabia',
  'Takaful International',
  'SNIC Insurance',
  'Cigna Healthcare',
  'Other Insurance Provider'
];

export function normalizeCanonicalMethod(rawMethod = '') {
  const m = String(rawMethod || '').toUpperCase().trim();
  if (m === 'CASH') return 'CASH';
  if (m === 'QR_PAY' || m === 'BENEFIT_PAY' || m === 'BENEFIT') return 'QR_PAY';
  if (m === 'BANK_TRANSFER' || m === 'BANK' || m === 'CREDIMAX' || m === 'EAZYPAY' || m === 'CARD') return 'BANK_TRANSFER';
  if (m === 'CHEQUE' || m === 'CHECK') return 'CHEQUE';
  if (m === 'INSURANCE_PAY' || m === 'INSURANCE') return 'INSURANCE_PAY';
  return 'CASH';
}

export function getPaymentMethodMeta(rawMethod = '') {
  const canonical = normalizeCanonicalMethod(rawMethod);
  return PAYMENT_METHOD_OPTIONS.find((o) => o.id === canonical) || PAYMENT_METHOD_OPTIONS[0];
}

export function createDefaultSplitLine(amount = '', method = 'CASH') {
  return {
    id: `spl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    method,
    amount: amount !== undefined && amount !== null ? String(amount) : '',
    reference_no: '',
    bank_name: '',
    cheque_date: '',
    insurance_company: BAHRAIN_INSURANCE_COMPANIES[0],
    policy_member_no: '',
    preauth_code: '',
    verified_immediately: false
  };
}

// Normalize any collection record (multi-split OR legacy single-method) into a clean array of split objects
export function normalizeCollectionSplits(col) {
  if (!col) return [];
  if (Array.isArray(col.payment_splits) && col.payment_splits.length > 0) {
    return col.payment_splits.map((s, idx) => {
      const method = normalizeCanonicalMethod(s.method);
      return {
        ...s,
        id: s.id || `${col.id}-spl-${idx + 1}`,
        method,
        amount: Number(Number(s.amount || 0).toFixed(3)),
        insurance_status:
          method === 'INSURANCE_PAY'
            ? s.insurance_status || 'PENDING_VERIFICATION'
            : 'NOT_APPLICABLE'
      };
    });
  }

  // Legacy single-method record fallback
  const legacyMethod = normalizeCanonicalMethod(col.payment_method);
  return [
    {
      id: `${col.id}-spl-1`,
      method: legacyMethod,
      amount: Number(Number(col.amount || 0).toFixed(3)),
      reference_no: col.reference_no || '',
      bank_name: col.bank_name || '',
      cheque_date: col.cheque_date || '',
      insurance_company: col.insurance_company || 'Insurance Provider',
      policy_member_no: col.policy_member_no || '',
      preauth_code: col.reference_no || '',
      insurance_status:
        legacyMethod === 'INSURANCE_PAY'
          ? col.insurance_status || 'RECONCILED'
          : 'NOT_APPLICABLE'
    }
  ];
}

// Build human-readable summary label of payment methods for a receipt (e.g. "SPLIT: Cash + QR Pay + Insurance")
export function formatReceiptMethodLabel(col) {
  const splits = normalizeCollectionSplits(col);
  if (splits.length === 0) return col?.payment_method || 'CASH';
  if (splits.length === 1) {
    return getPaymentMethodMeta(splits[0].method).short;
  }
  const uniqueNames = Array.from(new Set(splits.map((s) => getPaymentMethodMeta(s.method).short)));
  return `SPLIT (${uniqueNames.join(' + ')})`;
}

// Compute exact financial standing for a single Treatment Plan given its collections
export function computePlanFinancialSummary(plan, planCollections = []) {
  const approvedAmount = Number(Number(plan?.approved_amount || 0).toFixed(3));

  let directReceived = 0; // Cash + QR Pay + Bank Transfer + Cheque (Settled immediately)
  let insurancePendingVerification = 0; // Stage 1: Needs Insurance Company Verification
  let insuranceConfirmedUnreconciled = 0; // Stage 2: Confirmed -> In "Insurance Amount", NOT received till date!
  let insuranceReconciled = 0; // Stage 3: Reconciled -> Received from Insurance, clears Customer Outstanding!

  const methodTotals = {
    CASH: 0,
    QR_PAY: 0,
    BANK_TRANSFER: 0,
    CHEQUE: 0,
    INSURANCE_PAY: 0
  };

  const pendingInsuranceClaims = [];

  planCollections.forEach((col) => {
    const splits = normalizeCollectionSplits(col);
    splits.forEach((sp) => {
      const rawAmt = Number(sp.amount || 0);
      if (rawAmt <= 0) return;

      if (sp.method !== 'INSURANCE_PAY') {
        directReceived += rawAmt;
        methodTotals[sp.method] = Number(((methodTotals[sp.method] || 0) + rawAmt).toFixed(3));
      } else {
        const status = sp.insurance_status || 'PENDING_VERIFICATION';
        if (status === 'RECONCILED') {
          const recAmt = Number(sp.reconciled_amount ?? sp.verified_confirmed_amount ?? rawAmt);
          insuranceReconciled += recAmt;
          methodTotals.INSURANCE_PAY = Number((methodTotals.INSURANCE_PAY + recAmt).toFixed(3));
        } else if (status === 'VERIFIED_CONFIRMED') {
          const confAmt = Number(sp.verified_confirmed_amount ?? rawAmt);
          insuranceConfirmedUnreconciled += confAmt;
          methodTotals.INSURANCE_PAY = Number((methodTotals.INSURANCE_PAY + confAmt).toFixed(3));
          pendingInsuranceClaims.push({
            collectionId: col.id,
            receiptNumber: col.receipt_number,
            paymentDate: col.payment_date,
            patientId: col.patient_id,
            planId: col.treatment_plan_id,
            split: sp,
            effectiveClaimAmount: confAmt
          });
        } else {
          // PENDING_VERIFICATION (or REJECTED if 0)
          if (status !== 'REJECTED') {
            insurancePendingVerification += rawAmt;
            methodTotals.INSURANCE_PAY = Number((methodTotals.INSURANCE_PAY + rawAmt).toFixed(3));
            pendingInsuranceClaims.push({
              collectionId: col.id,
              receiptNumber: col.receipt_number,
              paymentDate: col.payment_date,
              patientId: col.patient_id,
              planId: col.treatment_plan_id,
              split: sp,
              effectiveClaimAmount: rawAmt
            });
          }
        }
      }
    });
  });

  directReceived = Number(directReceived.toFixed(3));
  insurancePendingVerification = Number(insurancePendingVerification.toFixed(3));
  insuranceConfirmedUnreconciled = Number(insuranceConfirmedUnreconciled.toFixed(3));
  insuranceReconciled = Number(insuranceReconciled.toFixed(3));

  const insuranceNotReceivedTillDate = Number(
    (insurancePendingVerification + insuranceConfirmedUnreconciled).toFixed(3)
  );

  // Realized/Settled Paid Amount (ONLY Direct Payments + RECONCILED Insurance!)
  const realizedPaidAmount = Number((directReceived + insuranceReconciled).toFixed(3));

  // Customer Outstanding ONLY clears once Insurance is RECONCILED!
  const customerOutstanding = Math.max(0, Number((approvedAmount - realizedPaidAmount).toFixed(3)));

  // Unallocated patient copay balance (after accounting for pending/confirmed insurance claims)
  const unallocatedDirectCopay = Math.max(
    0,
    Number((customerOutstanding - insuranceNotReceivedTillDate).toFixed(3))
  );

  return {
    approvedAmount,
    directReceived,
    insurancePendingVerification,
    insuranceConfirmedUnreconciled,
    insuranceReconciled,
    insuranceNotReceivedTillDate,
    realizedPaidAmount,
    customerOutstanding,
    unallocatedDirectCopay,
    methodTotals,
    pendingInsuranceClaims
  };
}

// Compute branch-wide Collection Breakup across all Payment Methods & Insurance Lifecycle Buckets
export function computeBranchCollectionBreakup(collectionsList = []) {
  const breakup = {
    CASH: 0,
    QR_PAY: 0,
    BANK_TRANSFER: 0,
    CHEQUE: 0,
    INSURANCE_PENDING_VERIFICATION: 0,
    INSURANCE_CONFIRMED_UNRECONCILED: 0, // "Insurance Amount" (Confirmed, awaiting reconciliation)
    INSURANCE_RECONCILED: 0,
    TOTAL_DIRECT_AND_RECONCILED: 0,
    TOTAL_INSURANCE_NOT_RECEIVED: 0,
    pendingClaimsList: []
  };

  collectionsList.forEach((col) => {
    const splits = normalizeCollectionSplits(col);
    splits.forEach((sp) => {
      const amt = Number(sp.amount || 0);
      if (amt <= 0) return;

      if (sp.method !== 'INSURANCE_PAY') {
        breakup[sp.method] = Number(((breakup[sp.method] || 0) + amt).toFixed(3));
        breakup.TOTAL_DIRECT_AND_RECONCILED = Number(
          (breakup.TOTAL_DIRECT_AND_RECONCILED + amt).toFixed(3)
        );
      } else {
        const st = sp.insurance_status || 'PENDING_VERIFICATION';
        if (st === 'RECONCILED') {
          const recAmt = Number(sp.reconciled_amount ?? sp.verified_confirmed_amount ?? amt);
          breakup.INSURANCE_RECONCILED = Number((breakup.INSURANCE_RECONCILED + recAmt).toFixed(3));
          breakup.TOTAL_DIRECT_AND_RECONCILED = Number(
            (breakup.TOTAL_DIRECT_AND_RECONCILED + recAmt).toFixed(3)
          );
        } else if (st === 'VERIFIED_CONFIRMED') {
          const confAmt = Number(sp.verified_confirmed_amount ?? amt);
          breakup.INSURANCE_CONFIRMED_UNRECONCILED = Number(
            (breakup.INSURANCE_CONFIRMED_UNRECONCILED + confAmt).toFixed(3)
          );
          breakup.TOTAL_INSURANCE_NOT_RECEIVED = Number(
            (breakup.TOTAL_INSURANCE_NOT_RECEIVED + confAmt).toFixed(3)
          );
          breakup.pendingClaimsList.push({
            collection: col,
            split: sp,
            effectiveAmount: confAmt
          });
        } else if (st !== 'REJECTED') {
          breakup.INSURANCE_PENDING_VERIFICATION = Number(
            (breakup.INSURANCE_PENDING_VERIFICATION + amt).toFixed(3)
          );
          breakup.TOTAL_INSURANCE_NOT_RECEIVED = Number(
            (breakup.TOTAL_INSURANCE_NOT_RECEIVED + amt).toFixed(3)
          );
          breakup.pendingClaimsList.push({
            collection: col,
            split: sp,
            effectiveAmount: amt
          });
        }
      }
    });
  });

  return breakup;
}

// Persist recalculated paid_amount, balance_amount & insurance tracking fields onto db.treatment_plans
export async function recalculateAndPersistPlanFinancials({ planId, db, syncEngine }) {
  if (!planId || !db) return null;
  const plan = await db.treatment_plans.get(planId);
  if (!plan) return null;

  const planCols = await db.collections.where('treatment_plan_id').equals(planId).toArray();
  const summary = computePlanFinancialSummary(plan, planCols);
  const nowIso = new Date().toISOString();

  const updatedPlan = {
    ...plan,
    paid_amount: summary.realizedPaidAmount,
    balance_amount: summary.customerOutstanding,
    direct_paid_amount: summary.directReceived,
    insurance_pending_verification_amount: summary.insurancePendingVerification,
    insurance_confirmed_amount: summary.insuranceConfirmedUnreconciled,
    insurance_reconciled_amount: summary.insuranceReconciled,
    insurance_not_received_amount: summary.insuranceNotReceivedTillDate,
    unallocated_copay_amount: summary.unallocatedDirectCopay,
    updated_at: nowIso
  };

  await db.treatment_plans.put(updatedPlan);
  if (syncEngine) {
    await syncEngine.queueChange('treatment_plans', planId, 'UPDATE', updatedPlan);
  }
  return { updatedPlan, summary };
}

// Validate & transform UI split payment draft rows into clean persisted splits + totals
export function buildValidatedPaymentSplits(draftSplits = [], currentUser = null) {
  const nowIso = new Date().toISOString();
  const validRows = draftSplits.filter((r) => Number(r.amount) > 0);
  if (validRows.length === 0) {
    return { ok: false, error: 'Please enter at least one payment method with an amount greater than BD 0.000.' };
  }

  const persistedSplits = [];
  let directTotal = 0;
  let insuranceTotal = 0;

  for (let i = 0; i < validRows.length; i++) {
    const r = validRows[i];
    const amt = Number(Number(r.amount || 0).toFixed(3));
    const method = normalizeCanonicalMethod(r.method);

    if (method === 'CHEQUE' && !String(r.reference_no || '').trim()) {
      return { ok: false, error: `Please enter the Cheque Number for Split Line #${i + 1}.` };
    }
    if (method === 'INSURANCE_PAY' && !String(r.insurance_company || '').trim()) {
      return { ok: false, error: `Please select or enter the Insurance Company for Split Line #${i + 1}.` };
    }

    const isVerifiedNow = method === 'INSURANCE_PAY' && Boolean(r.verified_immediately);
    if (isVerifiedNow && !String(r.preauth_code || '').trim()) {
      return {
        ok: false,
        error: `Please enter the Insurance Approval / Pre-Auth Code to confirm Insurance verification on Split Line #${i + 1}.`
      };
    }

    if (method === 'INSURANCE_PAY') {
      insuranceTotal += amt;
    } else {
      directTotal += amt;
    }

    persistedSplits.push({
      id: r.id || `spl-${Date.now()}-${i + 1}`,
      method,
      amount: amt,
      reference_no: String(r.reference_no || '').trim() || null,
      bank_name: String(r.bank_name || '').trim() || null,
      cheque_date: r.cheque_date || null,
      insurance_company: method === 'INSURANCE_PAY' ? String(r.insurance_company || '').trim() : null,
      policy_member_no: method === 'INSURANCE_PAY' ? String(r.policy_member_no || '').trim() || null : null,
      preauth_code: method === 'INSURANCE_PAY' ? String(r.preauth_code || '').trim() || null : null,
      insurance_status:
        method === 'INSURANCE_PAY'
          ? isVerifiedNow
            ? 'VERIFIED_CONFIRMED'
            : 'PENDING_VERIFICATION'
          : 'NOT_APPLICABLE',
      verified_confirmed_amount: isVerifiedNow ? amt : null,
      verified_by_name: isVerifiedNow ? currentUser?.full_name || 'Clinic Staff' : null,
      verified_at: isVerifiedNow ? nowIso : null,
      verification_ref: isVerifiedNow ? String(r.preauth_code || '').trim() : null,
      reconciled_amount: null,
      reconciled_by_name: null,
      reconciled_at: null,
      reconciled_bank_ref: null
    });
  }

  directTotal = Number(directTotal.toFixed(3));
  insuranceTotal = Number(insuranceTotal.toFixed(3));
  const grandTotal = Number((directTotal + insuranceTotal).toFixed(3));

  const primaryMethodLabel =
    persistedSplits.length === 1
      ? persistedSplits[0].method
      : 'SPLIT_PAYMENT';

  return {
    ok: true,
    persistedSplits,
    directTotal,
    insuranceTotal,
    grandTotal,
    primaryMethodLabel
  };
}
