import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp, formatTime12h } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import OfficialA5ReceiptModal from '../billing/OfficialA5ReceiptModal';
import {
  computeBranchCollectionBreakup,
  normalizeCollectionSplits,
  getPaymentMethodMeta
} from '../../utils/paymentReconciliationUtils';
import {
  Calendar,
  Clock,
  Wallet,
  Paperclip,
  Image as ImageIcon,
  FileText,
  CheckCircle2,
  Plus,
  Upload,
  Eye,
  Download,
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Contrast,
  Sparkles,
  ArrowRight,
  Stethoscope,
  CreditCard,
  AlertTriangle,
  Printer
} from 'lucide-react';

const RECENT_UPLOAD_MS = 24 * 60 * 60 * 1000; // Highlight attachments added in last 24h

export default function PatientClinicalSidebar({
  patient,
  refreshKey = 0,
  onUploadClick = null,
  onCollectClick = null,
  onBookAppointmentClick = null
}) {
  const { formatDate, formatDateTime, formatCurrency, setActiveTab, activeBranch, branches, settings } = useApp();

  const [appointments, setAppointments] = useState([]);
  const [sittings, setSittings] = useState([]);
  const [plans, setPlans] = useState([]);
  const [collections, setCollections] = useState([]);
  const [followUps, setFollowUps] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [doctorsMap, setDoctorsMap] = useState({});
  const [servicesMap, setServicesMap] = useState({});

  // Quick Attachment Lightbox Preview State
  const [previewAtt, setPreviewAtt] = useState(null);
  const [sidebarReceiptPreview, setSidebarReceiptPreview] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [inverted, setInverted] = useState(false);

  const patientId = patient?.id || null;

  const loadPatientSidebarData = async () => {
    if (!patientId) return;
    const [apps, sits, tps, cols, fups, atts, docs, srvs] = await Promise.all([
      db.appointments.where('patient_id').equals(patientId).toArray(),
      db.treatment_sittings ? db.treatment_sittings.where('patient_id').equals(patientId).toArray() : Promise.resolve([]),
      db.treatment_plans ? db.treatment_plans.where('patient_id').equals(patientId).toArray() : Promise.resolve([]),
      db.collections ? db.collections.where('patient_id').equals(patientId).toArray() : Promise.resolve([]),
      db.follow_ups ? db.follow_ups.where('patient_id').equals(patientId).toArray() : Promise.resolve([]),
      db.attachments ? db.attachments.where('patient_id').equals(patientId).toArray() : Promise.resolve([]),
      db.doctors.toArray(),
      db.services.toArray()
    ]);

    const dMap = {};
    docs.forEach((d) => { dMap[d.id] = d; });
    const sMap = {};
    srvs.forEach((s) => { sMap[s.id] = s; });

    setDoctorsMap(dMap);
    setServicesMap(sMap);
    setAppointments(apps);
    setSittings(sits);
    setPlans(tps);
    setCollections(cols);
    setFollowUps(fups);
    setAttachments(atts);
  };

  useEffect(() => {
    loadPatientSidebarData();
  }, [patientId, refreshKey]);

  useEffect(() => {
    const unsubSync = syncEngine.on('syncSuccess', () => loadPatientSidebarData());
    const unsubPull = syncEngine.on('pullSuccess', () => loadPatientSidebarData());
    return () => {
      unsubSync();
      unsubPull();
    };
  }, [patientId]);

  const todayStr = new Date().toISOString().split('T')[0];

  // 1. NEXT APPOINTMENT(S) — Upcoming appointments, scheduled sittings, or pending follow-ups
  const upcomingVisits = useMemo(() => {
    const list = [];

    appointments.forEach((app) => {
      if (app.status === 'CANCELLED' || app.status === 'COMPLETED') return;
      if (app.appointment_date && app.appointment_date >= todayStr) {
        const doc = doctorsMap[app.doctor_id];
        const srv = servicesMap[app.service_id];
        list.push({
          id: `app-${app.id}`,
          date: app.appointment_date,
          time: app.start_time || '',
          title: srv?.name || app.chief_complaint || 'Dental Consultation',
          doctorName: doc?.name || 'Clinic Doctor',
          status: app.status || 'CONFIRMED',
          source: 'APPOINTMENT'
        });
      }
    });

    sittings.forEach((sit) => {
      if (sit.status === 'COMPLETED') return;
      if (sit.scheduled_date && sit.scheduled_date >= todayStr) {
        const doc = doctorsMap[sit.doctor_id];
        list.push({
          id: `sit-${sit.id}`,
          date: sit.scheduled_date,
          time: '',
          title: `Sitting #${sit.sitting_number}: ${sit.stage_title || 'Scheduled Procedure'}`,
          doctorName: doc?.name || 'Assigned Doctor',
          status: sit.status || 'SCHEDULED',
          source: 'SITTING'
        });
      }
    });

    followUps.forEach((fup) => {
      if (fup.status === 'COMPLETED' || fup.status === 'CANCELLED' || fup.status === 'BOOKED') return;
      const targetCallDate = fup.next_call_date || fup.due_date;
      if (targetCallDate && targetCallDate >= todayStr) {
        const doc = doctorsMap[fup.doctor_id];
        list.push({
          id: `fup-${fup.id}`,
          date: targetCallDate,
          time: fup.next_call_time ? formatTime12h(fup.next_call_time) : '',
          title: fup.reason || 'Follow-up Recall Call',
          doctorName: doc?.name || 'Clinic Recall',
          status: fup.next_call_time ? `CALL AT ${formatTime12h(fup.next_call_time)}` : 'RECALL DUE',
          source: 'FOLLOW_UP'
        });
      }
    });

    return list.sort((a, b) => {
      const cmp = String(a.date).localeCompare(String(b.date));
      if (cmp !== 0) return cmp;
      return String(a.time || '23:59').localeCompare(String(b.time || '23:59'));
    });
  }, [appointments, sittings, followUps, doctorsMap, servicesMap, todayStr]);

  // 2. LAST VISIT TIMELINE — Completed / In-Progress sittings & past/completed appointments
  const visitTimeline = useMemo(() => {
    const items = [];

    appointments.forEach((app) => {
      if (app.status === 'CANCELLED') return;
      const isPastOrSeen =
        app.status === 'COMPLETED' ||
        app.status === 'IN_CHAIR' ||
        app.status === 'CHECKED_IN' ||
        (app.appointment_date && app.appointment_date < todayStr);

      if (isPastOrSeen) {
        const doc = doctorsMap[app.doctor_id];
        const srv = servicesMap[app.service_id];
        items.push({
          id: `v-app-${app.id}`,
          sortIso: `${app.appointment_date || '1970-01-01'}T${app.start_time || '00:00'}:00`,
          date: app.appointment_date,
          time: app.start_time,
          title: srv?.name || app.chief_complaint || 'Clinical Visit',
          doctorName: doc?.name || 'Clinic Doctor',
          notes: app.notes || app.chief_complaint || '',
          status: app.status || 'VISITED',
          badgeType: 'BOOKING'
        });
      }
    });

    sittings.forEach((sit) => {
      if (sit.status === 'COMPLETED' || sit.status === 'IN_PROGRESS') {
        const doc = doctorsMap[sit.doctor_id];
        const visitDate = sit.completed_date || sit.scheduled_date || (sit.updated_at ? sit.updated_at.split('T')[0] : '');
        items.push({
          id: `v-sit-${sit.id}`,
          sortIso: sit.confirmed_at || sit.updated_at || `${visitDate || '1970-01-01'}T12:00:00`,
          date: visitDate,
          time: '',
          title: `Sitting #${sit.sitting_number}: ${sit.stage_title}`,
          doctorName: doc?.name || 'Treating Doctor',
          notes: sit.doctor_clinical_notes || '',
          status: sit.status,
          badgeType: sit.specialty === 'ORTHO' ? 'ORTHO' : 'DENTAL'
        });
      }
    });

    return items.sort((a, b) => String(b.sortIso).localeCompare(String(a.sortIso)));
  }, [appointments, sittings, doctorsMap, servicesMap, todayStr]);

  // 3. PAYMENT HISTORY — Totals + Receipts sorted newest first
  const sortedCollections = useMemo(() => {
    return [...collections].sort((a, b) => {
      const aIso = a.created_at || a.payment_date || '';
      const bIso = b.created_at || b.payment_date || '';
      return String(bIso).localeCompare(String(aIso));
    });
  }, [collections]);

  const paymentSummary = useMemo(() => {
    const activePlans = plans.filter((p) => p.approval_status !== 'REJECTED' && !p.is_disabled);
    const totalApproved = activePlans.reduce((sum, p) => sum + Number(p.approved_amount || 0), 0);
    const breakup = computeBranchCollectionBreakup(sortedCollections);
    const planBalance = activePlans.reduce((sum, p) => sum + Math.max(0, Number(p.balance_amount || 0)), 0);
    return {
      totalApproved,
      totalPaid: breakup.TOTAL_DIRECT_AND_RECONCILED,
      insuranceNotReceived: breakup.TOTAL_INSURANCE_NOT_RECEIVED,
      insuranceConfirmed: breakup.INSURANCE_CONFIRMED_UNRECONCILED,
      balanceDue: planBalance
    };
  }, [plans, sortedCollections]);

  // 4. JUST-ADDED ATTACHMENTS — Sorted newest first
  const sortedAttachments = useMemo(() => {
    return [...attachments].sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );
  }, [attachments]);

  const isImageAttachment = (att) => {
    const mime = String(att?.mime_type || '').toLowerCase();
    const fname = String(att?.original_name || att?.file_name || '').toLowerCase();
    return Boolean(att?.file_data_base64) && (mime.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(fname));
  };

  const handleDownloadAttachment = (att) => {
    if (!att?.file_data_base64) return;
    const link = document.createElement('a');
    link.href = att.file_data_base64;
    link.download = att.original_name || att.file_name || 'attachment';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const primaryNextVisit = upcomingVisits[0] || null;

  return (
    <div className="space-y-3.5">
      {/* =====================================================================
          1. NEXT APPOINTMENT DATE CARD
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#1C8DCD]" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Next Appointment
            </h4>
          </div>
          <button
            type="button"
            onClick={() => (onBookAppointmentClick ? onBookAppointmentClick() : setActiveTab('appointments'))}
            className="text-[10px] font-extrabold text-[#1C8DCD] hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Schedule</span>
          </button>
        </div>

        {primaryNextVisit ? (
          <div className="space-y-2">
            <div className="p-3 rounded-xl bg-gradient-to-br from-[#1C8DCD]/10 via-sky-50 to-emerald-50/60 dark:from-[#1C8DCD]/20 dark:via-slate-800 dark:to-emerald-950/30 border border-[#1C8DCD]/30 space-y-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-[#1C8DCD] text-white text-[9px] font-black uppercase tracking-wider">
                  {primaryNextVisit.date === todayStr ? 'TODAY' : 'UPCOMING'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 text-[9px] font-extrabold">
                  {primaryNextVisit.status}
                </span>
              </div>

              <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>{formatDate(primaryNextVisit.date)}</span>
                {primaryNextVisit.time && (
                  <span className="text-xs font-extrabold text-[#1C8DCD] dark:text-sky-300">
                    • {primaryNextVisit.time}
                  </span>
                )}
              </div>

              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 line-clamp-2">
                {primaryNextVisit.title}
              </p>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Stethoscope className="w-3 h-3 text-[#1C8DCD] shrink-0" />
                <span className="truncate">{primaryNextVisit.doctorName}</span>
              </div>
            </div>

            {upcomingVisits.slice(1, 3).map((uv) => (
              <div
                key={uv.id}
                className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-extrabold text-slate-800 dark:text-slate-200 block truncate">
                    {formatDate(uv.date)} {uv.time ? `• ${uv.time}` : ''}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 block truncate">{uv.title}</span>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[9px] font-bold shrink-0">
                  {uv.source === 'SITTING' ? 'Sitting' : uv.source === 'FOLLOW_UP' ? 'Recall' : 'Booked'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              No upcoming appointment scheduled
            </p>
            <button
              type="button"
              onClick={() => (onBookAppointmentClick ? onBookAppointmentClick() : setActiveTab('appointments'))}
              className="px-3 py-1.5 rounded-lg bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Calendar className="w-3 h-3" />
              <span>Book Next Visit</span>
            </button>
          </div>
        )}
      </div>

      {/* =====================================================================
          2. LAST VISIT TIMELINE CARD
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-orange-500" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Last Visit Timeline
            </h4>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
            {visitTimeline.length} Visit{visitTimeline.length === 1 ? '' : 's'}
          </span>
        </div>

        {visitTimeline.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 text-center">
            No completed visits recorded yet.
          </p>
        ) : (
          <div className="relative pl-4 border-l-2 border-slate-200 dark:border-slate-700 space-y-3 max-h-60 overflow-y-auto pr-1">
            {visitTimeline.slice(0, 8).map((visit, idx) => (
              <div key={visit.id} className="relative">
                <span
                  className={`absolute -left-[21px] top-1 w-3 h-3 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                    idx === 0 ? 'bg-emerald-500' : 'bg-[#1C8DCD]'
                  }`}
                />
                <div className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                      {visit.date ? formatDate(visit.date) : 'Recent Visit'}
                      {visit.time ? ` • ${visit.time}` : ''}
                    </span>
                    {idx === 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[8px] font-black uppercase">
                        Last Visit
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200 line-clamp-2">
                    {visit.title}
                  </p>
                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{visit.doctorName}</span>
                    <span className="font-bold uppercase text-emerald-600 dark:text-emerald-400 shrink-0">
                      {visit.status}
                    </span>
                  </div>
                  {visit.notes && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 italic line-clamp-2 pt-0.5 border-t border-slate-200/60 dark:border-slate-700/60">
                      {visit.notes}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* =====================================================================
          3. PAYMENT HISTORY CARD
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-emerald-600" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Payment History
            </h4>
          </div>
          {onCollectClick ? (
            <button
              type="button"
              onClick={onCollectClick}
              className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Collect</span>
            </button>
          ) : (
            <span className="text-[10px] font-bold text-slate-400">
              {sortedCollections.length} Receipt{sortedCollections.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {/* Mini Financial KPIs */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <span className="text-[9px] font-bold uppercase text-slate-400 block">Approved</span>
            <span className="text-[11px] font-black text-slate-800 dark:text-slate-100 block truncate">
              {formatCurrency(paymentSummary.totalApproved)}
            </span>
          </div>
          <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900">
            <span className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block">Settled Paid</span>
            <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 block truncate">
              {formatCurrency(paymentSummary.totalPaid)}
            </span>
          </div>
          <div className="p-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900">
            <span className="text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400 block">Outstanding</span>
            <span className="text-[11px] font-black text-rose-700 dark:text-rose-300 block truncate">
              {formatCurrency(paymentSummary.balanceDue)}
            </span>
          </div>
        </div>

        {paymentSummary.insuranceNotReceived > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('collections')}
            className="w-full p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-left hover:bg-amber-100/70 transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
              <span className="flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                <span>Insurance Amount Not Received Till Date</span>
              </span>
              <span className="font-mono">{formatCurrency(paymentSummary.insuranceNotReceived)}</span>
            </div>
          </button>
        )}

        {sortedCollections.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 text-center">
            No payment receipts recorded yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {sortedCollections.map((col) => {
              const splits = normalizeCollectionSplits(col);
              return (
                <div
                  key={col.id}
                  className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] font-extrabold text-slate-700 dark:text-slate-300">
                      {col.receipt_number}
                    </span>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(col.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{col.payment_date ? formatDate(col.payment_date) : ''}</span>
                    <div className="flex items-center gap-1">
                      {splits.length > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-[9px]">
                          SPLIT ({splits.length})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setSidebarReceiptPreview(col)}
                        className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-extrabold text-[9px] inline-flex items-center gap-0.5 cursor-pointer hover:bg-blue-100"
                        title="Open Official A5 Receipt"
                      >
                        <Printer className="w-2.5 h-2.5" />
                        <span>A5</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {splits.map((sp) => {
                      const meta = getPaymentMethodMeta(sp.method);
                      const isUnreconciledIns = sp.method === 'INSURANCE_PAY' && sp.insurance_status !== 'RECONCILED';
                      return (
                        <span
                          key={sp.id}
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.short}: {formatCurrency(sp.amount)}
                          {isUnreconciledIns ? ' (Not Recv)' : ''}
                        </span>
                      );
                    })}
                  </div>
                  {col.notes && (
                    <p className="text-[10px] text-slate-400 truncate">{col.notes}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================================================================
          4. JUST-ADDED ATTACHMENT DETAILS (DIRECTLY BELOW PAYMENT HISTORY)
         ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <Paperclip className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Added Attachments ({sortedAttachments.length})
            </h4>
          </div>
          {onUploadClick && (
            <button
              type="button"
              onClick={onUploadClick}
              className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Upload</span>
            </button>
          )}
        </div>

        {sortedAttachments.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
            <p className="text-xs text-slate-400">No X-Rays or attachments uploaded yet.</p>
            {onUploadClick && (
              <button
                type="button"
                onClick={onUploadClick}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Upload className="w-3 h-3" />
                <span>Upload First File</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {sortedAttachments.map((att, index) => {
              const isImg = isImageAttachment(att);
              const isJustAdded =
                index === 0 &&
                att.created_at &&
                Date.now() - new Date(att.created_at).getTime() < RECENT_UPLOAD_MS;
              const sizeMb = att.file_size_bytes
                ? `${(att.file_size_bytes / (1024 * 1024)).toFixed(2)} MB`
                : '';

              return (
                <div
                  key={att.id}
                  onClick={() => {
                    setPreviewAtt(att);
                    setZoom(1);
                    setRotation(0);
                    setInverted(false);
                  }}
                  className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-2.5 group ${
                    isJustAdded
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 shadow-2xs'
                      : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/70 hover:border-indigo-400'
                  }`}
                >
                  {/* Thumbnail or File Icon */}
                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300/70 dark:border-slate-700 shrink-0 flex items-center justify-center">
                    {isImg ? (
                      <img
                        src={att.file_data_base64}
                        alt={att.file_name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <FileText className="w-5 h-5 text-indigo-500" />
                    )}
                  </div>

                  {/* Attachment Details */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {att.file_name || att.original_name}
                      </span>
                      {isJustAdded && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[8px] font-black uppercase shrink-0">
                          Just Added
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 uppercase text-[9px]">
                        {att.category || 'FILE'}
                      </span>
                      {sizeMb && <span className="text-slate-500 dark:text-slate-400">{sizeMb}</span>}
                      {att.case_number && (
                        <span className="font-mono text-orange-600 dark:text-orange-400">{att.case_number}</span>
                      )}
                    </div>

                    <div className="text-[10px] text-slate-400 truncate">
                      {att.created_at ? formatDateTime(att.created_at) : ''}
                    </div>
                    {att.notes && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {att.notes}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* QUICK ATTACHMENT PREVIEW LIGHTBOX */}
      {previewAtt && (
        <div
          onClick={() => setPreviewAtt(null)}
          className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]"
          >
            <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-600 text-[10px] font-black uppercase">
                    {previewAtt.category || 'ATTACHMENT'}
                  </span>
                  <h4 className="font-extrabold text-sm truncate">
                    {previewAtt.file_name || previewAtt.original_name}
                  </h4>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                  Added: {previewAtt.created_at ? formatDateTime(previewAtt.created_at) : 'Recently'}
                  {previewAtt.notes ? ` • ${previewAtt.notes}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {isImageAttachment(previewAtt) && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      title="Rotate 90°"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setInverted((inv) => !inv)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        inverted ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      <Contrast className="w-3.5 h-3.5" />
                      <span>Invert</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(previewAtt)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAtt(null)}
                  className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[340px] bg-black/90 flex items-center justify-center overflow-auto p-4">
              {isImageAttachment(previewAtt) ? (
                <img
                  src={previewAtt.file_data_base64}
                  alt={previewAtt.file_name}
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    filter: inverted ? 'invert(1) contrast(1.15)' : 'none'
                  }}
                  className="max-h-[62vh] max-w-full object-contain transition-transform duration-150 rounded-lg"
                />
              ) : String(previewAtt.mime_type || '').toLowerCase() === 'application/pdf' && previewAtt.file_data_base64 ? (
                <iframe
                  src={previewAtt.file_data_base64}
                  title={previewAtt.file_name}
                  className="w-full h-[62vh] rounded-xl bg-white"
                />
              ) : (
                <div className="text-center space-y-3 text-slate-300 p-6">
                  <FileText className="w-12 h-12 text-indigo-400 mx-auto" />
                  <p className="text-sm font-bold">{previewAtt.original_name || previewAtt.file_name}</p>
                  <p className="text-xs text-slate-400">
                    Click Download above to open this clinical document, or view it in the Vitals, X-Rays & Uploads tab.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {sidebarReceiptPreview && (
        <OfficialA5ReceiptModal
          receipt={sidebarReceiptPreview}
          patient={patient}
          plan={plans.find((p) => p.id === sidebarReceiptPreview.treatment_plan_id) || null}
          planCollections={collections.filter((c) => c.treatment_plan_id === sidebarReceiptPreview.treatment_plan_id)}
          doctor={doctorsMap[sidebarReceiptPreview.doctor_id] || null}
          branch={(branches || []).find((b) => b.id === sidebarReceiptPreview.branch_id) || activeBranch}
          settings={settings}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onClose={() => setSidebarReceiptPreview(null)}
        />
      )}
    </div>
  );
}
