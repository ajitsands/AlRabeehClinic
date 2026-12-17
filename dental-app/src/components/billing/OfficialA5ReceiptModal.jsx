import React, { useState } from 'react';
import { Printer, X, FileCheck2 } from 'lucide-react';
import { getPaymentMethodMeta } from '../../utils/paymentReconciliationUtils';
import {
  buildReceiptDerivedData,
  printOfficialReceiptA5
} from '../../utils/receiptPrintA5';

export default function OfficialA5ReceiptModal({
  receipt,
  patient,
  plan = null,
  planCollections = [],
  doctor = null,
  branch = null,
  settings = null,
  formatCurrency,
  formatDate,
  onClose
}) {
  const [orientation, setOrientation] = useState('portrait'); // 'portrait' (148x210mm) | 'landscape' (210x148mm)

  if (!receipt) return null;

  const d = buildReceiptDerivedData({
    receipt,
    patient,
    plan,
    planCollections,
    doctor,
    branch,
    settings,
    formatCurrency,
    formatDate
  });

  const handlePrintA5 = () => {
    printOfficialReceiptA5({
      receipt,
      patient,
      plan,
      planCollections,
      doctor,
      branch,
      settings,
      formatCurrency,
      formatDate,
      orientation
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto a5-receipt-modal-backdrop">
      <div
        className={`bg-slate-100 dark:bg-slate-900 rounded-3xl w-full ${
          orientation === 'landscape' ? 'max-w-3xl' : 'max-w-xl'
        } p-4 sm:p-5 shadow-2xl border border-slate-300 dark:border-slate-700 space-y-3 my-auto max-h-[95vh] overflow-y-auto a5-receipt-modal-shell`}
      >
        {/* Top Action & A5 Paper Controls Bar (Hidden in @media print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 no-print">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0a2540] text-white text-[11px] font-extrabold uppercase">
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
              A5 Receipt Format
            </span>
            <div className="inline-flex rounded-xl bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  orientation === 'portrait'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                A5 Portrait (148×210mm)
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  orientation === 'landscape'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                A5 Landscape (210×148mm)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintA5}
              className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A5 Receipt</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
              title="Close Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Exact A5 Paper Preview Sheet */}
        <div
          id="a5-official-receipt-sheet"
          className="bg-white text-slate-900 rounded-xl border-2 border-[#0a2540] p-4 sm:p-5 shadow-md space-y-3 mx-auto"
        >
          {/* Letterhead */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b-2 border-[#0a2540]">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={settings?.clinic_logo_url || '/logo.png'}
                alt="Al Rabeeh Logo"
                className="h-10 sm:h-11 w-auto max-w-[110px] object-contain shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1C8DCD]">مجموعة الربيع الطبية</div>
                <h3 className="font-black text-sm sm:text-base text-[#0a2540] uppercase tracking-tight leading-tight">
                  {d.clinicName}
                </h3>
                <p className="text-[10px] text-slate-600 truncate">
                  {d.branchName}
                  {d.branchPhone ? ` • Tel: ${d.branchPhone}` : ''}
                </p>
                <p className="text-[10px] text-slate-500 truncate">{d.branchAddress}</p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="inline-block px-2 py-0.5 rounded bg-[#0a2540] text-white text-[9px] font-black uppercase tracking-wider">
                Official Receipt • سند قبض
              </span>
              <div className="font-mono text-xs sm:text-sm font-black text-orange-600 mt-1">
                {receipt.receipt_number}
              </div>
              <div className="text-[10px] font-semibold text-slate-600">
                Date: {d.paymentDateFormatted}
              </div>
            </div>
          </div>

          {/* Patient & Treatment Metadata Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-semibold">Patient Name:</span>
              <span className="font-extrabold text-slate-900 text-right">{d.patientName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-semibold">File No / CPR:</span>
              <span className="font-mono font-bold text-slate-800 text-right">
                {d.fileNumber}
                {d.cprNumber && d.cprNumber !== '-' ? ` / ${d.cprNumber}` : ''}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-semibold">Mobile No:</span>
              <span className="font-mono font-bold text-slate-800 text-right">{d.phone}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-semibold">Treatment Plan:</span>
              <span className="font-bold text-slate-800 text-right truncate max-w-[180px]">
                {d.planNumber !== '-' ? `${d.planNumber} • ${d.planTitle}` : d.planTitle}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-semibold">Treating Doctor:</span>
              <span className="font-bold text-slate-800 text-right">{d.doctorName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 font-semibold">Collected By:</span>
              <span className="font-bold text-slate-800 text-right">{d.collectedBy}</span>
            </div>
          </div>

          {/* Itemized Split Payment Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead className="bg-[#0a2540] text-white uppercase text-[9.5px] font-extrabold">
                <tr>
                  <th className="py-1.5 px-2.5 w-7">#</th>
                  <th className="py-1.5 px-2.5">Payment Method & Reference Breakup</th>
                  <th className="py-1.5 px-2.5 text-center">Status</th>
                  <th className="py-1.5 px-2.5 text-right">Amount (BHD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {d.splits.map((sp, idx) => {
                  const meta = getPaymentMethodMeta(sp.method);
                  const details = [];
                  if (sp.reference_no) {
                    details.push(sp.method === 'CHEQUE' ? `Cheque #: ${sp.reference_no}` : `Ref #: ${sp.reference_no}`);
                  }
                  if (sp.bank_name) details.push(`Bank: ${sp.bank_name}`);
                  if (sp.cheque_date) details.push(`Chq Date: ${d.fmtDate(sp.cheque_date)}`);
                  if (sp.method === 'INSURANCE_PAY') {
                    if (sp.insurance_company) details.push(sp.insurance_company);
                    if (sp.policy_member_no) details.push(`Policy: ${sp.policy_member_no}`);
                    if (sp.preauth_code) details.push(`Approval: ${sp.preauth_code}`);
                  }

                  return (
                    <tr key={sp.id || idx}>
                      <td className="py-2 px-2.5 text-slate-500 font-bold">{idx + 1}</td>
                      <td className="py-2 px-2.5">
                        <div className="font-extrabold text-slate-900">{meta.label}</div>
                        {details.length > 0 && (
                          <div className="text-[10px] text-slate-500">{details.join(' • ')}</div>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        {sp.method !== 'INSURANCE_PAY' || sp.insurance_status === 'RECONCILED' ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-extrabold uppercase">
                            {sp.method === 'INSURANCE_PAY' ? 'Reconciled' : 'Settled'}
                          </span>
                        ) : sp.insurance_status === 'VERIFIED_CONFIRMED' ? (
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[9px] font-extrabold uppercase">
                            Confirmed • Not Recv
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-extrabold uppercase">
                            Pending Verification
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-black text-slate-900">
                        {d.fmtCurr(sp.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Total Bar + Amount in Words */}
          <div className="p-2.5 sm:p-3 rounded-lg bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-3">
            <div>
              <span className="text-[9px] font-black uppercase text-emerald-800 block">
                Total Receipt Entry (In Words)
              </span>
              <span className="text-[11px] font-bold text-emerald-900">{d.amountWords}</span>
            </div>
            <span className="font-mono text-base sm:text-lg font-black text-emerald-700 shrink-0">
              {d.fmtCurr(receipt.amount)}
            </span>
          </div>

          {/* Plan Standing Summary (When Linked to an Approved Treatment Plan) */}
          {d.planFin && (
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="p-1.5 rounded border border-slate-200 bg-white">
                <span className="text-[8.5px] font-bold uppercase text-slate-400 block">Approved Plan</span>
                <span className="font-mono text-[11px] font-black text-slate-900">
                  {d.fmtCurr(d.planFin.approvedAmount)}
                </span>
              </div>
              <div className="p-1.5 rounded border border-slate-200 bg-white">
                <span className="text-[8.5px] font-bold uppercase text-slate-400 block">Settled Paid</span>
                <span className="font-mono text-[11px] font-black text-emerald-700">
                  {d.fmtCurr(d.planFin.realizedPaidAmount)}
                </span>
              </div>
              <div className="p-1.5 rounded border border-slate-200 bg-white">
                <span className="text-[8.5px] font-bold uppercase text-slate-400 block">Ins. Not Recv</span>
                <span className="font-mono text-[11px] font-black text-purple-700">
                  {d.fmtCurr(d.planFin.insuranceNotReceivedTillDate)}
                </span>
              </div>
              <div className="p-1.5 rounded border border-slate-200 bg-white">
                <span className="text-[8.5px] font-bold uppercase text-slate-400 block">Outstanding</span>
                <span
                  className={`font-mono text-[11px] font-black ${
                    d.planFin.customerOutstanding > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {d.fmtCurr(d.planFin.customerOutstanding)}
                </span>
              </div>
            </div>
          )}

          {d.insuranceUnreconciled > 0 && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 text-[10px] font-bold text-amber-900">
              ⚠ Insurance Portion ({d.fmtCurr(d.insuranceUnreconciled)}): Insurance Amount Not Received Till Date. Customer Outstanding clears upon insurance settlement reconciliation.
            </div>
          )}

          {receipt.notes && (
            <div className="text-[10.5px] text-slate-700">
              <strong>Remarks:</strong> {receipt.notes}
            </div>
          )}

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-5 text-center text-[10px] font-bold text-slate-600">
            <div className="border-t border-dashed border-slate-400 pt-1.5">
              Patient / Payer Signature
            </div>
            <div className="border-t border-dashed border-slate-400 pt-1.5">
              Authorized Cashier ({d.collectedBy})
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
            <span>Thank you for choosing Al Rabeeh Dental & Ortho Center</span>
            <span>Official A5 Receipt</span>
          </div>
        </div>

        {/* Bottom Footer Buttons (Hidden in @media print) */}
        <div className="flex items-center justify-between gap-2 pt-1 no-print">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Prints strictly on <strong>1 single A5 page</strong> without background screen elements.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintA5}
              className="px-5 py-2.5 rounded-xl bg-[#0a2540] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt (A5)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
