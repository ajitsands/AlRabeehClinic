// ============================================================================
// FLEXIBLE PATIENT PAYMENT PLAN ENGINE (PER TREATMENT PLAN)
// Supports:
//   1. EQUAL_MONTHLY  : Optional First/Down Payment + Remaining equally divided across N months
//   2. CUSTOM_MONTHLY : Optional First/Down Payment + N months where user enters custom BHD amounts
// Exact 3-decimal BHD (.000) arithmetic with sequential allocation of realized paid amounts.
// ============================================================================

export function roundBHD(val) {
  return Number((Number(val) || 0).toFixed(3));
}

export function getTodayIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addMonthsIso(isoDate, monthsToAdd) {
  const base = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getTodayIsoLocal();
  const [y, m, d] = base.split('-').map(Number);
  const targetMonthIdx = m - 1 + Number(monthsToAdd || 0);
  const targetYear = y + Math.floor(targetMonthIdx / 12);
  const normalizedMonth = ((targetMonthIdx % 12) + 12) % 12;
  const maxDayInMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, maxDayInMonth);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Generate Equal Monthly installments (optional initial down payment + remaining divided across N months).
 * Guarantees the sum of all installments equals totalAmount down to the exact fil (0.001 BHD).
 */
export function generateEqualMonthlyInstallments({
  totalAmount = 0,
  downPayment = 0,
  months = 6,
  downPaymentDate = getTodayIsoLocal(),
  monthlyStartDate = null
}) {
  const total = Math.max(0, roundBHD(totalAmount));
  const down = Math.min(total, Math.max(0, roundBHD(downPayment)));
  const count = Math.max(1, Math.min(48, Math.floor(Number(months) || 1)));
  const remaining = roundBHD(total - down);

  const installments = [];

  if (down > 0) {
    installments.push({
      id: `inst-down`,
      index: 1,
      type: 'DOWN_PAYMENT',
      label: 'First / Down Payment',
      due_date: downPaymentDate || getTodayIsoLocal(),
      amount: down
    });
  }

  const firstMonthDate =
    monthlyStartDate || (down > 0 ? addMonthsIso(downPaymentDate || getTodayIsoLocal(), 1) : downPaymentDate || getTodayIsoLocal());

  if (remaining > 0) {
    // Divide in integer fils (1 BHD = 1000 fils) for zero floating-point drift
    const remainingFils = Math.round(remaining * 1000);
    const baseFils = Math.floor(remainingFils / count);
    const remainderFils = remainingFils - baseFils * count;

    for (let i = 0; i < count; i++) {
      // Spread remainder fils on the last installment (or first few) cleanly
      const filsForMonth = i === count - 1 ? baseFils + remainderFils : baseFils;
      installments.push({
        id: `inst-m-${i + 1}`,
        index: installments.length + 1,
        type: 'MONTHLY',
        label: `Month ${i + 1} Installment`,
        due_date: addMonthsIso(firstMonthDate, i),
        amount: roundBHD(filsForMonth / 1000)
      });
    }
  } else if (installments.length === 0) {
    installments.push({
      id: `inst-m-1`,
      index: 1,
      type: 'MONTHLY',
      label: 'Month 1 Installment',
      due_date: firstMonthDate,
      amount: 0
    });
  }

  return installments;
}

/**
 * Resize an existing custom installment list when the user changes number of months or down payment,
 * preserving already-entered custom amounts where possible.
 */
