import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import {
  useApp,
  generateClinicTimeSlots,
  getEffectiveCalendarBounds,
  getDoctorSlotBlockStatus,
  validateDoctorBookingRange,
  formatTime12h
} from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import SearchablePatientSelect from '../common/SearchablePatientSelect';
import {
  PhoneCall,
  Calendar,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  Search,
  X,
  ExternalLink
} from 'lucide-react';

export default function FollowUpsAndRecallView() {
  const {
    activeBranchId,
    isSuperAdmin,
    currentUser,
    settings,
    formatDate,
    formatCurrency,
    showToast
  } = useApp();

  const [followUps, setFollowUps] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [plans, setPlans] = useState([]);
  const [cohortFilter, setCohortFilter] = useState('ALL'); // 'ALL' | 'OVERDUE' | 'TODAY' | 'DENTAL' | 'ORTHO' | 'BOOKED'
  const [searchQuery, setSearchQuery] = useState('');

  // Call Outcome Log Modal
  const [editingFollowUp, setEditingFollowUp] = useState(null);
  const [callOutcome, setCallOutcome] = useState('CONFIRMED_COMING');
  const [receptionNotes, setReceptionNotes] = useState('');

  // Quick Book Next Sitting Appointment Modal
  const [bookingFollowUp, setBookingFollowUp] = useState(null);
  const [bookDate, setBookDate] = useState('');
  const [bookTime, setBookTime] = useState('10:00');
  const [bookDoctorId, setBookDoctorId] = useState('');

  // New Manual Follow-Up Modal
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newPatientId, setNewPatientId] = useState('');
  const [newDoctorId, setNewDoctorId] = useState('');
  const [newSpecialty, setNewSpecialty] = useState('DENTAL');
  const [newDueDate, setNewDueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newReason, setNewReason] = useState('');

  const effectiveBounds = getEffectiveCalendarBounds(settings, doctors);
  const timeSlots = generateClinicTimeSlots(
    effectiveBounds.openTime,
    effectiveBounds.closeTime,
    settings.slot_interval_mins || 30
  );

  const loadData = async () => {
    const [fups, pts, docs, tps] = await Promise.all([
      db.follow_ups.toArray(),
      db.patients.toArray(),
      db.doctors.toArray(),
      db.treatment_plans.toArray()
    ]);
    fups.sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));
    setFollowUps(fups);
    setPatients(pts);
    setDoctors(docs);
    setPlans(tps);
    if (docs.length > 0 && !newDoctorId) setNewDoctorId(docs[0].id);
  };

  useEffect(() => {
    loadData();
  }, [activeBranchId]);

  const patientsMap = useMemo(() => {
    const m = {};
    patients.forEach((p) => { m[p.id] = p; });
    return m;
  }, [patients]);

  const doctorsMap = useMemo(() => {
    const m = {};
    doctors.forEach((d) => { m[d.id] = d; });
    return m;
  }, [doctors]);

  const plansMap = useMemo(() => {
    const m = {};
    plans.forEach((p) => { m[p.id] = p; });
    return m;
  }, [plans]);

  const today = new Date().toISOString().split('T')[0];

  const filteredList = useMemo(() => {
    return followUps.filter((f) => {
      if (!isSuperAdmin && f.branch_id && f.branch_id !== activeBranchId) return false;
      const isOverdue = f.status !== 'BOOKED' && f.status !== 'COMPLETED' && f.due_date && f.due_date < today;
      if (cohortFilter === 'OVERDUE' && !isOverdue) return false;
      if (cohortFilter === 'TODAY' && f.due_date !== today) return false;
      if (cohortFilter === 'DENTAL' && f.specialty === 'ORTHO') return false;
      if (cohortFilter === 'ORTHO' && f.specialty !== 'ORTHO') return false;
      if (cohortFilter === 'BOOKED' && f.status !== 'BOOKED' && f.status !== 'COMPLETED') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pt = patientsMap[f.patient_id];
        const hay = `${pt?.full_name_en || ''} ${pt?.file_number || ''} ${pt?.phone || ''} ${f.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [followUps, cohortFilter, searchQuery, patientsMap, isSuperAdmin, activeBranchId, today]);

  const handleSaveCallOutcome = async (e) => {
    e.preventDefault();
    if (!editingFollowUp) return;
    const updated = {
      ...editingFollowUp,
      call_outcome: callOutcome,
      status: callOutcome === 'BOOKED_APPOINTMENT' ? 'BOOKED' : 'CALLED',
      reception_notes: receptionNotes.trim(),
      called_by: currentUser?.full_name || 'Reception',
      updated_at: new Date().toISOString()
    };
    await db.follow_ups.put(updated);
    await syncEngine.queueChange('follow_ups', updated.id, 'UPDATE', updated);
    setEditingFollowUp(null);
    await loadData();
    showToast('Follow-up call outcome saved!', 'success');
  };

  const handleBookSittingSlot = async (e) => {
    e.preventDefault();
    if (!bookingFollowUp || !bookDate || !bookTime || !bookDoctorId) return;

    const targetDoc = doctors.find((d) => d.id === bookDoctorId);
    const rangeStatus = validateDoctorBookingRange(targetDoc, bookDate, bookTime, 1, timeSlots, settings);
    if (rangeStatus.blocked) {
      showToast(rangeStatus.reason, 'error', 5000);
      return;
    }

    // Also prevent overlapping an existing confirmed appointment in that chair
    const sameDayAppts = await db.appointments.where('appointment_date').equals(bookDate).toArray();
    const isOccupied = sameDayAppts.some(
      (a) => a.doctor_id === bookDoctorId && a.status !== 'CANCELLED' && a.start_time === bookTime
    );
    if (isOccupied) {
      showToast('Selected slot is already booked for this doctor. Please choose another available shift slot.', 'error');
      return;
    }

    const apptId = `app-${Date.now()}`;
    const startIdx = timeSlots.indexOf(bookTime);
    const endTime = timeSlots[startIdx + 1] || '17:30';

    const newAppt = {
      id: apptId,
      patient_id: bookingFollowUp.patient_id,
      doctor_id: bookDoctorId,
      branch_id: bookingFollowUp.branch_id || activeBranchId,
      service_id: null,
      appointment_date: bookDate,
      start_time: bookTime,
      end_time: endTime,
      slot_count: 1,
      duration_mins: 30,
      status: 'CONFIRMED',
      chief_complaint: bookingFollowUp.reason,
      notes: `Booked from Follow-Up Queue by ${currentUser?.full_name || 'Staff'}`,
      estimated_fee: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await db.appointments.put(newAppt);
    await syncEngine.queueChange('appointments', apptId, 'INSERT', newAppt);

    if (bookingFollowUp.sitting_id) {
      await db.treatment_sittings.update(bookingFollowUp.sitting_id, {
        scheduled_date: bookDate,
        status: 'SCHEDULED',
        updated_at: new Date().toISOString()
      });
    }

    await db.follow_ups.update(bookingFollowUp.id, {
      status: 'BOOKED',
      call_outcome: 'BOOKED_APPOINTMENT',
      linked_appointment_id: apptId,
      updated_at: new Date().toISOString()
    });

    setBookingFollowUp(null);
    await loadData();
    showToast(`Next sitting booked on ${formatDate(bookDate)} at ${bookTime}!`, 'success');
  };

  const handleCreateManualFollowUp = async (e) => {
    e.preventDefault();
    if (!newPatientId || !newReason.trim()) return;
    const id = `fup-${Date.now()}`;
    const rec = {
      id,
      patient_id: newPatientId,
      case_file_id: null,
      treatment_plan_id: null,
      sitting_id: null,
      doctor_id: newDoctorId,
      branch_id: activeBranchId,
      specialty: newSpecialty,
      due_date: newDueDate,
      reason: newReason.trim(),
      status: 'PENDING',
      call_outcome: 'NOT_CALLED',
      doctor_notes: '',
      reception_notes: '',
      updated_at: new Date().toISOString()
    };
    await db.follow_ups.put(rec);
    await syncEngine.queueChange('follow_ups', id, 'INSERT', rec);
    setIsNewModalOpen(false);
    setNewReason('');
    await loadData();
    showToast('Follow-up reminder added to queue!', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Header & Cohort Filter Pills */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL', label: `All Follow-ups (${followUps.length})` },
            { id: 'OVERDUE', label: '⚠️ Overdue / Unbooked Sittings' },
            { id: 'TODAY', label: '📅 Due Today' },
            { id: 'DENTAL', label: '🦷 Dental / RCT Sittings' },
            { id: 'ORTHO', label: '😁 Ortho Braces Reviews' },
            { id: 'BOOKED', label: '✔ Booked / Resolved' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCohortFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                cohortFilter === tab.id
                  ? 'bg-[#0a2540] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient or phone..."
              className="pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
          <button
            onClick={() => setIsNewModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Recall</span>
          </button>
        </div>
      </div>

      {/* Follow-Ups Table / Cards */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead
              style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
              className="uppercase text-[11px] font-bold"
            >
              <tr>
                <th className="py-3 px-4">Patient & File</th>
                <th className="py-3 px-4">Specialty & Doctor</th>
                <th className="py-3 px-4">Approved Plan & Sitting Follow-Up</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Plan Balance</th>
                <th className="py-3 px-4">Call Outcome</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No follow-up records found in this cohort.
                  </td>
                </tr>
              ) : (
                filteredList.map((f) => {
                  const pt = patientsMap[f.patient_id];
                  const doc = doctorsMap[f.doctor_id];
                  const tp = f.treatment_plan_id ? plansMap[f.treatment_plan_id] : null;
                  const isOverdue = f.status !== 'BOOKED' && f.status !== 'COMPLETED' && f.due_date && f.due_date < today;
                  const cleanPhone = (pt?.phone || '').replace(/[^0-9]/g, '');
                  const waText = encodeURIComponent(
                    `Hello ${pt?.full_name_en || ''}, this is Al Rabeeh Dental & Orthodontic Center reminding you of your upcoming appointment: ${f.reason} on ${formatDate(f.due_date)}.`
                  );

                  return (
                    <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-slate-900 dark:text-white">{pt?.full_name_en || 'Patient'}</div>
                        <div className="text-[11px] text-slate-500">{pt?.file_number} • {pt?.phone}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          f.specialty === 'ORTHO'
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                            : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                        }`}>
                          {f.specialty || 'DENTAL'}
                        </span>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{doc?.name || '-'}</div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{f.reason}</div>
                        {f.doctor_notes && (
                          <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5">🩺 Dr: {f.doctor_notes}</div>
                        )}
                        {f.reception_notes && (
                          <div className="text-[11px] text-slate-500 mt-0.5">📞 Rec: {f.reception_notes}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg font-bold ${
                          isOverdue
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                        }`}>
                          {isOverdue ? '⚠️ ' : ''}{formatDate(f.due_date)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                        {tp ? formatCurrency(tp.balance_amount) : '-'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          f.status === 'BOOKED'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}>
                          {f.call_outcome?.replace(/_/g, ' ') || f.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          onClick={() => {
                            setEditingFollowUp(f);
                            setCallOutcome(f.call_outcome || 'CONFIRMED_COMING');
                            setReceptionNotes(f.reception_notes || '');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Log Call
                        </button>
                        {f.status !== 'BOOKED' && (
                          <button
                            onClick={() => {
                              setBookingFollowUp(f);
                              setBookDate(f.due_date >= today ? f.due_date : today);
                              setBookDoctorId(f.doctor_id || doctors[0]?.id || '');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer"
                          >
                            Book Slot
                          </button>
                        )}
                        {cleanPhone && (
                          <a
                            href={`https://wa.me/${cleanPhone}?text=${waText}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                          >
                            WA
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Call Outcome Modal */}
      {editingFollowUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Log Patient Recall Outcome</h3>
              <button onClick={() => setEditingFollowUp(null)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveCallOutcome} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Call Outcome</label>
                <select
                  value={callOutcome}
                  onChange={(e) => setCallOutcome(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <option value="CONFIRMED_COMING">Confirmed Coming</option>
                  <option value="BOOKED_APPOINTMENT">Appointment Slot Booked</option>
                  <option value="NO_ANSWER_1">No Answer 1</option>
                  <option value="NO_ANSWER_2">No Answer 2</option>
                  <option value="REMIND_LATER">Remind Later / Call Back</option>
                  <option value="WHATSAPP_SENT">WhatsApp Reminder Sent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Reception Follow-up Notes</label>
                <textarea
                  rows={3}
                  value={receptionNotes}
                  onChange={(e) => setReceptionNotes(e.target.value)}
                  placeholder="Patient feedback, preferred timing..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingFollowUp(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-600 text-white text-xs font-extrabold cursor-pointer">Save Call Log</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Book Sitting onto Calendar Modal */}
      {bookingFollowUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Schedule Next Sitting on Calendar</h3>
              <button onClick={() => setBookingFollowUp(null)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleBookSittingSlot} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Doctor</label>
                <select
                  value={bookDoctorId}
                  onChange={(e) => setBookDoctorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Date</label>
                  <input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Time Slot</label>
                  <select value={bookTime} onChange={(e) => setBookTime(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    {timeSlots.map((t) => {
                      const selDoc = doctors.find((d) => d.id === bookDoctorId);
                      const blk = getDoctorSlotBlockStatus(selDoc, bookDate, t, settings);
                      return (
                        <option key={t} value={t} disabled={blk.blocked}>
                          {t} ({formatTime12h(t)}) {blk.blocked ? `🔒 ${blk.shortLabel}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBookingFollowUp(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer">Confirm Chair Booking</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Recall Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">Create Patient Follow-Up Reminder</h3>
              <button onClick={() => setIsNewModalOpen(false)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateManualFollowUp} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Patient *</label>
                <SearchablePatientSelect patients={patients} selectedPatientId={newPatientId} onSelect={setNewPatientId} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Specialty</label>
                  <select value={newSpecialty} onChange={(e) => setNewSpecialty(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    <option value="DENTAL">Dental / RCT</option>
                    <option value="ORTHO">Orthodontics</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Recall Date</label>
                  <input type="date" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Follow-up Reason *</label>
                <input type="text" required value={newReason} onChange={(e) => setNewReason(e.target.value)} placeholder="e.g. RCT Sitting 3 Check / Ortho Wire Review" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsNewModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-600 text-white text-xs font-extrabold cursor-pointer">Save Follow-Up</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
