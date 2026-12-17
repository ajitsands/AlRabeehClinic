import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Wallet,
  X,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Calculator,
  Trash2,
  Sparkles,
  Plus
} from 'lucide-react';
import {
  roundBHD,
  getTodayIsoLocal,
  addMonthsIso,
  generateEqualMonthlyInstallments,
  resizeCustomMonthlyInstallments,
  computePaymentPlanProgress
} from '../../utils/paymentPlanUtils';

export default function TreatmentPaymentPlanModal({
  plan,
  patient,
  realizedPaidAmount = 0,
  formatCurrency,
  formatDate,
  onSave,
  onRemove = null,
  onClose
}) {
  if (!plan) return null;

  const approvedTotal = roundBHD(plan.approved_amount || 0);
  const existingPP = plan.payment_plan || null;

  const [mode, setMode] = useState(existingPP?.mode || 'EQUAL_MONTHLY'); // 'EQUAL_MONTHLY' | 'CUSTOM_MONTHLY'
  const [downPayment, setDownPayment] = useState(
    existingPP?.down_payment !== undefined ? String(existingPP.down_payment) : ''
  );
  const [downPaymentDate, setDownPaymentDate] = useState(
    existingPP?.down_payment_date || getTodayIsoLocal()
  );
  const [months, setMonths] = useState(
    existingPP?.months || Math.max(1, Math.min(12, Number(plan.total_sittings || 6)))
  );
  const [monthlyStartDate, setMonthlyStartDate] = useState(
    existingPP?.monthly_start_date || addMonthsIso(getTodayIsoLocal(), 1)
  );
  const [notes, setNotes] = useState(existingPP?.notes || '');

  const [installments, setInstallments] = useState(() => {
    if (existingPP?.installments?.length > 0) {
      return existingPP.installments.map((inst, idx) => ({
        ...inst,
        index: idx + 1,
        amount: roundBHD(inst.amount)
      }));
    }
    return generateEqualMonthlyInstallments({
      totalAmount: approvedTotal,
      downPayment: 0,
      months: Math.max(1, Math.min(12, Number(plan.total_sittings || 6))),
      downPaymentDate: getTodayIsoLocal(),
      monthlyStartDate: getTodayIsoLocal()
    });
  });

  // Recalculate schedule whenever controls change in EQUAL_MONTHLY mode (or resize in CUSTOM_MONTHLY mode)
  const rebuildSchedule = ({
    nextMode = mode,
    nextDown = downPayment,
    nextDownDate = downPaymentDate,
    nextMonths = months,
    nextStart = monthlyStartDate
  }) => {
    const downNum = Math.min(approvedTotal, Math.max(0, roundBHD(nextDown)));
    const monthsNum = Math.max(1, Math.min(48, Math.floor(Number(nextMonths) || 1)));

    if (nextMode === 'EQUAL_MONTHLY') {
      setInstallments(
        generateEqualMonthlyInstallments({
          totalAmount: approvedTotal,
          downPayment: downNum,
          months: monthsNum,
          downPaymentDate: nextDownDate,
          monthlyStartDate: nextStart
        })
      );
    } else {
      setInstallments((prev) =>
        resizeCustomMonthlyInstallments({
          existingInstallments: prev,
          totalAmount: approvedTotal,
          downPayment: downNum,
          months: monthsNum,
          downPaymentDate: nextDownDate,
          monthlyStartDate: nextStart
        })
      );
    }
  };

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'EQUAL_MONTHLY') {
      rebuildSchedule({ nextMode });
    }
  };

  const handleDownPaymentChange = (val) => {
    setDownPayment(val);
    const downNum = roundBHD(val);
    const autoStart =
      downNum > 0
        ? addMonthsIso(downPaymentDate || getTodayIsoLocal(), 1)
        : downPaymentDate || getTodayIsoLocal();
    setMonthlyStartDate(autoStart);
    rebuildSchedule({ nextDown: val, nextStart: autoStart });
  };

  const handleMonthsChange = (val) => {
    const parsed = Math.max(1, Math.min(48, Math.floor(Number(val) || 1)));
    setMonths(parsed);
    rebuildSchedule({ nextMonths: parsed });
  };

  const handleRowChange = (idx, field, val) => {
    setInstallments((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'amount') {
          return { ...row, amount: val };
        }
        return { ...row, [field]: val };
      })
    );
    if (field === 'amount' && mode === 'EQUAL_MONTHLY') {
      setMode('CUSTOM_MONTHLY');
    }
  };

  const scheduledTotal = useMemo(
    () => roundBHD(installments.reduce((sum, r) => sum + Math.max(0, Number(r.amount) || 0), 0)),
    [installments]
  );

  const difference = roundBHD(approvedTotal - scheduledTotal);
  const isBalanced = Math.abs(difference) <= 0.001;

  // Live preview of Paid / Partial / Upcoming status against already-settled payments
  const liveProgress = useMemo(() => {
    const mockPlan = {
      ...plan,
      payment_plan: {
        mode,
        months,
        down_payment: roundBHD(downPayment),
        installments: installments.map((r) => ({ ...r, amount: roundBHD(r.amount) }))
      }
    };
    return computePaymentPlanProgress(mockPlan, realizedPaidAmount);
  }, [plan, mode, months, downPayment, installments, realizedPaidAmount]);

  // 1-Click Auto-Balance Remaining into the Last Installment (or Split Equally)
  const handleAutoBalanceLast = () => {
    if (installments.length === 0) return;
    setInstallments((prev) => {
      const next = [...prev];
      const lastIdx = next.length - 1;
      const sumOthers = roundBHD(
        next.slice(0, lastIdx).reduce((s, r) => s + Math.max(0, Number(r.amount) || 0), 0)
      );
      const neededLast = Math.max(0, roundBHD(approvedTotal - sumOthers));
      next[lastIdx] = { ...next[lastIdx], amount: neededLast };
      return next;
    });
  };

  const handleSplitRemainingEqually = () => {
    rebuildSchedule({ nextMode: 'EQUAL_MONTHLY' });
    setMode('EQUAL_MONTHLY');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isBalanced) return;

    const cleanInstallments = installments
      .map((r, idx) => ({
        id: r.id || `inst-${idx + 1}`,
        index: idx + 1,
        type: r.type || (idx === 0 && roundBHD(downPayment) > 0 ? 'DOWN_PAYMENT' : 'MONTHLY'),
        label: String(r.label || `Installment #${idx + 1}`).trim(),
        due_date: r.due_date || getTodayIsoLocal(),
        amount: roundBHD(r.amount)
      }))
      .filter((r) => r.amount > 0);

    const payload = {
      mode,
      total_amount: approvedTotal,
      down_payment: roundBHD(downPayment),
      down_payment_date: downPaymentDate || getTodayIsoLocal(),
      months: Number(months),
      monthly_start_date: monthlyStartDate || getTodayIsoLocal(),
      notes: notes.trim(),
      installments: cleanInstallments,
      updated_at: new Date().toISOString()
    };

    onSave(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 my-auto max-h-[94vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 text-[10px] font-black uppercase tracking-wider">
              Flexible Patient Payment Plan
            </span>
            <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white mt-1">
              {existingPP ? 'Edit Payment Plan' : 'Create Custom Payment Plan'} — {plan.plan_number}
            </h3>
            <p className="text-xs text-slate-500">
              {patient?.full_name_en || 'Patient'} • {plan.title} ({plan.total_sittings} Clinical Sittings)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Plan Financial Strip */}
        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Treatment Plan Cost</span>
            <span className="font-mono text-base font-black text-slate-900 dark:text-white">
              {formatCurrency(approvedTotal)}
            </span>
            <span className="text-[10px] text-slate-500 block">
              Standard: {formatCurrency(plan.total_sittings > 0 ? approvedTotal / plan.total_sittings : approvedTotal)} / sitting
            </span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
            <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block">Already Settled Paid</span>
            <span className="font-mono text-base font-black text-emerald-700 dark:text-emerald-300">
              {formatCurrency(realizedPaidAmount)}
            </span>
            <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400 block">Auto-allocated to plan</span>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900">
            <span className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300 block">Scheduled Total</span>
            <span
              className={`font-mono text-base font-black ${
                isBalanced ? 'text-indigo-700 dark:text-indigo-300' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCurrency(scheduledTotal)}
            </span>
            <span className="text-[10px] font-bold block">
              {isBalanced ? (
                <span className="text-emerald-600 dark:text-emerald-400">✔ Matches Plan Fee Exactly</span>
              ) : difference > 0 ? (
                <span className="text-rose-600">Short by {formatCurrency(difference)}</span>
              ) : (
                <span className="text-rose-600">Exceeds by {formatCurrency(Math.abs(difference))}</span>
              )}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Payment Plan Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleModeSwitch('EQUAL_MONTHLY')}
              className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
                mode === 'EQUAL_MONTHLY'
                  ? 'border-[#1C8DCD] bg-sky-50/70 dark:bg-sky-950/35 shadow-xs'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                <Calculator className="w-4 h-4 text-[#1C8DCD]" />
                <span>Equal Monthly Division</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Set an optional First Payment (e.g. BD 150) &amp; select No. of Months — the remaining balance divides equally each month.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleModeSwitch('CUSTOM_MONTHLY')}
              className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
                mode === 'CUSTOM_MONTHLY'
                  ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/35 shadow-xs'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Custom Monthly Amounts</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Select No. of Months and enter custom amounts per month (e.g. BD 150, BD 200, BD 100...) tailored to patient's financial strength.
              </p>
            </button>
          </div>

          {/* Plan Parameters Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                First / Down Payment (BHD)
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                max={approvedTotal}
                value={downPayment}
                onChange={(e) => handleDownPaymentChange(e.target.value)}
                placeholder="e.g. 150.000 (or 0)"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs font-black text-emerald-700 dark:text-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                First Payment Date
              </label>
              <input
                type="date"
                value={downPaymentDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setDownPaymentDate(val);
                  const nextStart =
                    roundBHD(downPayment) > 0 ? addMonthsIso(val, 1) : val;
                  setMonthlyStartDate(nextStart);
                  rebuildSchedule({ nextDownDate: val, nextStart });
                }}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                No. of Months *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  max="48"
                  value={months}
                  onChange={(e) => handleMonthsChange(e.target.value)}
                  className="w-20 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs font-black text-center"
                />
                <div className="flex flex-wrap gap-1">
                  {[3, 4, 6, 9, 12].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleMonthsChange(m)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer transition ${
                        Number(months) === m
                          ? 'bg-[#0a2540] text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m}M
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                Monthly Start Date
              </label>
              <input
                type="date"
                value={monthlyStartDate}
                onChange={(e) => {
                  setMonthlyStartDate(e.target.value);
                  rebuildSchedule({ nextStart: e.target.value });
                }}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              />
            </div>
          </div>

          {/* Installment Schedule Table */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#1C8DCD]" />
                Payment Installment Schedule ({installments.length} Payments)
              </span>
              <div className="flex items-center gap-1.5">
                {!isBalanced && (
                  <button
                    type="button"
                    onClick={handleAutoBalanceLast}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-extrabold cursor-pointer flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-Balance Last Row</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSplitRemainingEqually}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-extrabold cursor-pointer hover:border-[#1C8DCD]"
                >
                  Re-Split Equally
                </button>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] font-extrabold uppercase text-slate-500 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 w-10">#</th>
                    <th className="py-2 px-3">Installment Label</th>
                    <th className="py-2 px-3 w-40">Due Date</th>
                    <th className="py-2 px-3 w-36 text-right">Amount (BHD)</th>
                    <th className="py-2 px-3 w-28 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {installments.map((row, idx) => {
                    const prog = liveProgress?.installments?.[idx];
                    return (
                      <tr key={row.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-2 px-3 font-mono font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={row.label}
                            onChange={(e) => handleRowChange(idx, 'label', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="date"
                            value={row.due_date}
                            onChange={(e) => handleRowChange(idx, 'due_date', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="0.001"
                            min="0"
                            value={row.amount}
                            onChange={(e) => handleRowChange(idx, 'amount', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-right font-mono text-xs font-black text-emerald-800 dark:text-emerald-300"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          {prog?.status === 'PAID' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase">
                              ✔ Paid
                            </span>
                          ) : prog?.status === 'PARTIAL' ? (
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[9px] font-black uppercase">
                              Partial
                            </span>
                          ) : prog?.status === 'OVERDUE' ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[9px] font-black uppercase">
                              Overdue
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9px] font-bold uppercase">
                              Scheduled
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {!isBalanced && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  Scheduled installments total ({formatCurrency(scheduledTotal)}) must equal the Approved Treatment Plan Fee ({formatCurrency(approvedTotal)}).
                </span>
              </span>
              <button
                type="button"
                onClick={handleAutoBalanceLast}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
              >
                Fix Difference ({formatCurrency(Math.abs(difference))})
              </button>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
              Payment Plan Agreement Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Patient agreed to pay BD 150 down + monthly salary-date installments..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              {existingPP && onRemove && (
                <button
                  type="button"
                  onClick={onRemove}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset to Standard Per-Sitting</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isBalanced}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Patient Payment Plan</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