export function resizeCustomMonthlyInstallments({
  existingInstallments = [],
  totalAmount = 0,
  downPayment = 0,
  months = 6,
  downPaymentDate = getTodayIsoLocal(),
  monthlyStartDate = null
}) {
  const total = Math.max(0, roundBHD(totalAmount));
  const down = Math.min(total, Math.max(0, roundBHD(downPayment)));
  const count = Math.max(1, Math.min(48, Math.floor(Number(months) || 1)));

  const existingDown = existingInstallments.find((x) => x.type === 'DOWN_PAYMENT');
  const existingMonthly = existingInstallments.filter((x) => x.type !== 'DOWN_PAYMENT');

  const result = [];
  if (down > 0) {
    result.push({
      id: existingDown?.id || 'inst-down',
      index: 1,
      type: 'DOWN_PAYMENT',
      label: existingDown?.label || 'First / Down Payment',
      due_date: downPaymentDate || existingDown?.due_date || getTodayIsoLocal(),
      amount: down
    });
  }

  const firstMonthDate =
    monthlyStartDate || (down > 0 ? addMonthsIso(downPaymentDate || getTodayIsoLocal(), 1) : downPaymentDate || getTodayIsoLocal());

  // Pre-seed new rows with even split of remaining if no existing monthly rows
  const remaining = roundBHD(total - down);
  const defaultPerMonth = count > 0 ? roundBHD(remaining / count) : 0;

  for (let i = 0; i < count; i++) {
    const prev = existingMonthly[i];
    result.push({
      id: prev?.id || `inst-m-${i + 1}`,
      index: result.length + 1,
      type: 'MONTHLY',
      label: prev?.label || `Month ${i + 1} Installment`,
      due_date: prev?.due_date || addMonthsIso(firstMonthDate, i),
      amount: prev !== undefined ? roundBHD(prev.amount) : defaultPerMonth
    });
  }

  return result;
}

/**
 * Allocate realized/settled paid amount sequentially across a Treatment Plan's payment_plan installments.
 * Returns per-installment status ('PAID' | 'PARTIAL' | 'OVERDUE' | 'UPCOMING'), paid/remaining amounts,
 * total paid count, and the exact next due installment.
 */
export function computePaymentPlanProgress(plan, realizedPaidAmount = null) {
  const pp = plan?.payment_plan;
  if (!pp || !Array.isArray(pp.installments) || pp.installments.length === 0) {
    return null;
  }

  const today = getTodayIsoLocal();
  let remainingPaidPool = Math.max(
    0,
    roundBHD(realizedPaidAmount !== null ? realizedPaidAmount : plan.paid_amount || 0)
  );

  const enriched = pp.installments.map((inst, idx) => {
    const targetAmt = Math.max(0, roundBHD(inst.amount));
    const paidPortion = Math.min(targetAmt, remainingPaidPool);
    remainingPaidPool = roundBHD(Math.max(0, remainingPaidPool - paidPortion));
    const duePortion = roundBHD(Math.max(0, targetAmt - paidPortion));

    let status = 'UPCOMING';
    if (duePortion <= 0.0005 && targetAmt > 0) {
      status = 'PAID';
    } else if (paidPortion > 0) {
      status = inst.due_date && inst.due_date < today ? 'OVERDUE' : 'PARTIAL';
    } else if (inst.due_date && inst.due_date < today) {
      status = 'OVERDUE';
    } else if (inst.due_date && inst.due_date === today) {
      status = 'DUE_TODAY';
    }

    return {
      ...inst,
      index: idx + 1,
      amount: targetAmt,
      paid_portion: roundBHD(paidPortion),
      due_portion: duePortion,
      status
    };
  });

  const paidCount = enriched.filter((i) => i.status === 'PAID').length;
  const overdueCount = enriched.filter((i) => i.status === 'OVERDUE').length;
  const nextDueInstallment = enriched.find((i) => i.due_portion > 0.0005) || null;
  const scheduledTotal = roundBHD(enriched.reduce((sum, i) => sum + i.amount, 0));

  return {
    mode: pp.mode || 'EQUAL_MONTHLY',
    months: pp.months || enriched.filter((i) => i.type !== 'DOWN_PAYMENT').length,
    down_payment: roundBHD(pp.down_payment || 0),
    notes: pp.notes || '',
    installments: enriched,
    totalCount: enriched.length,
    paidCount,
    overdueCount,
    nextDueInstallment,
    scheduledTotal
  };
}
