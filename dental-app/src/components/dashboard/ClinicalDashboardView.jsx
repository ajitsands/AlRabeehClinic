import React, { useState, useEffect } from 'react';
import { db } from '../../db/indexedDB';
import { useApp } from '../../context/AppContext';
import {
  Stethoscope,
  Calendar,
  Users,
  PhoneCall,
  Wallet,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Sparkles,
  PlusCircle,
  CreditCard,
  ShieldCheck,
  GitBranch,
  ArrowRight,
  Layers,
  Activity
} from 'lucide-react';

export default function ClinicalDashboardView({ onOpenNewPatient, onOpenNewAppointment }) {
  const {
    setActiveTab,
    formatCurrency,
    formatDate,
    activeBranchId,
    activeBranch,
    isSuperAdmin,
    currentUser,
    appVersion,
    triggerSmartCardRead,
    showToast
  } = useApp();

  const [stats, setStats] = useState({
    totalPatients: 0,
    dentalCases: 0,
    orthoCases: 0,
    approvedPlansCount: 0,
    suggestedPlansCount: 0,
    totalApprovedValue: 0,
    totalCollected: 0,
    totalBalance: 0,
    completedSittings: 0,
    pendingSittings: 0,
    overdueFollowUps: 0,
    todayFollowUps: 0,
    todayAppts: 0
  });

  const [recentPlans, setRecentPlans] = useState([]);
  const [recentCollections, setRecentCollections] = useState([]);
  const [patientsMap, setPatientsMap] = useState({});

  const loadDashboardMetrics = async () => {
    const today = new Date().toISOString().split('T')[0];
    const [pts, cases, plans, sittings, followUps, cols, appts] = await Promise.all([
      db.patients.toArray(),
      db.case_files.toArray(),
      db.treatment_plans.toArray(),
      db.treatment_sittings.toArray(),
      db.follow_ups.toArray(),
      db.collections.toArray(),
      db.appointments.where('appointment_date').equals(today).toArray()
    ]);

    const pMap = {};
    pts.forEach((p) => { pMap[p.id] = p; });
    setPatientsMap(pMap);

    const filterBranch = (row) => isSuperAdmin || !row.branch_id || row.branch_id === activeBranchId;

    const bCases = cases.filter(filterBranch);
    const bPlans = plans.filter(filterBranch);
    const bSittings = sittings.filter(filterBranch);
    const bFollowUps = followUps.filter(filterBranch);
    const bCols = cols.filter(filterBranch);
    const bAppts = appts.filter((a) => a.status !== 'CANCELLED' && (!a.branch_id || a.branch_id === activeBranchId));

    const approvedPlans = bPlans.filter((p) => p.approval_status === 'APPROVED');
    const suggestedPlans = bPlans.filter((p) => p.approval_status === 'SUGGESTED');

    const totalApprovedValue = approvedPlans.reduce((sum, p) => sum + Number(p.approved_amount || 0), 0);
    const totalCollected = bCols.reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const totalBalance = approvedPlans.reduce((sum, p) => sum + Math.max(0, Number(p.balance_amount || 0)), 0);

    setStats({
      totalPatients: pts.length,
      dentalCases: bCases.filter((c) => c.specialty !== 'ORTHO').length,
      orthoCases: bCases.filter((c) => c.specialty === 'ORTHO').length,
      approvedPlansCount: approvedPlans.length,
      suggestedPlansCount: suggestedPlans.length,
      totalApprovedValue,
      totalCollected,
      totalBalance,
      completedSittings: bSittings.filter((s) => s.status === 'COMPLETED').length,
      pendingSittings: bSittings.filter((s) => s.status !== 'COMPLETED').length,
      overdueFollowUps: bFollowUps.filter((f) => f.status !== 'COMPLETED' && f.status !== 'BOOKED' && f.due_date && f.due_date < today).length,
      todayFollowUps: bFollowUps.filter((f) => f.status !== 'COMPLETED' && f.due_date === today).length,
      todayAppts: bAppts.length
    });

    setRecentPlans([...bPlans].sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0)).slice(0, 5));
    setRecentCollections([...bCols].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)).slice(0, 5));
  };

  useEffect(() => {
    loadDashboardMetrics();
  }, [activeBranchId, isSuperAdmin]);

  const handleQuickSmartCard = async () => {
    try {
      const card = await triggerSmartCardRead(false, 0, 'standard');
      if (card) onOpenNewPatient();
    } catch (err) {
      showToast(err.message || 'Insert Smart Card in USB reader or use Simulator in Top Bar.', 'warning');
    }
  };

  return (
    <div className="space-y-4">
      {/* Executive Welcome Banner (Follows Global Menu Brand Bg & Font Color) */}
      <div
        style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
        className="rounded-2xl p-5 sm:p-6 shadow-md border-b-4 border-orange-500 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-black uppercase tracking-wider">
              Phase 1 Active: Dental & Orthodontics
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-orange-200 border border-white/15 text-[10px] font-mono font-bold">
              Release v{appVersion}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/30 text-[10px] font-bold">
              Derma Suite: Scheduled Phase 2
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Welcome, {currentUser?.full_name || 'Clinical User'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
            {isSuperAdmin ? 'HQ Global Oversight Across All Bahrain Branches' : `Active Terminal: ${activeBranch?.name}`} • Real-time Case Files, Multi-Sitting RCT & Ortho Progressions, Follow-ups & Collections
          </p>
        </div>

        {/* Quick Launch Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('case_files')}
            className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Stethoscope className="w-4 h-4" />
            <span>Open Case File / Sittings</span>
          </button>
          <button
            onClick={onOpenNewAppointment}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-orange-300" />
            <span>Book Chair Slot</span>
          </button>
          <button
            onClick={handleQuickSmartCard}
            className="px-3.5 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Scan CPR</span>
          </button>
          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('audit_versions')}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <GitBranch className="w-4 h-4 text-amber-300" />
              <span>Audit & v{appVersion} Logs</span>
            </button>
          )}
        </div>
      </div>

      {/* 6 Primary Clinical & Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div
          onClick={() => setActiveTab('case_files')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-[#0a2540] shadow-xs hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>DENTAL & ORTHO CASES</span>
            <Stethoscope className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {stats.dentalCases + stats.orthoCases}
          </div>
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-2">
            <span className="text-blue-600 dark:text-blue-400">🦷 {stats.dentalCases} Dental</span>
            <span>•</span>
            <span className="text-orange-600 dark:text-orange-400">😁 {stats.orthoCases} Ortho</span>
          </div>
        </div>

        <div
          onClick={() => setActiveTab('case_files')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-orange-500 shadow-xs hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>MULTI-SITTING TRACKER</span>
            <Layers className="w-4 h-4 text-orange-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {stats.completedSittings} <span className="text-sm font-bold text-slate-400">/ {stats.completedSittings + stats.pendingSittings}</span>
          </div>
          <div className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 mt-1">
            {stats.pendingSittings} Sittings Remaining
          </div>
        </div>

        <div
          onClick={() => setActiveTab('case_files')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-blue-600 shadow-xs hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>APPROVED PLANS VALUE</span>
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1.5 font-mono">
            {formatCurrency(stats.totalApprovedValue)}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
            {stats.approvedPlansCount} Approved • {stats.suggestedPlansCount} Suggested
          </div>
        </div>

        <div
          onClick={() => setActiveTab('collections')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-600 shadow-xs hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>TOTAL COLLECTED</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1.5 font-mono">
            {formatCurrency(stats.totalCollected)}
          </div>
          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
            Balance Due: {formatCurrency(stats.totalBalance)}
          </div>
        </div>

        <div
          onClick={() => setActiveTab('follow_ups')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-rose-500 shadow-xs hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>FOLLOW-UPS & RECALL</span>
            <PhoneCall className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {stats.overdueFollowUps + stats.todayFollowUps}
          </div>
          <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
            {stats.overdueFollowUps} Overdue • {stats.todayFollowUps} Due Today
          </div>
        </div>

        <div
          onClick={() => setActiveTab('appointments')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 border-t-purple-600 shadow-xs hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>TODAY'S CHAIR SLOTS</span>
            <Calendar className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {stats.todayAppts}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
            {stats.totalPatients} Total Registered Patients
          </div>
        </div>
      </div>

      {/* Active Approved Treatment Plans & Recent Collections Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Treatment Plans & Multi-Sitting Progress */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-orange-500" />
                Active Dental & Ortho Multi-Sitting Plans
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Doctor case files, sitting completion progress & plan balances
              </p>
            </div>
            <button
              onClick={() => setActiveTab('case_files')}
              className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {recentPlans.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No treatment plans created yet.</p>
            ) : (
              recentPlans.map((tp) => {
                const pt = patientsMap[tp.patient_id];
                const pct = tp.total_sittings > 0 ? Math.round(((tp.completed_sittings || 0) / tp.total_sittings) * 100) : 0;
                return (
                  <div
                    key={tp.id}
                    onClick={() => setActiveTab('case_files')}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-orange-400 transition cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            tp.specialty === 'ORTHO'
                              ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                          }`}>
                            {tp.specialty || 'DENTAL'}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-500">{tp.plan_number}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tp.approval_status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}>
                            {tp.approval_status}
                          </span>
                        </div>
                        <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white mt-1">
                          {pt?.full_name_en || 'Patient'} — {tp.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Doctor: {tp.doctor_name || 'Assigned Doctor'}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-black text-slate-900 dark:text-white">
                          {formatCurrency(tp.approved_amount)}
                        </div>
                        <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          Bal: {formatCurrency(tp.balance_amount)}
                        </div>
                      </div>
                    </div>

                    {/* Sitting Progress Bar */}
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        <span>Sittings Completed: {tp.completed_sittings || 0} of {tp.total_sittings || 1}</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-600 to-orange-500 rounded-full transition-all"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Approved Plan Collections */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-600" />
                Recent Treatment Plan Collections
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Installments & sitting payments collected in BHD (.000)
              </p>
            </div>
            <button
              onClick={() => setActiveTab('collections')}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Open Cashier</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {recentCollections.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No payment receipts logged yet.</p>
            ) : (
              recentCollections.map((col) => {
                const pt = patientsMap[col.patient_id];
                return (
                  <div
                    key={col.id}
                    onClick={() => setActiveTab('collections')}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3 hover:border-emerald-400 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                          {col.receipt_number}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                          {col.payment_method}
                        </span>
                        <span className="text-[10px] text-slate-500">{formatDate(col.payment_date)}</span>
                      </div>
                      <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate mt-0.5">
                        {pt?.full_name_en || 'Patient'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {col.notes || 'Treatment plan sitting collection'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-black text-emerald-700 dark:text-emerald-400">
                        +{formatCurrency(col.amount)}
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">
                        {col.admin_approval || 'APPROVED'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
