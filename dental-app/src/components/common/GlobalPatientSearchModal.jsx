import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../../db/indexedDB';
import { useApp, formatTime12h } from '../../context/AppContext';
import { GenderBadge, resolvePersonGender } from './ClinicalIdentityBadges';
import {
  Search,
  X,
  User,
  Phone,
  Calendar,
  Layers,
  Wallet,
  PhoneCall,
  Activity,
  FileText,
  ExternalLink,
  Stethoscope,
  Clock,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

export default function GlobalPatientSearchModal({
  isOpen,
  onClose,
  onOpenPatientFile,
  onOpenPatientCaseFile
}) {
  const { formatDate, formatDateTime, formatCurrency, branches } = useApp();

  const [query, setQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [patients, setPatients] = useState([]);
  const [caseFiles, setCaseFiles] = useState([]);
  const [treatmentPlans, setTreatmentPlans] = useState([]);
  const [sittings, setSittings] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [followUps, setFollowUps] = useState([]);
  const [collections, setCollections] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [vitals, setVitals] = useState([]);
  const [attachments, setAttachments] = useState([]);

  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;

    const loadEverything = async () => {
      const [pts, cfs, tps, sits, apps, fups, cols, docs, vits, atts] = await Promise.all([
        db.patients.toArray(),
        db.case_files ? db.case_files.toArray() : Promise.resolve([]),
        db.treatment_plans ? db.treatment_plans.toArray() : Promise.resolve([]),
        db.treatment_sittings ? db.treatment_sittings.toArray() : Promise.resolve([]),
        db.appointments.toArray(),
        db.follow_ups ? db.follow_ups.toArray() : Promise.resolve([]),
        db.collections ? db.collections.toArray() : Promise.resolve([]),
        db.doctors.toArray(),
        db.vitals ? db.vitals.toArray() : Promise.resolve([]),
        db.attachments ? db.attachments.toArray() : Promise.resolve([])
      ]);
      if (!mounted) return;
      setPatients(pts);
      setCaseFiles(cfs);
      setTreatmentPlans(tps);
      setSittings(sits);
      setAppointments(apps);
      setFollowUps(fups);
      setCollections(cols);
      setDoctors(docs);
      setVitals(vits);
      setAttachments(atts);
      if (pts.length > 0 && !selectedPatientId) {
        setSelectedPatientId(pts[0].id);
      }
    };

    loadEverything();
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);

    return () => {
      mounted = false;
    };
  }, [isOpen]);

  const doctorsMap = useMemo(() => {
    const m = {};
    doctors.forEach((d) => { m[d.id] = d; });
    return m;
  }, [doctors]);

  const branchesMap = useMemo(() => {
    const m = {};
    (branches || []).forEach((b) => { m[b.id] = b; });
    return m;
  }, [branches]);

  const matchedPatients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patients.slice(0, 30);
    return patients.filter((p) => {
      const hay = `${p.full_name_en || ''} ${p.full_name_ar || ''} ${p.file_number || ''} ${p.cpr_number || ''} ${p.phone || ''} ${p.email || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [patients, query]);

  useEffect(() => {
    if (matchedPatients.length > 0 && !matchedPatients.some((p) => p.id === selectedPatientId)) {
      setSelectedPatientId(matchedPatients[0].id);
    }
  }, [matchedPatients, selectedPatientId]);

  const activePatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || matchedPatients[0] || null,
    [patients, selectedPatientId, matchedPatients]
  );

  const patientHistory = useMemo(() => {
    if (!activePatient) return null;
    const pid = activePatient.id;

    const pCases = caseFiles
      .filter((c) => c.patient_id === pid)
      .sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')));

    const pPlans = treatmentPlans
      .filter((tp) => tp.patient_id === pid)
      .sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')));

    const pSittings = sittings
      .filter((s) => s.patient_id === pid)
      .sort((a, b) => Number(a.sitting_number || 0) - Number(b.sitting_number || 0));

    const pAppts = appointments
      .filter((a) => a.patient_id === pid)
      .sort((a, b) => {
        const cmpD = String(b.appointment_date || '').localeCompare(String(a.appointment_date || ''));
        if (cmpD !== 0) return cmpD;
        return String(b.start_time || '').localeCompare(String(a.start_time || ''));
      });

    const pFollowUps = followUps
      .filter((f) => f.patient_id === pid)
      .sort((a, b) => String(b.updated_at || b.due_date || '').localeCompare(String(a.updated_at || a.due_date || '')));

    const pCols = collections
      .filter((c) => c.patient_id === pid)
      .sort((a, b) => String(b.payment_date || b.created_at || '').localeCompare(String(a.payment_date || a.created_at || '')));

    const pVitals = vitals.filter((v) => v.patient_id === pid);
    const pAttachments = attachments.filter((a) => a.patient_id === pid);

    const totalApproved = pPlans
      .filter((tp) => !tp.is_disabled && tp.approval_status === 'APPROVED')
      .reduce((sum, tp) => sum + Number(tp.approved_amount || 0), 0);
    const totalPaid = pCols.reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const totalBalance = pPlans
      .filter((tp) => !tp.is_disabled && tp.approval_status === 'APPROVED')
      .reduce((sum, tp) => sum + Math.max(0, Number(tp.balance_amount || 0)), 0);

    return {
      pCases,
      pPlans,
      pSittings,
      pAppts,
      pFollowUps,
      pCols,
      pVitals,
      pAttachments,
      totalApproved,
      totalPaid,
      totalBalance
    };
  }, [activePatient, caseFiles, treatmentPlans, sittings, appointments, followUps, collections, vitals, attachments]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-full h-[88vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Top Search Bar Header */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-[#1C8DCD] shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ANY Clinic Patient by Name, CPR Number, File #, or Mobile Phone..."
            className="flex-1 bg-transparent text-sm sm:text-base font-extrabold text-slate-900 dark:text-white outline-none placeholder:font-semibold placeholder:text-slate-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Split Body: Left Patient Results List + Right 360° Patient Clinical History */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* Left Column (4 cols): Matching Patients */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 overflow-y-auto p-3 space-y-1.5 bg-slate-50/50 dark:bg-slate-950/40 max-h-56 lg:max-h-none">
            <div className="px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>All Clinic Patients ({matchedPatients.length})</span>
              <span>All Roles Access</span>
            </div>
            {matchedPatients.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 font-semibold">
                No patient matches "{query}".
              </div>
            ) : (
              matchedPatients.map((pt) => {
                const isSelected = activePatient?.id === pt.id;
                const homeBr = branchesMap[pt.home_branch_id];
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setSelectedPatientId(pt.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition flex items-start gap-2.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#1C8DCD] text-white border-[#1C8DCD] shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#1C8DCD]'
                    }`}
                  >
                    <img
                      src={pt.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'}
                      alt={pt.full_name_en}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/20"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-xs sm:text-sm truncate">
                        {pt.full_name_en}
                      </div>
                      <div className={`text-[11px] font-mono truncate ${isSelected ? 'text-sky-100' : 'text-slate-500'}`}>
                        {pt.file_number} • CPR: {pt.cpr_number || '-'}
                      </div>
                      <div className={`text-[11px] font-semibold flex items-center justify-between mt-0.5 ${isSelected ? 'text-white' : 'text-[#1C8DCD]'}`}>
                        <span>📞 {pt.phone || '-'}</span>
                        {homeBr && <span className="text-[10px] uppercase font-black opacity-80">{homeBr.code}</span>}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Column (8 cols): Full 360° Patient History, Case Files, Plans, Schedule & Payments */}
          <div className="lg:col-span-8 overflow-y-auto p-5 space-y-5">
            {!activePatient || !patientHistory ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Select a patient on the left to inspect their complete clinical & visit history.
              </div>
            ) : (
              <>
                {/* Patient Header & Direct Navigation Buttons */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-50 to-sky-50/50 dark:from-slate-800/80 dark:to-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={activePatient.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80'}
                      alt={activePatient.full_name_en}
                      className="w-14 h-14 rounded-2xl object-cover border-2 border-white dark:border-slate-700 shadow-xs shrink-0"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white">
                          {activePatient.full_name_en}
                        </h3>
                        <GenderBadge gender={resolvePersonGender(activePatient)} size="xs" />
                      </div>
                      <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                        File: {activePatient.file_number} • CPR: {activePatient.cpr_number || '-'} • 📞 {activePatient.phone || '-'}
                      </div>
                      {(activePatient.allergies || activePatient.medical_alerts) && (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-extrabold">
                          <AlertTriangle className="w-3 h-3" />
                          <span>
                            {[activePatient.allergies && `Allergies: ${activePatient.allergies}`, activePatient.medical_alerts && `Alerts: ${activePatient.medical_alerts}`]
                              .filter(Boolean)
                              .join(' • ')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (onOpenPatientFile) onOpenPatientFile(activePatient.id);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Open Patient File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (onOpenPatientCaseFile) onOpenPatientCaseFile(activePatient.id);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      <span>Open Case Files ({patientHistory.pCases.length})</span>
                    </button>
                  </div>
                </div>

                {/* Quick Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Case Files & Plans</span>
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      {patientHistory.pCases.length} Cases • {patientHistory.pPlans.length} Plans
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Visits / Appts</span>
                    <span className="font-black text-sm text-indigo-600 dark:text-indigo-400">
                      {patientHistory.pAppts.length} Appointments
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Paid / Balance</span>
                    <span className="font-mono font-black text-xs text-emerald-600">
                      {formatCurrency(patientHistory.totalPaid)}
                    </span>
                    <span className="font-mono font-bold text-[11px] text-rose-600 block">
                      Bal: {formatCurrency(patientHistory.totalBalance)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Vitals & X-Rays</span>
                    <span className="font-black text-sm text-purple-600 dark:text-purple-400">
                      {patientHistory.pVitals.length} Vitals • {patientHistory.pAttachments.length} Files
                    </span>
                  </div>
                </div>

                {/* Section 1: Case Files & Treatment Plans */}
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-orange-500" />
                    <span>Case Files & Multi-Sitting Treatment Plans ({patientHistory.pCases.length})</span>
                  </h4>
                  {patientHistory.pCases.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No clinical case files opened yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {patientHistory.pCases.map((cf) => {
                        const cfPlans = patientHistory.pPlans.filter((tp) => tp.case_file_id === cf.id);
                        return (
                          <div
                            key={cf.id}
                            className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase mr-2 ${
                                  cf.specialty === 'ORTHO' ? 'bg-orange-100 text-orange-800' : 'bg-blue-100 text-blue-800'
                                }`}>
                                  {cf.specialty}
                                </span>
                                <span className="font-mono text-xs font-black text-slate-700 dark:text-slate-200">
                                  {cf.case_number}
                                </span>
                                <span className="text-xs text-slate-500 ml-2">• Dr: {cf.doctor_name || doctorsMap[cf.doctor_id]?.name || '-'}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  if (onOpenPatientCaseFile) onOpenPatientCaseFile(activePatient.id);
                                }}
                                className="text-xs font-extrabold text-orange-600 hover:underline cursor-pointer"
                              >
                                View Case & Odontogram →
                              </button>
                            </div>
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Complaint: {cf.chief_complaint} {cf.clinical_diagnosis ? `• Dx: ${cf.clinical_diagnosis}` : ''}
                            </p>
                            {cfPlans.length > 0 && (
                              <div className="space-y-1 pt-1 border-t border-slate-200/70 dark:border-slate-700">
                                {cfPlans.map((tp) => (
                                  <div key={tp.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <span className="font-bold text-slate-700 dark:text-slate-300">
                                      <span className="font-mono text-blue-600 mr-1">{tp.plan_number}:</span>
                                      {tp.title} ({tp.completed_sittings || 0}/{tp.total_sittings} Sittings Done)
                                    </span>
                                    <span className="font-mono font-bold text-rose-600">
                                      Bal: {formatCurrency(tp.balance_amount)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Section 2: Appointment & Visit Timeline + Follow-Ups */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Appointments & Visit History ({patientHistory.pAppts.length})</span>
                    </h4>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {patientHistory.pAppts.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">No appointments recorded.</p>
                      ) : (
                        patientHistory.pAppts.map((a) => (
                          <div key={a.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs">
                            <div className="flex items-center justify-between font-bold">
                              <span>{formatDate(a.appointment_date)} • {formatTime12h(a.start_time)}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700">{a.status}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {doctorsMap[a.doctor_id]?.name || 'Doctor'} {a.booked_by_name ? `• Taken by ${a.booked_by_name}` : ''}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Payment Receipts & Follow-Ups</span>
                    </h4>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {patientHistory.pCols.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 text-xs flex items-center justify-between">
                          <div>
                            <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">{c.receipt_number}</span>
                            <span className="text-[11px] text-slate-500 block">{formatDate(c.payment_date)} • {c.payment_method}</span>
                          </div>
                          <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(c.amount)}
                          </span>
                        </div>
                      ))}
                      {patientHistory.pFollowUps.slice(0, 4).map((f) => (
                        <div key={f.id} className="p-2.5 rounded-xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/50 text-xs">
                          <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{f.reason}</div>
                          <div className="text-[11px] text-slate-500">
                            Next Call: {f.next_call_date || f.due_date || '-'} {f.assigned_caller_name ? `• Caller: ${f.assigned_caller_name}` : ''}
                          </div>
                        </div>
                      ))}
                      {patientHistory.pCols.length === 0 && patientHistory.pFollowUps.length === 0 && (
                        <p className="text-xs text-slate-400 italic">No receipts or recalls yet.</p>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
