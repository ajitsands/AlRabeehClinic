import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  PAYMENT_METHOD_OPTIONS,
  createDefaultSplitLine,
  getPaymentMethodMeta
} from '../../utils/paymentReconciliationUtils';
import { getInsuranceCompaniesMasterList } from '../../utils/clinicalMastersUtils';
import { Plus, Trash2, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function SplitPaymentLinesEditor({
  splits = [],
  setSplits,
  targetBalance = 0,
  formatCurrency
}) {
  const { settings } = useApp();
  const insuranceMasterList = getInsuranceCompaniesMasterList(settings);
  const totalEntered = splits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const directEntered = splits
    .filter((s) => s.method !== 'INSURANCE_PAY')
    .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const insuranceEntered = splits
    .filter((s) => s.method === 'INSURANCE_PAY')
    .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const remainingGap = Number(Math.max(0, Number(targetBalance || 0) - totalEntered).toFixed(3));

  const updateRow = (idx, patch) => {
    const next = splits.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    setSplits(next);
  };

  const handleAddSplitLine = () => {
    // Pick a sensible next payment method not yet used
    const used = new Set(splits.map((s) => s.method));
    const nextMethod =
      PAYMENT_METHOD_OPTIONS.find((o) => !used.has(o.id))?.id || 'QR_PAY';
    setSplits([
      ...splits,
      createDefaultSplitLine(remainingGap > 0 ? remainingGap.toFixed(3) : '', nextMethod)
    ]);
  };

  const handleRemoveSplitLine = (idx) => {
    if (splits.length <= 1) return;
    setSplits(splits.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Collection Method Breakup (Single or Split Payment)
          </span>
          <p className="text-[11px] text-slate-500">
            Combine Cash, QR Pay, Bank Transfer, Cheque, or Insurance Pay in one receipt.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAddSplitLine}
          className="px-3 py-1.5 rounded-xl bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-2xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Add Split Payment Method</span>
        </button>
      </div>

      <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
        {splits.map((row, idx) => {
          const meta = getPaymentMethodMeta(row.method);
          const isInsurance = row.method === 'INSURANCE_PAY';
          const isCheque = row.method === 'CHEQUE';
          const needsRef = row.method === 'QR_PAY' || row.method === 'BANK_TRANSFER';

          return (
            <div
              key={row.id || idx}
              className={`p-3.5 rounded-2xl border space-y-3 ${
                isInsurance
                  ? 'bg-purple-50/50 dark:bg-purple-950/20 border-purple-200 dark:border-purple-800'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Split #{idx + 1} Payment Method *
                  </label>
                  <select
                    value={row.method}
                    onChange={(e) => updateRow(idx, { method: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-extrabold cursor-pointer"
                  >
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold uppercase text-slate-500">
                      Amount (BHD) *
                    </label>
                    {remainingGap > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(
                            idx,
                            { amount: Number(((Number(row.amount) || 0) + remainingGap).toFixed(3)).toFixed(3) }
                          )
                        }
                        className="text-[10px] font-extrabold text-[#1C8DCD] hover:underline cursor-pointer"
                      >
                        + Fill BD {remainingGap.toFixed(3)}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={row.amount}
                    onChange={(e) => updateRow(idx, { amount: e.target.value })}
                    placeholder="0.000"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-sm font-mono font-black text-emerald-700 dark:text-emerald-300"
                  />
                </div>

                <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2">
                  <span className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border ${meta.badgeClass}`}>
                    {meta.short}
                  </span>
                  {splits.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSplitLine(idx)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                      title="Remove Split Line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Method-Specific Extra Inputs */}
              {needsRef && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {row.method === 'QR_PAY' ? 'QR / BenefitPay Transaction Ref #' : 'Bank Transfer / IBAN / POS Ref #'}
                    </label>
                    <input
                      type="text"
                      value={row.reference_no}
                      onChange={(e) => updateRow(idx, { reference_no: e.target.value })}
                      placeholder={row.method === 'QR_PAY' ? 'e.g. BPAY-998120' : 'e.g. IBAN / Wire / POS Auth #'}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Bank / Wallet Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={row.bank_name}
                      onChange={(e) => updateRow(idx, { bank_name: e.target.value })}
                      placeholder="e.g. NBB / BBK / BenefitPay"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                </div>
              )}

              {isCheque && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Cheque Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={row.reference_no}
                      onChange={(e) => updateRow(idx, { reference_no: e.target.value })}
                      placeholder="e.g. CHQ-004512"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Issuing Bank
                    </label>
                    <input
                      type="text"
                      value={row.bank_name}
                      onChange={(e) => updateRow(idx, { bank_name: e.target.value })}
                      placeholder="e.g. Bank of Bahrain & Kuwait"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Cheque Date
                    </label>
                    <input
                      type="date"
                      value={row.cheque_date}
                      onChange={(e) => updateRow(idx, { cheque_date: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {isInsurance && (
                <div className="space-y-2.5 pt-1 border-t border-purple-200/70 dark:border-purple-800/60">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-purple-800 dark:text-purple-300 mb-1">
                        Insurance Company *
                      </label>
                      <select
                        value={row.insurance_company || insuranceMasterList[0] || ''}
                        onChange={(e) => updateRow(idx, { insurance_company: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-xs font-bold"
                      >
                        {Array.from(
                          new Set([
                            ...insuranceMasterList,
                            ...(row.insurance_company ? [row.insurance_company] : [])
                          ])
                        ).map((co) => (
                          <option key={co} value={co}>{co}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-purple-800 dark:text-purple-300 mb-1">
                        Policy / Member Card #
                      </label>
                      <input
                        type="text"
                        value={row.policy_member_no}
                        onChange={(e) => updateRow(idx, { policy_member_no: e.target.value })}
                        placeholder="e.g. MEM-992014"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-purple-800 dark:text-purple-300 mb-1">
                        Pre-Auth / Claim Approval # {row.verified_immediately ? '*' : ''}
                      </label>
                      <input
                        type="text"
                        required={Boolean(row.verified_immediately)}
                        value={row.preauth_code}
                        onChange={(e) => updateRow(idx, { preauth_code: e.target.value })}
                        placeholder="e.g. AUTH-77120"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2 p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-purple-200 dark:border-purple-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(row.verified_immediately)}
                      onChange={(e) => updateRow(idx, { verified_immediately: e.target.checked })}
                      className="rounded mt-0.5 text-purple-600"
                    />
                    <div className="text-[11px]">
                      <span className="font-extrabold text-purple-900 dark:text-purple-200 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                        <span>Verified from Insurance Company & Confirmed Now (Moves directly to Insurance Amount)</span>
                      </span>
                      <span className="text-slate-500 block mt-0.5">
                        Note: Customer Outstanding will show <strong>"Insurance Amount Not Received Till Date"</strong> and will only clear once reconciled upon receiving insurance settlement.
                      </span>
                    </div>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Split Totals Summary Footer */}
      <div className="p-3.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Direct Settled Now:{' '}
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              {formatCurrency ? formatCurrency(directEntered) : `BD ${directEntered.toFixed(3)}`}
            </strong>
          </span>
          {insuranceEntered > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200 font-bold">
              <AlertTriangle className="w-3 h-3 text-purple-600" />
              <span>
                Insurance Claim:{' '}
                <strong className="font-mono">
                  {formatCurrency ? formatCurrency(insuranceEntered) : `BD ${insuranceEntered.toFixed(3)}`}
                </strong>{' '}
                (Clears on Reconcile)
              </span>
            </span>
          )}
        </div>
        <div className="font-bold">
          Total Receipt Entry:{' '}
          <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
            {formatCurrency ? formatCurrency(totalEntered) : `BD ${totalEntered.toFixed(3)}`}
          </span>
        </div>
      </div>
    </div>
  );
}
