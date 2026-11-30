import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import {
  Wallet,
  Plus,
  Printer,
  CheckCircle2,
  Trash2,
  Search,
  X,
  FileText
} from 'lucide-react';

export default function CollectionsAndLedgerView() {
  const {
    activeBranchId,
    activeBranch,
    isSuperAdmin,
    currentUser,
    formatCurrency,
    formatDate,
    generateDocumentCode,
    recordAuditEvent,
    showToast,
    showConfirmPopup
  } = useApp();

  const [plans, setPlans] = useState([]);
  const [collections, setCollections] = useState([]);
  const [patients, setPatients] = useState([]);
  const [viewMode, setViewMode] = useState('PLANS'); // 'PLANS' | 'RECEIPTS'
  const [searchQuery, setSearchQuery] = useState('');

  // Collect Payment Modal
  const [activePlan, setActivePlan] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('BENEFIT_PAY');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Receipt Preview Modal
  const [receiptPreview, setReceiptPreview] = useState(null);

  const loadFinancials = async () => {
    const [tps, cols, pts] = await Promise.all([
      db.treatment_plans.toArray(),
      db.collections.reverse().toArray(),
      db.patients.toArray()
    ]);
    setPlans(tps.filter((p) => p.approval_status === 'APPROVED'));
    setCollections(cols);
    setPatients(pts);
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

  const branchPlans = plans.filter((p) => isSuperAdmin || !p.branch_id || p.branch_id === activeBranchId);
  const branchCollections = collections.filter((c) => isSuperAdmin || !c.branch_id || c.branch_id === activeBranchId);

  const totalApproved = branchPlans.reduce((s, p) => s + Number(p.approved_amount || 0), 0);
  const totalCollected = branchCollections.reduce((s, c) => s + Number(c.amount || 0), 0);
  const totalBalance = branchPlans.reduce((s, p) => s + Math.max(0, Number(p.balance_amount || 0)), 0);

  const handleRecordCollection = async (e) => {
    e.preventDefault();
    if (!activePlan) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showToast('Please enter a valid payment amount in BHD.', 'error');
      return;
    }

    const receiptNumber = await generateDocumentCode('RCP', 'collections', 'receipt_number', activePlan.branch_id);
    const colId = `col-${Date.now()}`;
    const today = new Date().toISOString().split('T')[0];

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
      payment_method: payMethod,
      amount: Number(amt.toFixed(3)),
      reference_no: payRef.trim() || null,
      collected_by_id: currentUser?.id || null,
      collected_by_name: currentUser?.full_name || 'Reception Cashier',
      admin_approval: 'APPROVED',
      notes: payNotes.trim() || `Sitting installment for ${activePlan.plan_number}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await db.collections.put(record);
    await syncEngine.queueChange('collections', colId, 'INSERT', record);

    const updatedPaid = Number((Number(activePlan.paid_amount || 0) + amt).toFixed(3));
    const updatedBal = Math.max(0, Number((Number(activePlan.approved_amount || 0) - updatedPaid).toFixed(3)));

    await db.treatment_plans.update(activePlan.id, {
      paid_amount: updatedPaid,
      balance_amount: updatedBal,
      updated_at: new Date().toISOString()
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
          billed_at: new Date().toISOString(),
          billed_receipt_no: receiptNumber,
          admin_unlocked_for_doctor: false
        });
        newlyBilledNums.push(`#${ps.sitting_number}`);
      }
    }

    if (activePlan.case_file_id) {
      const cf = await db.case_files.get(activePlan.case_file_id);
      if (cf) {
        const prevLogs = Array.isArray(cf.transaction_logs) ? cf.transaction_logs : [];
        const txEntry = {
          id: `ctx-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor_name: currentUser?.full_name || 'Reception Cashier',
          actor_role: currentUser?.role || 'RECEPTIONIST',
          action_type: 'BILLED_AND_LOCKED',
          summary: `Receipt ${receiptNumber}: Collected ${formatCurrency(amt)} (${payMethod}) for Plan ${activePlan.plan_number}${newlyBilledNums.length > 0 ? ` — Locked Completed Sitting(s) ${newlyBilledNums.join(', ')}` : ''}`
        };
        await db.case_files.update(cf.id, {
          transaction_logs: [txEntry, ...prevLogs],
          updated_at: new Date().toISOString()
        });
      }
    }

    await recordAuditEvent({
      action: 'PAYMENT',
      entity_type: 'collections',
      entity_id: colId,
      summary: `Cashier Receipt ${receiptNumber}: Collected ${formatCurrency(amt)} (${payMethod}) against Plan ${activePlan.plan_number}`
    });

    setActivePlan(null);
    setPayAmount('');
    setPayRef('');
    setPayNotes('');
    await loadFinancials();
    setReceiptPreview(record);
    showToast(`Receipt ${receiptNumber} generated!`, 'success');
  };

  const handleDeleteReceipt = async (col) => {
    const confirmed = await showConfirmPopup({
      title: `Void & Delete Receipt ${col.receipt_number}?`,
      message: `Are you sure you want to void Receipt ${col.receipt_number} (${formatCurrency(col.amount)})? Plan balance will adjust automatically and this action will be logged in the Super Admin Audit Trail.`,
      confirmText: 'Void & Delete Receipt',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!confirmed) {
      return;
    }
    if (col.treatment_plan_id && plansMap[col.treatment_plan_id]) {
      const tp = plansMap[col.treatment_plan_id];
      const newPaid = Math.max(0, Number((Number(tp.paid_amount || 0) - Number(col.amount || 0)).toFixed(3)));
      const newBal = Math.max(0, Number((Number(tp.approved_amount || 0) - newPaid).toFixed(3)));
      await db.treatment_plans.update(tp.id, {
        paid_amount: newPaid,
        balance_amount: newBal,
        updated_at: new Date().toISOString()
      });
    }
    await db.collections.delete(col.id);
    await syncEngine.queueChange('collections', col.id, 'DELETE', { id: col.id });
    await loadFinancials();
    showToast(`Receipt ${col.receipt_number} deleted and balance adjusted.`, 'info');
  };

  return (
    <div className="space-y-4">
      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#0a2540]">
          <span className="text-xs font-bold uppercase text-slate-400">Approved Treatment Plans Total</span>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            {formatCurrency(totalApproved)}
          </div>
          <span className="text-[11px] text-slate-500">{branchPlans.length} Active Approved Plans</span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-emerald-600">
          <span className="text-xs font-bold uppercase text-slate-400">Total Collections Received</span>
          <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(totalCollected)}
          </div>
          <span className="text-[11px] text-slate-500">{branchCollections.length} Official Receipts Logged</span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-rose-600">
          <span className="text-xs font-bold uppercase text-slate-400">Pending Receivable Balance</span>
          <div className="text-2xl font-black font-mono text-rose-600 dark:text-rose-400 mt-1">
            {formatCurrency(totalBalance)}
          </div>
          <span className="text-[11px] text-slate-500">Across Ongoing Dental & Ortho Sittings</span>
        </div>
      </div>

      {/* Sub-Navigation & Search */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setViewMode('PLANS')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              viewMode === 'PLANS' ? 'bg-[#0a2540] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Approved Plans & Balances ({branchPlans.length})
          </button>
          <button
            onClick={() => setViewMode('RECEIPTS')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              viewMode === 'RECEIPTS' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            Cashier Receipt Register ({branchCollections.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search patient, file #, plan #, receipt #..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>
      </div>

      {/* VIEW 1: APPROVED TREATMENT PLANS & INSTALLMENT BALANCES */}
      {viewMode === 'PLANS' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                  <th className="py-3 px-4">Sittings</th>
                  <th className="py-3 px-4 text-right">Approved Fee</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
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
                          <div className="font-bold text-slate-900 dark:text-white">{pt?.full_name_en || 'Patient'}</div>
                          <div className="text-[11px] text-slate-500">{pt?.file_number} • {pt?.phone}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{p.title}</div>
                          <div className="text-[11px] text-slate-500">{p.doctor_name}</div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-orange-600">
                          {p.completed_sittings || 0} / {p.total_sittings}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold">{formatCurrency(p.approved_amount)}</td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-600">{formatCurrency(p.paid_amount)}</td>
                        <td className="py-3.5 px-4 text-right font-mono font-black text-rose-600">{formatCurrency(p.balance_amount)}</td>
                        <td className="py-3.5 px-4 text-right">
                          {p.balance_amount > 0 ? (
                            <button
                              onClick={() => {
                                setActivePlan(p);
                                setPayAmount(String(p.balance_amount));
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                            >
                              Collect BHD
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              PAID IN FULL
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
      ) : (
        /* VIEW 2: CASHIER RECEIPT REGISTER */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                  <th className="py-3 px-4">Mode & Ref</th>
                  <th className="py-3 px-4">Collected By & Notes</th>
                  <th className="py-3 px-4 text-right">Amount (BHD)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branchCollections
                  .filter((c) => {
                    if (!searchQuery.trim()) return true;
                    const pt = patientsMap[c.patient_id];
                    return `${c.receipt_number} ${pt?.full_name_en || ''} ${c.payment_method} ${c.notes || ''}`
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase());
                  })
                  .map((c) => {
                    const pt = patientsMap[c.patient_id];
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
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">{c.payment_method}</span>
                          {c.reference_no && <div className="text-[10px] font-mono text-slate-400 mt-0.5">Ref: {c.reference_no}</div>}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-700 dark:text-slate-300">{c.collected_by_name}</div>
                          <div className="text-[11px] text-slate-500">{c.notes}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-sm font-black text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(c.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5">
                          <button
                            onClick={() => setReceiptPreview(c)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold cursor-pointer"
                          >
                            Receipt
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
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      {activePlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Collect Treatment Plan Installment</h3>
                <p className="text-xs text-slate-500">{activePlan.plan_number} • Balance: {formatCurrency(activePlan.balance_amount)}</p>
              </div>
              <button onClick={() => setActivePlan(null)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleRecordCollection} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Amount (BHD) *</label>
                  <input type="number" step="0.001" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 text-sm font-mono font-black text-emerald-700" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Payment Method</label>
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    <option value="BENEFIT_PAY">BenefitPay</option>
                    <option value="CASH">Cash (BHD)</option>
                    <option value="CREDIMAX">Credimax Card</option>
                    <option value="EAZYPAY">EazyPay Card</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="INSURANCE">Insurance</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Reference / Auth Number</label>
                <input type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional POS / BenefitPay Ref" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Notes</label>
                <input type="text" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="e.g. Ortho Sitting 3 installment" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setActivePlan(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer">Save & Issue Receipt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Official Receipt Modal */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white text-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="border-b-2 border-[#0a2540] pb-3 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base text-[#0a2540]">AL RABEEH DENTAL & ORTHO CENTER</h3>
                <p className="text-[11px] text-slate-500">{activeBranch?.name || 'Kingdom of Bahrain'} • Official Payment Receipt</p>
              </div>
              <span className="font-mono text-xs font-black text-orange-600">{receiptPreview.receipt_number}</span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Patient:</span>
                <strong>{patientsMap[receiptPreview.patient_id]?.full_name_en || 'Patient'}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">File No:</span>
                <span className="font-mono font-bold">{patientsMap[receiptPreview.patient_id]?.file_number || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Date:</span>
                <span>{formatDate(receiptPreview.payment_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method:</span>
                <strong>{receiptPreview.payment_method}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Collected By:</span>
                <span>{receiptPreview.collected_by_name}</span>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between items-center mt-2">
                <span className="font-bold text-emerald-900">Amount Received:</span>
                <span className="font-mono text-lg font-black text-emerald-700">{formatCurrency(receiptPreview.amount)}</span>
              </div>
              {receiptPreview.notes && (
                <p className="text-[11px] text-slate-600 pt-1">Remarks: {receiptPreview.notes}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-[#0a2540] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
              <button onClick={() => setReceiptPreview(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
