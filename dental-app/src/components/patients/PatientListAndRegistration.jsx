import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import confetti from 'canvas-confetti';
import {
  DepartmentBadge,
  GenderBadge,
  buildPatientDepartmentMap,
  resolvePersonGender
} from '../common/ClinicalIdentityBadges';
import VitalsAndAttachmentsManager from '../vitals/VitalsAndAttachmentsManager';
import PatientClinicalSidebar from '../common/PatientClinicalSidebar';
import SearchableCountrySelect, {
  SearchableNationalitySelect,
  resolveCountryValue,
  resolveNationalityValue
} from '../common/SearchableCountrySelect';
import SearchableMultiTagSelect from '../common/SearchableMultiTagSelect';
import {
  getAllergiesMasterList,
  getMedicalAlertsMasterList,
  getInsuranceCompaniesMasterList
} from '../../utils/clinicalMastersUtils';
import { 
  Users, 
  Search, 
  CreditCard, 
  Plus, 
  Phone, 
  Calendar, 
  Activity, 
  FileText, 
  AlertTriangle, 
  CheckCircle, 
  X, 
  Upload, 
  User, 
  Sparkles,
  ChevronRight,
  ShieldAlert,
  ExternalLink,
  Trash2,
  Lock,
  ShieldCheck,
  Edit3,
  ArrowLeft,
  Layers,
  Image as ImageIcon,
  Mail,
  MapPin,
  Building2,
  Briefcase,
  BadgePercent,
  Globe,
  MessageCircle,
  Stethoscope,
  Clock
} from 'lucide-react';

const INTAKE_TIME_SLOTS = (() => {
  const slots = [];
  for (let h = 7; h <= 21; h++) {
    for (let m = 0; m < 60; m += 15) {
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }
  }
  return slots;
})();

function formatIntakeTime12h(hhmm) {
  if (!hhmm) return '';
  const [hStr, mStr] = String(hhmm).split(':');
  const h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${ampm}`;
}

function getTodayIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function computeEndTimeHHMM(startTime, durationMins) {
  const [h, m] = String(startTime || '09:00').split(':').map(Number);
  const total = h * 60 + m + Number(durationMins || 30);
  const eh = Math.floor(total / 60) % 24;
  const em = total % 60;
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

export default function PatientListAndRegistration({
  isRegisterModalOpen,
  setIsRegisterModalOpen,
  selectedPatientFileId = null,
  onSelectPatientFile = null,
  onSelectPatient,
  returnTabLabel = null,
  onReturnBack = null
}) {
  const { 
    formatDate, 
    showToast, 
    triggerSmartCardRead, 
    lastScannedCard, 
    setLastScannedCard,
    activeBranchId,
    activeBranch,
    branches,
    currentUser,
    settings,
    updateSettings,
    generateBranchFileNumber,
    isSuperAdmin
  } = useApp();

  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [caseFiles, setCaseFiles] = useState([]);
  const [treatmentPlans, setTreatmentPlans] = useState([]);
  const [vitalsAll, setVitalsAll] = useState([]);
  const [attachmentsAll, setAttachmentsAll] = useState([]);
  const [internalOpenPatientId, setInternalOpenPatientId] = useState(selectedPatientFileId || null);
  const [patientFileTrigger, setPatientFileTrigger] = useState(null); // { type: 'UPLOAD' | 'VITALS', nonce }
  const [patientFileInitialSection, setPatientFileInitialSection] = useState('both');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGender, setFilterGender] = useState('ALL');
  const [filterDepartment, setFilterDepartment] = useState('ALL'); // 'ALL' | 'DENTAL' | 'ORTHO' | 'BOTH'
  const [filterBranch, setFilterBranch] = useState('ALL');
  const [isReadingCard, setIsReadingCard] = useState(false);

  useEffect(() => {
    setInternalOpenPatientId(selectedPatientFileId || null);
  }, [selectedPatientFileId]);

  const handleOpenPatientFileView = (patientId, initialSec = 'both', triggerType = null) => {
    setPatientFileInitialSection(initialSec);
    setInternalOpenPatientId(patientId);
    if (onSelectPatientFile) onSelectPatientFile(patientId);
    if (triggerType) {
      setPatientFileTrigger({ type: triggerType, nonce: Date.now() });
    }
  };

  const handleClosePatientFileView = () => {
    setInternalOpenPatientId(null);
    if (onSelectPatientFile) onSelectPatientFile(null);
  };

  // Super Admin Delete Patient State
  const [patientToDelete, setPatientToDelete] = useState(null);
  const [isDeletingPatient, setIsDeletingPatient] = useState(false);

  // Form State for Patient Registration
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [formHomeBranchId, setFormHomeBranchId] = useState(activeBranchId || 'branch-mnm');
  const [formFileNumber, setFormFileNumber] = useState('');
  const [formCpr, setFormCpr] = useState('');
  const [formCprExpiry, setFormCprExpiry] = useState('');
  const [formPassport, setFormPassport] = useState('');
  const [formNameEn, setFormNameEn] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formDob, setFormDob] = useState('');
  const [formGender, setFormGender] = useState('MALE');
  const [formNationality, setFormNationality] = useState('N/A');
  const [formCountry, setFormCountry] = useState('N/A');
  const [formBloodGroup, setFormBloodGroup] = useState('O+');
  const [formCompany, setFormCompany] = useState('');
  const [formOccupation, setFormOccupation] = useState('');
  const [formDiscountCard, setFormDiscountCard] = useState('NO'); // 'YES' | 'NO'
  const [formDiscountCardNo, setFormDiscountCardNo] = useState('');
  const insuranceMasterList = useMemo(
    () => getInsuranceCompaniesMasterList(settings),
    [settings]
  );

  const [formHasInsurance, setFormHasInsurance] = useState('NO'); // 'YES' | 'NO'
  const [formInsuranceCompany, setFormInsuranceCompany] = useState('');
  const [formInsurancePolicyNo, setFormInsurancePolicyNo] = useState('');
  const [formInsuranceCardNo, setFormInsuranceCardNo] = useState('');
  const [formInsurancePlanClass, setFormInsurancePlanClass] = useState('');
  const [formInsuranceExpiry, setFormInsuranceExpiry] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formEmergencyName, setFormEmergencyName] = useState('');
  const [formEmergencyPhone, setFormEmergencyPhone] = useState('');
  const [formAllergies, setFormAllergies] = useState('');
  const [formMedicalAlerts, setFormMedicalAlerts] = useState('');
  const [formPhoto, setFormPhoto] = useState('');
  const [formSource, setFormSource] = useState('MANUAL');

  // Intake Modal Tabs & Optional Doctor Appointment State (NOT Compulsory)
  const [registerModalTab, setRegisterModalTab] = useState('PATIENT'); // 'PATIENT' | 'APPOINTMENT'
  const [bookApptEnabled, setBookApptEnabled] = useState(false);
  const [apptDoctorId, setApptDoctorId] = useState('');
  const [apptDate, setApptDate] = useState(() => getTodayIsoLocal());
  const [apptStartTime, setApptStartTime] = useState('10:00');
  const [apptDurationMins, setApptDurationMins] = useState(30);
  const [apptServiceId, setApptServiceId] = useState('');
  const [apptChiefComplaint, setApptChiefComplaint] = useState('');
  const [apptNotes, setApptNotes] = useState('');

  // Load Patients + Bookings/Cases + Vitals/X-Rays to determine Specialty & File counts per Patient Card
  const loadPatients = async () => {
    const [list, apps, srvs, docs, cfs, tps, vits, atts] = await Promise.all([
      db.patients.reverse().toArray(),
      db.appointments.toArray(),
      db.services.toArray(),
      db.doctors.toArray(),
      db.case_files ? db.case_files.toArray() : Promise.resolve([]),
      db.treatment_plans ? db.treatment_plans.toArray() : Promise.resolve([]),
      db.vitals ? db.vitals.toArray() : Promise.resolve([]),
      db.attachments ? db.attachments.toArray() : Promise.resolve([])
    ]);
    setPatients(list);
    setAppointments(apps);
    setServices(srvs);
    setDoctors(docs);
    setCaseFiles(cfs);
    setTreatmentPlans(tps);
    setVitalsAll(vits);
    setAttachmentsAll(atts);
  };

  const vitalsCountMap = useMemo(() => {
    const map = {};
    vitalsAll.forEach((v) => {
      if (v.patient_id) map[v.patient_id] = (map[v.patient_id] || 0) + 1;
    });
    return map;
  }, [vitalsAll]);

  const attachmentsCountMap = useMemo(() => {
    const map = {};
    attachmentsAll.forEach((a) => {
      if (a.patient_id) map[a.patient_id] = (map[a.patient_id] || 0) + 1;
    });
    return map;
  }, [attachmentsAll]);

  const openPatientFile = useMemo(
    () => (internalOpenPatientId ? patients.find((p) => p.id === internalOpenPatientId) || null : null),
    [internalOpenPatientId, patients]
  );

  const patientDepartmentMap = useMemo(
    () =>
      buildPatientDepartmentMap({
        patients,
        appointments,
        services,
        doctors,
        caseFiles,
        treatmentPlans
      }),
    [patients, appointments, services, doctors, caseFiles, treatmentPlans]
  );

  useEffect(() => {
    loadPatients();
    const unsubPull = syncEngine.on('pullSuccess', () => loadPatients());
    const unsubSync = syncEngine.on('syncSuccess', () => loadPatients());
    return () => {
      unsubPull();
      unsubSync();
    };
  }, []);

  // Real-time CPR duplicate detector
  const duplicateCprPatient = useMemo(() => {
    if (!formCpr || !formCpr.trim()) return null;
    const clean = formCpr.trim().replace(/[\s-]+/g, '');
    if (clean.length < 3) return null;
    return patients.find(p => p.cpr_number && p.cpr_number.toString().trim().replace(/[\s-]+/g, '') === clean) || null;
  }, [formCpr, patients]);

  // Real-time CPR Card Expiry Detector
  const isCprExpired = useMemo(() => {
    if (!formCprExpiry || !formCprExpiry.trim()) return false;
    try {
      const today = new Date().toISOString().slice(0, 10);
      return formCprExpiry.trim() < today;
    } catch {
      return false;
    }
  }, [formCprExpiry]);

  // Update target branch when branch dropdown changes in form
  const handleBranchChangeInForm = (targetBranchId) => {
    setFormHomeBranchId(targetBranchId);
  };

  // Open modal & reset or fill
  const handleOpenRegisterModal = (initialData = null) => {
    const branchToUse = activeBranchId || 'branch-mnm';
    setFormHomeBranchId(branchToUse);

    if (initialData) {
      populateFormWithCardData(initialData);
    } else {
      resetForm(branchToUse);
    }
    setIsRegisterModalOpen(true);
  };

  const resetForm = (branchId = activeBranchId) => {
    setEditingPatientId(null);
    setFormHomeBranchId(branchId);
    setFormCpr('');
    setFormCprExpiry('');
    setFormPassport('');
    setFormNameEn('');
    setFormNameAr('');
    setFormPhone('');
    setFormWhatsapp('');
    setFormEmail('');
    setFormDob('');
    setFormGender('MALE');
    setFormNationality('N/A');
    setFormCountry('N/A');
    setFormBloodGroup('O+');
    setFormCompany('');
    setFormOccupation('');
    setFormDiscountCard('NO');
    setFormDiscountCardNo('');
    setFormHasInsurance('NO');
    setFormInsuranceCompany(insuranceMasterList[0] || '');
    setFormInsurancePolicyNo('');
    setFormInsuranceCardNo('');
    setFormInsurancePlanClass('');
    setFormInsuranceExpiry('');
    setFormAddress('');
    setFormEmergencyName('');
    setFormEmergencyPhone('');
    setFormAllergies('');
    setFormMedicalAlerts('');
    setFormPhoto('');
    setFormSource('MANUAL');
    setRegisterModalTab('PATIENT');
    setBookApptEnabled(false);
    setApptDoctorId('');
    setApptDate(getTodayIsoLocal());
    setApptStartTime('10:00');
    setApptDurationMins(30);
    setApptServiceId('');
    setApptChiefComplaint('');
    setApptNotes('');
  };

  // Open Edit Modal directly from patient directory card
  const handleOpenEditModal = (patient) => {
    if (!patient) return;
    setEditingPatientId(patient.id);
    setFormHomeBranchId(patient.home_branch_id || activeBranchId || 'branch-mnm');
    setFormCpr(patient.cpr_number || '');
    setFormCprExpiry(patient.cpr_expiry || '');
    setFormPassport(patient.passport_number || '');
    setFormNameEn(patient.full_name_en || '');
    setFormNameAr(patient.full_name_ar || '');
    setFormPhone(patient.phone || '');
    setFormWhatsapp(patient.whatsapp_number || '');
    setFormEmail(patient.email || '');
    setFormDob(patient.dob || '');
    setFormGender(patient.gender || 'MALE');
    setFormNationality(resolveNationalityValue(patient.nationality || 'N/A'));
    setFormCountry(resolveCountryValue(patient.country || 'N/A'));
    setFormBloodGroup(patient.blood_group || 'O+');
    setFormCompany(patient.company || '');
    setFormOccupation(patient.occupation || '');
    setFormDiscountCard(patient.has_discount_card === 'YES' || patient.has_discount_card === true ? 'YES' : 'NO');
    setFormDiscountCardNo(patient.discount_card_number || '');
    setFormHasInsurance(patient.has_insurance === 'YES' || patient.has_insurance === true ? 'YES' : 'NO');
    setFormInsuranceCompany(patient.insurance_company || insuranceMasterList[0] || '');
    setFormInsurancePolicyNo(patient.insurance_policy_number || '');
    setFormInsuranceCardNo(patient.insurance_card_number || '');
    setFormInsurancePlanClass(patient.insurance_plan_class || '');
    setFormInsuranceExpiry(patient.insurance_expiry_date || '');
    setFormAddress(patient.address || '');
    setFormEmergencyName(patient.emergency_contact_name || '');
    setFormEmergencyPhone(patient.emergency_contact_phone || '');
    setFormAllergies(patient.allergies || '');
    setFormMedicalAlerts(patient.medical_alerts || '');
    setFormPhoto(patient.photo_base64 || '');
    setFormSource(patient.source || 'MANUAL');
    setRegisterModalTab('PATIENT');
    setBookApptEnabled(false);
    setApptDoctorId('');
    setApptDate(getTodayIsoLocal());
    setApptStartTime('10:00');
    setApptDurationMins(30);
    setApptServiceId('');
    setApptChiefComplaint('');
    setApptNotes('');
    setIsRegisterModalOpen(true);
  };

  const populateFormWithCardData = (card) => {
    if (!card) return;
    const cleanCpr = card.cpr_number ? card.cpr_number.toString().trim().replace(/[\s-]+/g, '') : '';
    const expiry = card.card_expiry || card.cpr_expiry || '';
    const resolvedCardCountry = resolveCountryValue(card.country || card.nationality || '');

    // Check if patient with this CPR already exists in clinic database
    const existing = cleanCpr ? patients.find(p => p.cpr_number && p.cpr_number.toString().trim().replace(/[\s-]+/g, '') === cleanCpr) : null;

    if (existing) {
      // Existing patient record: Lock CPR & Names to preserve identity, populate other fields for user review/update
      setFormCpr(existing.cpr_number);
      setFormNameEn(existing.full_name_en);
      setFormNameAr(existing.full_name_ar || card.full_name_ar || '');
      setFormHomeBranchId(existing.home_branch_id || activeBranchId || 'branch-mnm');
      
      // Update other fields from scanned card if available, otherwise keep existing values
      setFormCprExpiry(expiry || existing.cpr_expiry || '');
      setFormPassport(card.passport_number || existing.passport_number || '');
      setFormDob(card.dob || existing.dob || '');
      setFormGender(card.gender || existing.gender || 'MALE');
      setFormNationality(resolveNationalityValue(card.nationality || existing.nationality || 'N/A'));
      setFormCountry(
        existing.country && existing.country !== 'N/A'
          ? resolveCountryValue(existing.country)
          : resolvedCardCountry
      );
      setFormBloodGroup(card.blood_group || existing.blood_group || 'O+');
      setFormAddress(card.address || existing.address || '');
      setFormPhone(card.phone || existing.phone || '');
      setFormWhatsapp(existing.whatsapp_number || '');
      setFormEmail(card.email || existing.email || '');
      setFormCompany(existing.company || '');
      setFormOccupation(existing.occupation || '');
      setFormDiscountCard(existing.has_discount_card === 'YES' || existing.has_discount_card === true ? 'YES' : 'NO');
      setFormDiscountCardNo(existing.discount_card_number || '');
      setFormHasInsurance(existing.has_insurance === 'YES' || existing.has_insurance === true ? 'YES' : 'NO');
      setFormInsuranceCompany(existing.insurance_company || insuranceMasterList[0] || '');
      setFormInsurancePolicyNo(existing.insurance_policy_number || '');
      setFormInsuranceCardNo(existing.insurance_card_number || '');
      setFormInsurancePlanClass(existing.insurance_plan_class || '');
      setFormInsuranceExpiry(existing.insurance_expiry_date || '');
      setFormPhoto(card.photo_base64 || existing.photo_base64 || '');
      setFormEmergencyName(existing.emergency_contact_name || '');
      setFormEmergencyPhone(existing.emergency_contact_phone || '');
      setFormAllergies(existing.allergies || '');
      setFormMedicalAlerts(existing.medical_alerts || '');
      setFormSource(card.source || 'CARD_READER');

      showToast(`ℹ️ Existing Record Found: "${existing.full_name_en}" (File: ${existing.file_number}). CPR & Names are locked — you can update other information.`, 'info', 7000);
    } else {
      // New Patient
      setFormCpr(cleanCpr);
      setFormCprExpiry(expiry);
      setFormPassport(card.passport_number || '');
      setFormNameEn(card.full_name_en || '');
      setFormNameAr(card.full_name_ar || '');
      setFormDob(card.dob || '');
      setFormGender(card.gender || 'MALE');
      setFormNationality(resolveNationalityValue(card.nationality || 'N/A'));
      setFormCountry(resolvedCardCountry);
      setFormBloodGroup(card.blood_group || 'O+');
      setFormCompany('');
      setFormOccupation('');
      setFormDiscountCard('NO');
      setFormDiscountCardNo('');
      setFormHasInsurance('NO');
      setFormInsuranceCompany(insuranceMasterList[0] || '');
      setFormInsurancePolicyNo('');
      setFormInsuranceCardNo('');
      setFormInsurancePlanClass('');
      setFormInsuranceExpiry('');
      setFormAddress(card.address || '');
      setFormPhoto(card.photo_base64 || '');
      setFormSource(card.source || 'CARD_READER');
      if (card.phone) {
        setFormPhone(card.phone);
        setFormWhatsapp(card.phone);
      } else {
        setFormWhatsapp('');
      }
      if (card.email) setFormEmail(card.email);
    }

    if (expiry) {
      const today = new Date().toISOString().slice(0, 10);
      if (expiry < today) {
        showToast(`⚠️ CPR Card is EXPIRED (Expiry Date: ${formatDate(expiry)})`, 'error', 7000);
      } else {
        showToast(`✅ CPR Card is VALID (Expiry Date: ${formatDate(expiry)})`, 'success', 5000);
      }
    }
  };

  // When a card was scanned globally, open the form with it
  useEffect(() => {
    if (lastScannedCard) {
      handleOpenRegisterModal(lastScannedCard);
      setLastScannedCard(null);
    }
  }, [lastScannedCard]);

  // Read Card directly inside the modal with Standard vs New Card support
  const handleScanCardInModal = async (isSim = false, preset = 0, cardType = 'standard') => {
    setIsReadingCard(true);
    try {
      if (isSim) {
        // User explicitly clicked the Simulator button
        const simCard = await triggerSmartCardRead(true, preset);
        populateFormWithCardData(simCard);
        showToast('Simulated CPR Card data loaded.', 'info');
        return;
      }

      if (cardType === 'new_bahrain') {
        showToast('Reading New Issue Bahrain Smart Card (Chip on Back)...', 'info', 3000);
      } else {
        showToast('Reading Smart Card from connected reader...', 'info', 3000);
      }

      const card = await triggerSmartCardRead(false, 0, cardType);
      if (!card || (!card.cpr_number && !card.full_name_en)) {
        throw new Error('No data detected on inserted card. Please check card insertion and orientation.');
      }

      populateFormWithCardData(card);
      showToast('Smart Card data extracted successfully!', 'success');
    } catch (err) {
      console.error('Smart card reader error:', err);
      // STOP and show Card Reading Error message - DO NOT fall back to simulator
      showToast(err.message || 'Card Reading Error: Unable to read smart card. Please ensure card is inserted properly.', 'error', 7000);
    } finally {
      setIsReadingCard(false);
    }
  };

  // Doctors available for the selected branch inside the Optional Appointment Tab
  const intakeBranchDoctors = useMemo(() => {
    const activeDocs = doctors.filter((d) => d.is_active !== false);
    const inBranch = activeDocs.filter((d) => !d.branch_id || d.branch_id === formHomeBranchId);
    return inBranch.length > 0 ? inBranch : activeDocs;
  }, [doctors, formHomeBranchId]);

  // Existing bookings for selected Doctor + Date (to show live availability & prevent double-booking)
  const selectedDoctorDayBookings = useMemo(() => {
    if (!apptDoctorId || !apptDate) return [];
    return appointments
      .filter(
        (a) =>
          a.doctor_id === apptDoctorId &&
          a.appointment_date === apptDate &&
          a.status !== 'CANCELLED'
      )
      .sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
  }, [appointments, apptDoctorId, apptDate]);

  const apptSlotCollision = useMemo(() => {
    if (!bookApptEnabled || !apptDoctorId || !apptDate || !apptStartTime) return null;
    const startIdx = INTAKE_TIME_SLOTS.indexOf(apptStartTime);
    if (startIdx < 0) return null;
    const slotCount = Math.max(1, Math.round(Number(apptDurationMins || 30) / 15));
    const endIdx = startIdx + slotCount;
    return (
      selectedDoctorDayBookings.find((app) => {
        const aStart = INTAKE_TIME_SLOTS.indexOf(app.start_time);
        if (aStart < 0) return false;
        const aEnd = aStart + (app.slot_count || Math.max(1, Math.round(Number(app.duration_mins || 30) / 15)));
        return Math.max(startIdx, aStart) < Math.min(endIdx, aEnd);
      }) || null
    );
  }, [bookApptEnabled, apptDoctorId, apptDate, apptStartTime, apptDurationMins, selectedDoctorDayBookings]);

  // Helper to create optional Doctor Appointment after Patient is registered/updated
  const createOptionalAppointmentForPatient = async (patientId, branchId) => {
    if (!bookApptEnabled) return null;
    const doc = doctors.find((d) => d.id === apptDoctorId);
    const srv = services.find((s) => s.id === apptServiceId);
    const slotCount = Math.max(1, Math.round(Number(apptDurationMins || 30) / 15));
    const endTime = computeEndTimeHHMM(apptStartTime, apptDurationMins);
    const bookedByName = currentUser?.full_name || currentUser?.username || 'Clinic Staff';

    const newAppointment = {
      id: `app-${Date.now()}`,
      patient_id: patientId,
      doctor_id: apptDoctorId,
      branch_id: branchId || activeBranchId,
      service_id: apptServiceId || null,
      appointment_date: apptDate,
      start_time: apptStartTime,
      end_time: endTime,
      slot_count: slotCount,
      duration_mins: Number(apptDurationMins || 30),
      status: 'CONFIRMED',
      booked_by_id: currentUser?.id || null,
      booked_by_name: bookedByName,
      booked_by_role: currentUser?.role || 'RECEPTIONIST',
      chief_complaint: apptChiefComplaint.trim() || (srv ? srv.name : 'Initial Consultation'),
      notes: apptNotes.trim(),
      estimated_fee: srv ? Number(srv.price || 0) : 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await db.appointments.add(newAppointment);
    await syncEngine.queueChange('appointments', newAppointment.id, 'INSERT', newAppointment);
    return { appointment: newAppointment, doctorName: doc?.name || 'Selected Doctor' };
  };

  // Save or Update Patient Record with CPR Protection (+ Optional Doctor Appointment)
  const handleSavePatient = async (e) => {
    e.preventDefault();
    if (!formNameEn || !formPhone) {
      setRegisterModalTab('PATIENT');
      showToast('Please fill in Patient Name and Mobile Number on the Patient Profile tab.', 'error');
      return;
    }

    if (bookApptEnabled) {
      if (!apptDoctorId) {
        setRegisterModalTab('APPOINTMENT');
        showToast('Please select a Doctor for the appointment (or turn OFF Optional Appointment Booking).', 'error');
        return;
      }
      if (!apptDate || !apptStartTime) {
        setRegisterModalTab('APPOINTMENT');
        showToast('Please select Appointment Date and Time.', 'error');
        return;
      }
      if (apptSlotCollision) {
        setRegisterModalTab('APPOINTMENT');
        showToast('Selected slot overlaps with an existing booking for this doctor. Please choose another time.', 'error');
        return;
      }
    }

    // UPDATE FLOW: If editing an existing patient or patient with this CPR already exists
    const targetExistingPatient = editingPatientId 
      ? patients.find(p => p.id === editingPatientId) 
      : duplicateCprPatient;

    if (targetExistingPatient) {
      const cleanCpr = formCpr && formCpr.trim() 
        ? formCpr.trim().replace(/[\s-]+/g, '') 
        : (targetExistingPatient.cpr_number || null);

      const updatedPatient = {
        ...targetExistingPatient,
        cpr_number: cleanCpr,
        cpr_expiry: formCprExpiry || null,
        full_name_en: formNameEn.trim(),
        full_name_ar: formNameAr ? formNameAr.trim() : (targetExistingPatient.full_name_ar || ''),
        passport_number: formPassport ? formPassport.trim() : null,
        phone: formPhone.trim(),
        whatsapp_number: formWhatsapp ? formWhatsapp.trim() : null,
        email: formEmail ? formEmail.trim() : null,
        dob: formDob || null,
        gender: formGender,
        nationality: formNationality && formNationality.trim() ? formNationality.trim() : 'N/A',
        country: formCountry && formCountry.trim() ? formCountry.trim() : 'N/A',
        blood_group: formBloodGroup,
        company: formCompany ? formCompany.trim() : null,
        occupation: formOccupation ? formOccupation.trim() : null,
        has_discount_card: formDiscountCard === 'YES' ? 'YES' : 'NO',
        discount_card_number: formDiscountCard === 'YES' && formDiscountCardNo ? formDiscountCardNo.trim() : null,
        has_insurance: formHasInsurance === 'YES' ? 'YES' : 'NO',
        insurance_company: formHasInsurance === 'YES' ? (formInsuranceCompany || '').trim() || null : null,
        insurance_policy_number: formHasInsurance === 'YES' ? (formInsurancePolicyNo || '').trim() || null : null,
        insurance_card_number: formHasInsurance === 'YES' ? (formInsuranceCardNo || '').trim() || null : null,
        insurance_plan_class: formHasInsurance === 'YES' ? (formInsurancePlanClass || '').trim() || null : null,
        insurance_expiry_date: formHasInsurance === 'YES' ? formInsuranceExpiry || null : null,
        address: formAddress ? formAddress.trim() : '',
        emergency_contact_name: formEmergencyName ? formEmergencyName.trim() : '',
        emergency_contact_phone: formEmergencyPhone ? formEmergencyPhone.trim() : '',
        photo_base64: formPhoto || targetExistingPatient.photo_base64 || null,
        allergies: formAllergies ? formAllergies.trim() : '',
        medical_alerts: formMedicalAlerts ? formMedicalAlerts.trim() : '',
        source: formSource || targetExistingPatient.source || 'CARD_READER',
        updated_at: new Date().toISOString()
      };

      await db.patients.put(updatedPatient);
      await syncEngine.queueChange('patients', targetExistingPatient.id, 'UPDATE', updatedPatient);

      const apptResult = await createOptionalAppointmentForPatient(
        targetExistingPatient.id,
        updatedPatient.home_branch_id || activeBranchId
      );

      confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
      showToast(
        apptResult
          ? `Patient "${updatedPatient.full_name_en}" (${targetExistingPatient.file_number}) updated & Appointment booked with ${apptResult.doctorName} on ${formatDate(apptResult.appointment.appointment_date)} at ${formatIntakeTime12h(apptResult.appointment.start_time)}!`
          : `Patient record "${updatedPatient.full_name_en}" (${targetExistingPatient.file_number}) updated successfully!`,
        'success',
        6000
      );
      setIsRegisterModalOpen(false);
      setEditingPatientId(null);
      setBookApptEnabled(false);
      setRegisterModalTab('PATIENT');
      loadPatients();
      return;
    }

    // REGISTRATION FLOW: Concurrency-Safe File Number Generation
    const targetBranch = formHomeBranchId || activeBranchId;
    let finalFileNumber = await generateBranchFileNumber(targetBranch);

    // Double check against db.patients to guarantee uniqueness even under high concurrent registrations
    const existingFile = await db.patients.where('file_number').equals(finalFileNumber).first();
    if (existingFile) {
      finalFileNumber = await generateBranchFileNumber(targetBranch);
    }

    const cleanCpr = formCpr && formCpr.trim() ? formCpr.trim().replace(/[\s-]+/g, '') : null;

    const newPatient = {
      id: `pat-${Date.now()}`,
      file_number: finalFileNumber,
      cpr_number: cleanCpr,
      cpr_expiry: formCprExpiry || null,
      passport_number: formPassport ? formPassport.trim() : null,
      full_name_en: formNameEn.trim(),
      full_name_ar: formNameAr ? formNameAr.trim() : null,
      phone: formPhone.trim(),
      whatsapp_number: formWhatsapp ? formWhatsapp.trim() : null,
      email: formEmail ? formEmail.trim() : null,
      dob: formDob || null,
      gender: formGender,
      nationality: formNationality && formNationality.trim() ? formNationality.trim() : 'N/A',
      country: formCountry && formCountry.trim() ? formCountry.trim() : 'N/A',
      blood_group: formBloodGroup,
      company: formCompany ? formCompany.trim() : null,
      occupation: formOccupation ? formOccupation.trim() : null,
      has_discount_card: formDiscountCard === 'YES' ? 'YES' : 'NO',
      discount_card_number: formDiscountCard === 'YES' && formDiscountCardNo ? formDiscountCardNo.trim() : null,
      has_insurance: formHasInsurance === 'YES' ? 'YES' : 'NO',
      insurance_company: formHasInsurance === 'YES' ? (formInsuranceCompany || '').trim() || null : null,
      insurance_policy_number: formHasInsurance === 'YES' ? (formInsurancePolicyNo || '').trim() || null : null,
      insurance_card_number: formHasInsurance === 'YES' ? (formInsuranceCardNo || '').trim() || null : null,
      insurance_plan_class: formHasInsurance === 'YES' ? (formInsurancePlanClass || '').trim() || null : null,
      insurance_expiry_date: formHasInsurance === 'YES' ? formInsuranceExpiry || null : null,
      address: formAddress,
      emergency_contact_name: formEmergencyName,
      emergency_contact_phone: formEmergencyPhone,
      photo_base64: formPhoto || null,
      allergies: formAllergies,
      medical_alerts: formMedicalAlerts,
      home_branch_id: targetBranch,
      created_at_branch_id: activeBranchId,
      source: formSource,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await db.patients.add(newPatient);
    await syncEngine.queueChange('patients', newPatient.id, 'INSERT', newPatient);

    const apptResult = await createOptionalAppointmentForPatient(newPatient.id, targetBranch);

    confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
    showToast(
      apptResult
        ? `Patient registered (File: ${finalFileNumber}) & Appointment booked with ${apptResult.doctorName} on ${formatDate(apptResult.appointment.appointment_date)} at ${formatIntakeTime12h(apptResult.appointment.start_time)}!`
        : `Patient registered successfully! Assigned File ID: ${finalFileNumber}`,
      'success',
      6000
    );
    setIsRegisterModalOpen(false);
    setBookApptEnabled(false);
    setRegisterModalTab('PATIENT');
    loadPatients();
  };

  // Super Admin Cascade Purge: Delete Patient and ALL associated history (Appointments, Vitals, Attachments)
  const handleConfirmDeletePatient = async () => {
    if (!patientToDelete || !isSuperAdmin) return;
    const targetId = patientToDelete.id;
    const targetName = patientToDelete.full_name_en;
    const targetFile = patientToDelete.file_number;

    setIsDeletingPatient(true);
    try {
      // 1. Delete all appointments of this patient
      const patientAppointments = await db.appointments.where('patient_id').equals(targetId).toArray();
      for (const appt of patientAppointments) {
        await db.appointments.delete(appt.id);
        await syncEngine.queueChange('appointments', appt.id, 'DELETE', { id: appt.id });
      }

      // 2. Delete all vitals records of this patient
      const patientVitals = await db.vitals.where('patient_id').equals(targetId).toArray();
      for (const v of patientVitals) {
        await db.vitals.delete(v.id);
        await syncEngine.queueChange('vitals', v.id, 'DELETE', { id: v.id });
      }

      // 3. Delete all attachments & X-Rays of this patient
      const patientAttachments = await db.attachments.where('patient_id').equals(targetId).toArray();
      for (const att of patientAttachments) {
        await db.attachments.delete(att.id);
        await syncEngine.queueChange('attachments', att.id, 'DELETE', { id: att.id });
      }

      // 4. Delete patient record
      await db.patients.delete(targetId);
      await syncEngine.queueChange('patients', targetId, 'DELETE', { id: targetId });

      showToast(`Super Admin Action: Patient "${targetName}" (${targetFile}) & all associated clinical records (appointments, vitals, attachments) have been permanently purged.`, 'info', 6000);
      setPatientToDelete(null);
      loadPatients();
    } catch (err) {
      console.error('Failed to purge patient records:', err);
      showToast('Error deleting patient records: ' + err.message, 'error');
    } finally {
      setIsDeletingPatient(false);
    }
  };

  // Handle Photo Upload
  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        showToast('Photo size must be less than 10MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormPhoto(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Filter Patients Globally or by Branch / Gender / Department
  const filteredPatients = patients.filter(p => {
    const matchGender = filterGender === 'ALL' || resolvePersonGender(p) === filterGender;
    if (!matchGender) return false;

    if (filterDepartment !== 'ALL') {
      const pDept = patientDepartmentMap[p.id] || 'NONE';
      if (filterDepartment === 'DENTAL' && pDept !== 'DENTAL' && pDept !== 'BOTH') return false;
      if (filterDepartment === 'ORTHO' && pDept !== 'ORTHO' && pDept !== 'BOTH') return false;
      if (filterDepartment === 'BOTH' && pDept !== 'BOTH') return false;
    }

    const matchBranch = filterBranch === 'ALL' || p.home_branch_id === filterBranch;
    if (!matchBranch) return false;

    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (p.full_name_en && p.full_name_en.toLowerCase().includes(q)) ||
      (p.full_name_ar && p.full_name_ar.includes(q)) ||
      (p.cpr_number && p.cpr_number.includes(q)) ||
      (p.passport_number && p.passport_number.toLowerCase().includes(q)) ||
      (p.phone && p.phone.includes(q)) ||
      (p.whatsapp_number && p.whatsapp_number.includes(q)) ||
      (p.file_number && p.file_number.toLowerCase().includes(q)) ||
      (p.nationality && p.nationality.toLowerCase().includes(q)) ||
      (p.country && p.country.toLowerCase().includes(q)) ||
      (p.company && p.company.toLowerCase().includes(q)) ||
      (p.occupation && p.occupation.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      {openPatientFile ? (
        /* =====================================================================
           DEDICATED PATIENT FILE VIEW (VITALS, X-RAYS, UPLOADS & DEMOGRAPHICS)
           ===================================================================== */
        <div className="space-y-4">
          {/* Top Patient File Navigation & Quick Action Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {onReturnBack && returnTabLabel && (
                <button
                  type="button"
                  onClick={onReturnBack}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1C8DCD] hover:bg-[#1676ad] text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to {returnTabLabel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleClosePatientFileView}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to All Patients</span>
              </button>
              <span className="px-2.5 py-1 rounded-lg text-xs font-black uppercase bg-[#1C8DCD]/10 text-[#1C8DCD] dark:bg-[#1C8DCD]/20 dark:text-sky-300 border border-[#1C8DCD]/25">
                Patient File • {openPatientFile.file_number}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPatientFileInitialSection('vitals');
                  setPatientFileTrigger({ type: 'VITALS', nonce: Date.now() });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>+ Log Vitals</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPatientFileInitialSection('attachments');
                  setPatientFileTrigger({ type: 'UPLOAD', nonce: Date.now() });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>+ Upload X-Ray / File</span>
              </button>
              {onSelectPatient && (
                <button
                  type="button"
                  onClick={() => onSelectPatient(openPatientFile.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Open Dental / Ortho Case File</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenEditModal(openPatientFile)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold border border-slate-200 dark:border-slate-700 transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Edit Demographics</span>
              </button>
            </div>
          </div>

          {/* 2-Column Single-Patient Layout: Left = Next Appt + Last Visit Timeline + Payments + Attachments | Right = Profile + Vitals & X-Rays */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-3 space-y-3.5">
              <PatientClinicalSidebar
                patient={openPatientFile}
                refreshKey={attachmentsAll.length + vitalsAll.length}
                onUploadClick={() => {
                  setPatientFileInitialSection('attachments');
                  setPatientFileTrigger({ type: 'UPLOAD', nonce: Date.now() });
                }}
              />
            </div>

            <div className="lg:col-span-9 space-y-4">
              {/* Patient Clinical Profile & Medical Alerts Banner */}
              {(() => {
                const pBranch = branches.find((b) => b.id === openPatientFile.home_branch_id);
                const pDept = patientDepartmentMap[openPatientFile.id] || 'NONE';
                const pGender = resolvePersonGender(openPatientFile);
                const pCases = caseFiles.filter((c) => c.patient_id === openPatientFile.id);
                const pApps = appointments.filter((a) => a.patient_id === openPatientFile.id && a.status !== 'CANCELLED');

                return (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <img
                          src={openPatientFile.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80'}
                          alt={openPatientFile.full_name_en}
                          className="w-20 h-20 rounded-2xl object-cover border-2 border-slate-200 dark:border-slate-700 shadow-xs shrink-0"
                        />
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                              {openPatientFile.full_name_en}
                            </h2>
                            {openPatientFile.full_name_ar && (
                              <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                                ({openPatientFile.full_name_ar})
                              </span>
                            )}
                            <DepartmentBadge department={pDept} size="sm" showNone={true} />
                            <GenderBadge gender={pGender} size="sm" />
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1 font-bold">
                              <CreditCard className="w-3.5 h-3.5 text-[#1C8DCD]" />
                              CPR: {openPatientFile.cpr_number || 'N/A'}
                            </span>
                            {openPatientFile.passport_number && (
                              <span className="inline-flex items-center gap-1 font-bold">
                                <FileText className="w-3.5 h-3.5 text-indigo-500" />
                                Passport: {openPatientFile.passport_number}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 font-bold">
                              <Phone className="w-3.5 h-3.5 text-emerald-500" />
                              {openPatientFile.phone || 'N/A'}
                            </span>
                            {openPatientFile.whatsapp_number && (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                                WA: {openPatientFile.whatsapp_number}
                              </span>
                            )}
                            {openPatientFile.email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3.5 h-3.5 text-slate-400" />
                                {openPatientFile.email}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-orange-500" />
                              {pBranch?.name?.replace('Al Rabeesh ', '').replace('Al Rabeeh ', '') || 'Manama'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
                            <span className="px-2.5 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-extrabold border border-rose-200 dark:border-rose-800">
                              Blood Group: {openPatientFile.blood_group || 'O+'}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                              DOB: {openPatientFile.dob ? formatDate(openPatientFile.dob) : 'N/A'} • {openPatientFile.nationality || 'N/A'}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1">
                              <Globe className="w-3 h-3" />
                              Country: {openPatientFile.country || 'N/A'}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-lg font-extrabold border inline-flex items-center gap-1 ${
                                openPatientFile.has_discount_card === 'YES' || openPatientFile.has_discount_card === true
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <BadgePercent className="w-3 h-3" />
                              Discount Card: {openPatientFile.has_discount_card === 'YES' || openPatientFile.has_discount_card === true ? 'YES' : 'NO'}
                              {openPatientFile.has_discount_card === 'YES' && openPatientFile.discount_card_number
                                ? ` (${openPatientFile.discount_card_number})`
                                : ''}
                            </span>
                            {(openPatientFile.has_insurance === 'YES' || openPatientFile.has_insurance === true) && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 font-extrabold border border-purple-200 dark:border-purple-800 inline-flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3 text-purple-600" />
                                Insured: {openPatientFile.insurance_company || 'Yes'}
                                {openPatientFile.insurance_policy_number ? ` • Pol: ${openPatientFile.insurance_policy_number}` : ''}
                                {openPatientFile.insurance_plan_class ? ` (${openPatientFile.insurance_plan_class})` : ''}
                              </span>
                            )}
                            {(openPatientFile.company || openPatientFile.occupation) && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1">
                                <Building2 className="w-3 h-3" />
                                {[openPatientFile.occupation, openPatientFile.company].filter(Boolean).join(' @ ')}
                              </span>
                            )}
                            <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-bold border border-sky-200 dark:border-sky-800">
                              {pCases.length} Case File(s) • {pApps.length} Booking(s)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {(openPatientFile.allergies || openPatientFile.medical_alerts) && (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          {openPatientFile.allergies && (
                            <p><strong>Allergies:</strong> {openPatientFile.allergies}</p>
                          )}
                          {openPatientFile.medical_alerts && (
                            <p><strong>Medical Alerts:</strong> {openPatientFile.medical_alerts}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Embedded Vitals, X-Rays & Document Uploads Manager */}
              <VitalsAndAttachmentsManager
                activePatientId={openPatientFile.id}
                embeddedMode={true}
                initialSection={patientFileInitialSection}
                externalTrigger={patientFileTrigger}
                onRecordActivity={() => loadPatients()}
              />
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Search Bar & Action Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-4">
        
        {/* Fast Global Multi-Field Search */}
        <div className="relative flex-1 w-full max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Global Search across ALL branches by CPR, Mobile, Name (Ar/En), File No..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Branch Filter, Gender Filter & Actions */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
          
          {/* Branch Filter Selector */}
          <select
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">🌐 All Branches ({patients.length})</option>
            {branches.map(b => (
              <option key={b.id} value={b.id}>
                📍 {b.name.replace('Al Rabeesh ', '')} ({patients.filter(p => p.home_branch_id === b.id).length})
              </option>
            ))}
          </select>

          {/* Department Filter (Dental / Ortho / Both) */}
          <select
            value={filterDepartment}
            onChange={(e) => setFilterDepartment(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">🦷 All Specialties</option>
            <option value="DENTAL">🦷 Dental Patients</option>
            <option value="ORTHO">😁 Ortho Patients</option>
            <option value="BOTH">🦷+😁 Both (Dental & Ortho)</option>
          </select>

          {/* Gender Filter */}
          <select
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Genders</option>
            <option value="MALE">♂ Male</option>
            <option value="FEMALE">♀ Female</option>
          </select>

          <button
            onClick={() => handleOpenRegisterModal()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-blue-500/20 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Patient Registration</span>
          </button>
        </div>

      </div>

      {/* Patients Grid / Directory - Exactly 4 Cards in One Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-4 gap-3.5">
        {filteredPatients.map((patient) => {
          const patientBranch = branches.find(b => b.id === patient.home_branch_id);
          const patientDept = patientDepartmentMap[patient.id] || 'NONE';
          const patientGender = resolvePersonGender(patient);
          const pVitalsCount = vitalsCountMap[patient.id] || 0;
          const pAttachCount = attachmentsCountMap[patient.id] || 0;

          return (
            <div
              key={patient.id}
              onClick={() => handleOpenPatientFileView(patient.id, 'both')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-blue-400 dark:hover:border-blue-600 cursor-pointer transition-all flex flex-col justify-between group"
            >
              <div>
                {/* Header: Photo, Name, CPR, File Number, Specialty (Dental/Ortho/Both) & Gender (Male/Female) */}
                <div className="flex items-start gap-3.5 mb-2.5">
                  <img
                    src={patient.photo_base64 || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80'}
                    alt={patient.full_name_en}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-slate-100 dark:border-slate-800 shadow-xs shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-2 py-0.5 text-[11px] font-black tracking-wider uppercase bg-blue-100 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200 rounded-lg border border-blue-300 dark:border-blue-700 shadow-xs">
                        {patient.file_number}
                      </span>
                      {patient.source === 'CARD_READER' && (
                        <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                          <CheckCircle className="w-2.5 h-2.5" /> CPR
                        </span>
                      )}
                    </div>

                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate mt-1">
                      {patient.full_name_en}
                    </h3>
                    {patient.full_name_ar && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-arabic truncate">
                        {patient.full_name_ar}
                      </p>
                    )}

                    {/* Home Branch Chip */}
                    <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <div 
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: patientBranch?.color || '#3B82F6' }}
                      />
                      <span className="truncate">{patientBranch?.name?.replace('Al Rabeesh ', '').replace('Al Rabeeh ', '') || 'Manama'}</span>
                    </div>
                  </div>
                </div>

                {/* Patient Specialty, Gender & Vitals/X-Rays Summary Strip */}
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <DepartmentBadge department={patientDept} size="sm" showNone={true} />
                  <GenderBadge gender={patientGender} size="sm" />
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                    <ImageIcon className="w-2.5 h-2.5" />
                    <span>{pAttachCount} X-Rays</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                    <Activity className="w-2.5 h-2.5" />
                    <span>{pVitalsCount} Vitals</span>
                  </span>
                </div>

                {/* Details Badges */}
                <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100 dark:border-slate-800 my-2">
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">CPR & Expiry</span>
                    <div className="flex flex-col gap-1 mt-0.5">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {patient.cpr_number || 'N/A'}
                      </span>
                      {patient.cpr_expiry ? (
                        patient.cpr_expiry < new Date().toISOString().slice(0, 10) ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-800 px-2 py-0.5 rounded-md shadow-2xs w-fit">
                            <AlertTriangle className="w-3 h-3 shrink-0 text-rose-600 dark:text-rose-400" />
                            <span>EXPIRED: {formatDate(patient.cpr_expiry)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-md shadow-2xs w-fit">
                            <CheckCircle className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span>VALID: {formatDate(patient.cpr_expiry)}</span>
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] text-slate-400">No Expiry Date</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Mobile Phone</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {patient.phone}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Country & DOB</span>
                    <span className="text-slate-600 dark:text-slate-300 font-semibold">
                      {patient.country || 'N/A'} {patient.dob ? `• ${formatDate(patient.dob)}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Blood / Discount</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        {patient.blood_group || 'O+'}
                      </span>
                      {(patient.has_discount_card === 'YES' || patient.has_discount_card === true) && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[9px] font-black uppercase">
                          Discount Card
                        </span>
                      )}
                      {(patient.has_insurance === 'YES' || patient.has_insurance === true) && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 text-[9px] font-black uppercase">
                          Insured
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {(patient.passport_number || patient.company || patient.occupation || patient.whatsapp_number) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 mb-2">
                    {patient.passport_number && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono font-bold">
                        PP: {patient.passport_number}
                      </span>
                    )}
                    {patient.whatsapp_number && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                        WA: {patient.whatsapp_number}
                      </span>
                    )}
                    {(patient.occupation || patient.company) && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold truncate max-w-full">
                        {[patient.occupation, patient.company].filter(Boolean).join(' • ')}
                      </span>
                    )}
                  </div>
                )}

                {/* Medical Alerts / Allergies Alert */}
                {(patient.allergies || patient.medical_alerts) && (
                  <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5 my-2">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span className="truncate">
                      {patient.allergies ? `Allergy: ${patient.allergies}` : patient.medical_alerts}
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Actions */}
              <div className="pt-3 flex items-center justify-between gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 border-t border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-1 truncate font-bold">
                  <Activity className="w-3.5 h-3.5 shrink-0 text-[#1C8DCD]" />
                  <span className="truncate">Vitals & X-Rays</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </span>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {onSelectPatient && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectPatient(patient.id);
                      }}
                      className="px-2 py-1 rounded-xl bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/60 dark:hover:bg-orange-900/60 text-orange-700 dark:text-orange-300 font-bold flex items-center gap-1 text-[10px] transition cursor-pointer border border-orange-200 dark:border-orange-800"
                      title="Open Dental / Ortho Case File & Sittings"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Cases</span>
                    </button>
                  )}

                  {/* Edit Patient Details Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditModal(patient);
                    }}
                    className="px-2 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold flex items-center gap-1 text-[10px] transition cursor-pointer shadow-2xs border border-blue-200 dark:border-blue-800"
                    title="Edit Patient Information (Card Expiry, Mobile, Address, Medical Alerts, etc.)"
                  >
                    <Edit3 className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    <span>Edit</span>
                  </button>

                  {/* Super Admin Only: Delete Patient Button */}
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPatientToDelete(patient);
                      }}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer shrink-0"
                      title="Super Admin Only: Delete Patient & Purge All Records"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500 hover:text-rose-600" />
                    </button>
                  )}
                </div>
              </div>

            </div>
          );
        })}

        {filteredPatients.length === 0 && (
          <div className="col-span-full p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
            <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-base text-slate-800 dark:text-slate-200">No patients found</h3>
            <p className="text-xs text-slate-500 mt-1">Try adjusting your search criteria or register a new patient.</p>
          </div>
        )}
      </div>
        </>
      )}

      {/* PATIENT REGISTRATION MODAL */}
      {isRegisterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[94vh] overflow-y-auto">
            
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-4">
              
              {/* Left: Icon, Title, Subtitle, and Registering Branch Selector right below the Title */}
              <div className="flex items-start gap-3.5">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 shadow-xs ${
                  duplicateCprPatient
                    ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'
                    : 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400'
                }`}>
                  {duplicateCprPatient ? <ShieldCheck className="w-6 h-6" /> : <Users className="w-6 h-6" />}
                </div>
                <div className="space-y-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-xl text-slate-900 dark:text-white">
                        {duplicateCprPatient ? 'Update Existing Patient File' : 'Patient Registration & CPR Intake'}
                      </h3>
                      {duplicateCprPatient && (
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 font-extrabold uppercase tracking-wider flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Update Mode (CPR & Names Protected)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {duplicateCprPatient
                        ? `Updating details for "${duplicateCprPatient.full_name_en}" (File: ${duplicateCprPatient.file_number})`
                        : 'Register new customer file and synchronize with clinic records'}
                    </p>
                  </div>

                  {/* Registering Branch - Positioned directly below the Title */}
                  <div className="flex items-center gap-2 pt-0.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Registering Branch:
                    </span>
                    <select
                      value={formHomeBranchId}
                      disabled={!!duplicateCprPatient}
                      onChange={(e) => handleBranchChangeInForm(e.target.value)}
                      className={`text-xs font-bold py-1 px-3 rounded-xl border transition shadow-2xs ${
                        duplicateCprPatient
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700 cursor-not-allowed'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 cursor-pointer focus:ring-2 focus:ring-blue-500'
                      }`}
                    >
                      {branches.map(b => (
                        <option key={b.id} value={b.id}>
                          📍 {b.name.replace('Al Rabeesh ', '')} ({b.prefix})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Right: Auto-Assigned File ID Badge & Close Button */}
              <div className="flex items-center gap-3 self-end sm:self-center">
                <div className="flex flex-col sm:items-end">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                    {duplicateCprPatient ? 'Existing File ID' : 'Patient File ID'}
                  </span>
                  <div className={`text-xs sm:text-sm font-extrabold tracking-wide px-3.5 py-1.5 rounded-2xl border-2 shadow-2xs flex items-center gap-2 ${
                    duplicateCprPatient
                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700'
                      : 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/70 border-dashed border-blue-300 dark:border-blue-700'
                  }`}>
                    <FileText className="w-4 h-4 shrink-0" />
                    {duplicateCprPatient ? (
                      <div className="flex flex-col text-left">
                        <span className="font-extrabold leading-tight whitespace-nowrap">{duplicateCprPatient.file_number}</span>
                        <span className="text-[10px] font-bold opacity-85 leading-tight whitespace-nowrap">(Registered Record)</span>
                      </div>
                    ) : (
                      <span>
                        {`${(branches.find(b => b.id === formHomeBranchId) || activeBranch)?.prefix || 'ARB-MNM'} • Auto-Generated on Save`}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="p-2.5 rounded-2xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

            </div>

            {/* MODAL TABS: 1. PATIENT PROFILE & CPR INTAKE | 2. BOOK APPOINTMENT (OPTIONAL) */}
            <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRegisterModalTab('PATIENT')}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer ${
                    registerModalTab === 'PATIENT'
                      ? 'bg-[#0a2540] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>1. Patient Profile &amp; CPR Intake</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterModalTab('APPOINTMENT')}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer ${
                    registerModalTab === 'APPOINTMENT'
                      ? 'bg-[#1C8DCD] text-white shadow-xs'
                      : bookApptEnabled
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>2. Book Doctor Appointment</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                      bookApptEnabled
                        ? 'bg-emerald-500 text-white'
                        : registerModalTab === 'APPOINTMENT'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {bookApptEnabled ? 'Enabled' : 'Optional'}
                  </span>
                </button>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-2 hidden sm:inline">
                {bookApptEnabled
                  ? '✔ Appointment will be booked automatically on Save'
                  : 'Appointment booking is optional — you can save patient directly'}
              </span>
            </div>

            {/* Smart Card Quick-Autofill Banner (Shown on Tab 1) */}
            {registerModalTab === 'PATIENT' && (
            <div className="mb-4 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border border-blue-200 dark:border-blue-900 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3 shrink min-w-0">
                <CreditCard className="w-7 h-7 sm:w-8 sm:h-8 text-blue-600 dark:text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    Instant Smart Card Intake
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate sm:whitespace-normal">
                    Insert CPR Card into reader and click scan to autofill all personal info & photo.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-nowrap">
                <button
                  type="button"
                  onClick={() => handleScanCardInModal(false, 0, 'standard')}
                  disabled={isReadingCard}
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  title="Scan Standard CPR Card (chip on front)"
                >
                  <CreditCard className={`w-3.5 h-3.5 ${isReadingCard ? 'animate-spin' : ''}`} />
                  <span>{isReadingCard ? 'Reading...' : 'Scan Standard CPR'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleScanCardInModal(false, 0, 'new_bahrain')}
                  disabled={isReadingCard}
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  title="Scan New Issue Bahrain Smart Card (chip on back side)"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Scan New Card (Back Chip)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleScanCardInModal(true, 0)}
                  className="px-2.5 py-1.5 sm:py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                  title="Test using simulated card"
                >
                  Simulator
                </button>
              </div>
            </div>
            )}

            <form onSubmit={handleSavePatient} className="space-y-4">
              
              {/* TAB 1: PATIENT PROFILE & CPR INTAKE FIELDS */}
              <div className={registerModalTab === 'PATIENT' ? 'space-y-4' : 'hidden'}>
              {/* Photo & Names Row */}
              <div className="flex flex-col sm:flex-row items-start gap-4">
                {/* Photo */}
                <div className="flex flex-col items-center gap-2">
                  <div className="relative w-24 h-24 rounded-2xl overflow-hidden border-2 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    {formPhoto ? (
                      <img src={formPhoto} alt="Patient" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-slate-400" />
                    )}
                  </div>
                  <label className="cursor-pointer text-[11px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
                    <span>Change Photo</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>

                {/* Names */}
                <div className="flex-1 w-full space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Full Name (English) *
                      </label>
                      {duplicateCprPatient && (
                        <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800 flex items-center gap-1 shadow-2xs">
                          <Lock className="w-2.5 h-2.5" /> Non-Editable (Registered Record)
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      readOnly={!!duplicateCprPatient}
                      value={formNameEn}
                      onChange={(e) => setFormNameEn(e.target.value)}
                      placeholder="e.g. Mohammed Ali Al-Mahmood"
                      className={`w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition ${
                        duplicateCprPatient
                          ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-not-allowed select-none font-bold'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium'
                      }`}
                      title={duplicateCprPatient ? 'Patient Name is non-editable for existing registered record' : ''}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Full Name (Arabic)
                      </label>
                      {duplicateCprPatient && (
                        <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800 flex items-center gap-1 shadow-2xs">
                          <Lock className="w-2.5 h-2.5" /> Non-Editable
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      readOnly={!!duplicateCprPatient}
                      value={formNameAr}
                      onChange={(e) => setFormNameAr(e.target.value)}
                      placeholder="e.g. محمد علي آل محمود"
                      dir="rtl"
                      className={`w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition font-arabic ${
                        duplicateCprPatient
                          ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-not-allowed select-none font-bold'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
                      }`}
                      title={duplicateCprPatient ? 'Patient Name is non-editable for existing registered record' : ''}
                    />
                  </div>
                </div>
              </div>

              {/* CPR, CPR Expiry & Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      CPR / National ID
                    </label>
                    {duplicateCprPatient && (
                      <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800 flex items-center gap-1 shadow-2xs">
                        <Lock className="w-2.5 h-2.5" /> Locked
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    readOnly={!!duplicateCprPatient}
                    value={formCpr}
                    onChange={(e) => setFormCpr(e.target.value)}
                    placeholder="e.g. 920512348"
                    className={`w-full px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                      duplicateCprPatient
                        ? 'bg-amber-50/50 dark:bg-amber-950/30 border-2 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 cursor-not-allowed select-none'
                        : isCprExpired
                        ? 'bg-rose-50 dark:bg-rose-950/30 border-2 border-rose-400 text-rose-900 dark:text-rose-100'
                        : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
                    }`}
                    title={duplicateCprPatient ? 'CPR Number is locked to protect file identification' : ''}
                  />
                  {duplicateCprPatient && (
                    <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] leading-tight flex items-start gap-2.5 shadow-xs">
                      <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                          Existing Patient File
                        </div>
                        <div className="mt-1">
                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100 font-mono font-bold text-xs tracking-wider border border-amber-300 dark:border-amber-700 whitespace-nowrap shadow-2xs">
                            {duplicateCprPatient.file_number}
                          </span>
                        </div>
                        <p className="mt-1.5 text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                          CPR and Names are locked. You can modify card expiry, phone, address, nationality, photo & clinical alerts below, then click Update.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* CPR Card Expiry Date & Expired Badge */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Card Expiry Date
                    </label>
                    {formCprExpiry && isCprExpired && (
                      <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-1 animate-pulse">
                        <AlertTriangle className="w-3 h-3 text-rose-500" /> EXPIRED
                      </span>
                    )}
                    {formCprExpiry && !isCprExpired && (
                      <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                        <CheckCircle className="w-3 h-3 text-emerald-500" /> VALID
                      </span>
                    )}
                  </div>
                  <input
                    type="date"
                    value={formCprExpiry}
                    onChange={(e) => setFormCprExpiry(e.target.value)}
                    className={`w-full px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                      isCprExpired
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500 text-rose-900 dark:text-rose-200 ring-2 ring-rose-500/20'
                        : formCprExpiry
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/20'
                        : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
                    }`}
                  />
                  {formCprExpiry && isCprExpired && (
                    <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-rose-100 dark:bg-rose-950 border border-rose-300 dark:border-rose-900 flex items-center justify-between text-[11px] font-extrabold text-rose-700 dark:text-rose-300 shadow-2xs">
                      <span className="flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" /> Card EXPIRED on:</span>
                      <span className="font-mono">{formatDate(formCprExpiry)}</span>
                    </div>
                  )}
                  {formCprExpiry && !isCprExpired && (
                    <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-900 flex items-center justify-between text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 shadow-2xs">
                      <span className="flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Card VALID until:</span>
                      <span className="font-mono">{formatDate(formCprExpiry)}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="e.g. +973 3988 7766"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="e.g. patient@example.com"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
                  />
                </div>
              </div>

              {/* Passport Number, WhatsApp Number, Country (Select2) & Discount Card (Yes/No) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Passport Number
                  </label>
                  <input
                    type="text"
                    value={formPassport}
                    onChange={(e) => setFormPassport(e.target.value)}
                    placeholder="e.g. BH8492019"
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      WhatsApp Number
                    </label>
                    {formPhone && formWhatsapp !== formPhone && (
                      <button
                        type="button"
                        onClick={() => setFormWhatsapp(formPhone)}
                        className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Same as Mobile
                      </button>
                    )}
                  </div>
                  <input
                    type="tel"
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(e.target.value)}
                    placeholder="e.g. +973 3988 7766"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Country
                  </label>
                  <SearchableCountrySelect
                    value={formCountry}
                    onChange={setFormCountry}
                    placeholder="Select Country (or N/A)..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Discount Card (Yes / No)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormDiscountCard('YES')}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        formDiscountCard === 'YES'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormDiscountCard('NO');
                        setFormDiscountCardNo('');
                      }}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        formDiscountCard !== 'YES'
                          ? 'bg-slate-700 text-white border-slate-700 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
              </div>

              {/* Company, Occupation / Position (+ Optional Discount Card # when Discount Card = Yes) */}
              <div className={`grid grid-cols-1 ${formDiscountCard === 'YES' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Company
                  </label>
                  <input
                    type="text"
                    value={formCompany}
                    onChange={(e) => setFormCompany(e.target.value)}
                    placeholder="e.g. Alba, Bapco, Batelco, Ministry of Health..."
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Occupation / Position
                  </label>
                  <input
                    type="text"
                    value={formOccupation}
                    onChange={(e) => setFormOccupation(e.target.value)}
                    placeholder="e.g. Civil Engineer, Accountant, Teacher, Manager..."
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                {formDiscountCard === 'YES' && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                      Discount Card # / Partner (Optional)
                    </label>
                    <input
                      type="text"
                      value={formDiscountCardNo}
                      onChange={(e) => setFormDiscountCardNo(e.target.value)}
                      placeholder="e.g. ALBA-VIP-2026 / Card No."
                      className="w-full px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                    />
                  </div>
                )}
              </div>

              {/* DOB, Gender, Nationality, Blood Group */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={formDob}
                    onChange={(e) => setFormDob(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Gender
                  </label>
                  <select
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Nationality
                  </label>
                  <SearchableNationalitySelect
                    value={formNationality}
                    onChange={setFormNationality}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={formBloodGroup}
                    onChange={(e) => setFormBloodGroup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold"
                  >
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              {/* Address */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="e.g. Villa 142, Road 1805, Block 214, Muharraq"
                  className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              {/* Emergency Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Emergency Contact Name & Relation
                  </label>
                  <input
                    type="text"
                    value={formEmergencyName}
                    onChange={(e) => setFormEmergencyName(e.target.value)}
                    placeholder="e.g. Fatima Al-Mahmood (Wife)"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Emergency Phone Number
                  </label>
                  <input
                    type="tel"
                    value={formEmergencyPhone}
                    onChange={(e) => setFormEmergencyPhone(e.target.value)}
                    placeholder="e.g. +973 3911 2233"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Insurance (Yes / No) + Insurance Information */}
              <div className="p-3.5 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-purple-900 dark:text-purple-200">
                      Medical / Dental Insurance
                    </span>
                  </div>
                  <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-0.5 border border-purple-200 dark:border-purple-800 text-xs font-extrabold">
                    <button
                      type="button"
                      onClick={() => setFormHasInsurance('YES')}
                      className={`px-3.5 py-1 rounded-lg transition cursor-pointer ${
                        formHasInsurance === 'YES'
                          ? 'bg-purple-600 text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Yes (Insured)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormHasInsurance('NO')}
                      className={`px-3.5 py-1 rounded-lg transition cursor-pointer ${
                        formHasInsurance !== 'YES'
                          ? 'bg-slate-700 text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      No (Self-Pay)
                    </button>
                  </div>
                </div>

                {formHasInsurance === 'YES' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1">
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-extrabold uppercase text-purple-900 dark:text-purple-300 mb-1">
                        Insurance Company *
                      </label>
                      <select
                        value={formInsuranceCompany || insuranceMasterList[0] || ''}
                        onChange={(e) => setFormInsuranceCompany(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-slate-900 dark:text-white"
                      >
                        {Array.from(
                          new Set([
                            ...insuranceMasterList,
                            ...(formInsuranceCompany ? [formInsuranceCompany] : [])
                          ])
                        ).map((comp) => (
                          <option key={comp} value={comp}>
                            {comp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase text-purple-900 dark:text-purple-300 mb-1">
                        Policy / Member No.
                      </label>
                      <input
                        type="text"
                        value={formInsurancePolicyNo}
                        onChange={(e) => setFormInsurancePolicyNo(e.target.value)}
                        placeholder="e.g. GIG-889210"
                        className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase text-purple-900 dark:text-purple-300 mb-1">
                        Card / Plan Class
                      </label>
                      <input
                        type="text"
                        value={formInsurancePlanClass}
                        onChange={(e) => setFormInsurancePlanClass(e.target.value)}
                        placeholder="e.g. VIP / Gold / 80%"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase text-purple-900 dark:text-purple-300 mb-1">
                        Insurance Expiry
                      </label>
                      <input
                        type="date"
                        value={formInsuranceExpiry}
                        onChange={(e) => setFormInsuranceExpiry(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Allergies & Medical Alerts (Select2 Multi-Tag Masters) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-900/60">
                <div>
                  <label className="block text-xs font-bold text-rose-900 dark:text-rose-300 mb-1">
                    Known Drug &amp; Dental Allergies
                  </label>
                  <SearchableMultiTagSelect
                    value={formAllergies}
                    onChange={setFormAllergies}
                    options={getAllergiesMasterList(settings)}
                    placeholder="Select multiple allergy tags from Master..."
                    accent="rose"
                    onAddNewMasterTag={async (newTag) => {
                      const currentList = getAllergiesMasterList(settings);
                      if (updateSettings && !currentList.some((x) => x.toLowerCase() === newTag.toLowerCase())) {
                        await updateSettings({ allergies_master: [...currentList, newTag] });
                        showToast(`Added "${newTag}" to Drug & Dental Allergies Master.`, 'success');
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-amber-900 dark:text-amber-300 mb-1">
                    Medical Alerts / Chronic Illness
                  </label>
                  <SearchableMultiTagSelect
                    value={formMedicalAlerts}
                    onChange={setFormMedicalAlerts}
                    options={getMedicalAlertsMasterList(settings)}
                    placeholder="Select multiple medical alerts from Master..."
                    accent="amber"
                    onAddNewMasterTag={async (newTag) => {
                      const currentList = getMedicalAlertsMasterList(settings);
                      if (updateSettings && !currentList.some((x) => x.toLowerCase() === newTag.toLowerCase())) {
                        await updateSettings({ medical_alerts_master: [...currentList, newTag] });
                        showToast(`Added "${newTag}" to Medical Alerts / Chronic Illness Master.`, 'success');
                      }
                    }}
                  />
                </div>
              </div>
              </div>

              {/* TAB 2: OPTIONAL DOCTOR APPOINTMENT BOOKING */}
              {registerModalTab === 'APPOINTMENT' && (
                <div className="space-y-4">
                  {/* Enable / Disable Optional Appointment Switch */}
                  <div
                    className={`p-4 rounded-2xl border-2 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      bookApptEnabled
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          bookApptEnabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}
                      >
                        <Stethoscope className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                          Book a Doctor Appointment for this Patient (Optional)
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Not compulsory. Enable this toggle if you want to schedule a chair slot with a Doctor right when saving this patient.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !bookApptEnabled;
                        setBookApptEnabled(next);
                        if (next && !apptDoctorId && intakeBranchDoctors.length > 0) {
                          setApptDoctorId(intakeBranchDoctors[0].id);
                        }
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer shrink-0 ${
                        bookApptEnabled
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                          : 'bg-[#1C8DCD] hover:bg-[#1676ad] text-white shadow-xs'
                      }`}
                    >
                      {bookApptEnabled ? '✔ Booking Enabled (Click to Skip)' : '+ Enable Appointment Booking'}
                    </button>
                  </div>

                  {bookApptEnabled ? (
                    <div className="space-y-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Select Doctor *
                          </label>
                          <select
                            value={apptDoctorId}
                            onChange={(e) => setApptDoctorId(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          >
                            <option value="">-- Choose Doctor --</option>
                            {intakeBranchDoctors.map((doc) => (
                              <option key={doc.id} value={doc.id}>
                                {doc.name} ({doc.specialty || 'Dental'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Appointment Date *
                          </label>
                          <input
                            type="date"
                            value={apptDate}
                            onChange={(e) => setApptDate(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Start Time &amp; Duration *
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={apptStartTime}
                              onChange={(e) => setApptStartTime(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                            >
                              {INTAKE_TIME_SLOTS.map((slot) => (
                                <option key={slot} value={slot}>
                                  {formatIntakeTime12h(slot)}
                                </option>
                              ))}
                            </select>
                            <select
                              value={apptDurationMins}
                              onChange={(e) => setApptDurationMins(Number(e.target.value))}
                              className="w-full px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                            >
                              <option value={15}>15 mins</option>
                              <option value={30}>30 mins</option>
                              <option value={45}>45 mins</option>
                              <option value={60}>60 mins</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {apptSlotCollision && (
                        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                          <span>
                            Slot Conflict: This doctor already has a booking from {formatIntakeTime12h(apptSlotCollision.start_time)} to {formatIntakeTime12h(apptSlotCollision.end_time)} on {formatDate(apptDate)}. Please choose another time.
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Service / Consultation (Optional)
                          </label>
                          <select
                            value={apptServiceId}
                            onChange={(e) => setApptServiceId(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          >
                            <option value="">-- General Consultation / Checkup --</option>
                            {services.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} {s.price ? `(BD ${Number(s.price).toFixed(3)})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                            Chief Complaint / Reason for Visit
                          </label>
                          <input
                            type="text"
                            value={apptChiefComplaint}
                            onChange={(e) => setApptChiefComplaint(e.target.value)}
                            placeholder="e.g. Toothache, Routine Scaling, Ortho Braces Consultation..."
                            className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                          Appointment Notes (Optional)
                        </label>
                        <input
                          type="text"
                          value={apptNotes}
                          onChange={(e) => setApptNotes(e.target.value)}
                          placeholder="e.g. Walk-in patient registered via Smart CPR, requested evening slot..."
                          className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                        />
                      </div>

                      {/* Doctor's Booked Slots for Selected Date */}
                      {apptDoctorId && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                          <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                            <span className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#1C8DCD]" />
                              Existing Bookings on {formatDate(apptDate)} ({selectedDoctorDayBookings.length})
                            </span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Selected: {formatIntakeTime12h(apptStartTime)} – {formatIntakeTime12h(computeEndTimeHHMM(apptStartTime, apptDurationMins))}
                            </span>
                          </div>
                          {selectedDoctorDayBookings.length === 0 ? (
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                              ✔ Doctor is completely open on {formatDate(apptDate)}.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {selectedDoctorDayBookings.map((b) => (
                                <span
                                  key={b.id}
                                  className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-bold border border-amber-200 dark:border-amber-800"
                                >
                                  {formatIntakeTime12h(b.start_time)}–{formatIntakeTime12h(b.end_time)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                      <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        No appointment selected (Optional)
                      </p>
                      <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                        You can save the patient registration right now without booking, or click <strong>+ Enable Appointment Booking</strong> above to book a chair slot with a Doctor.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  {registerModalTab === 'PATIENT' ? (
                    <button
                      type="button"
                      onClick={() => setRegisterModalTab('APPOINTMENT')}
                      className="px-3.5 py-2 text-xs font-extrabold text-[#1C8DCD] bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 border border-sky-200 dark:border-sky-800 rounded-xl cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{bookApptEnabled ? 'Review Appointment Tab →' : 'Optional: Book Doctor Appointment →'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRegisterModalTab('PATIENT')}
                      className="px-3.5 py-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Patient Profile</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsRegisterModalOpen(false)}
                    className="px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={`px-6 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center gap-2 text-white shadow-md cursor-pointer active:scale-98 ${
                      duplicateCprPatient
                        ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/25'
                        : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/25'
                    }`}
                    title={duplicateCprPatient ? 'Save updated details for this patient file' : 'Create new patient record'}
                  >
                    {duplicateCprPatient ? (
                      <>
                        <CheckCircle className="w-4 h-4" />
                        <span>{bookApptEnabled ? 'Update Patient & Book Appointment' : 'Update Patient Information'}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>{bookApptEnabled ? 'Register Patient & Book Appointment' : 'Register & Create Patient File'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* SUPER ADMIN CONFIRMATION MODAL: DELETE PATIENT & PURGE ALL HISTORY */}
      {patientToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-rose-200 dark:border-rose-900/60 animate-scaleUp">
            
            {/* Top Super Admin Privilege Badge */}
            <div className="flex items-center justify-between pb-3 border-b border-rose-100 dark:border-rose-950">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-black uppercase tracking-wider border border-rose-200 dark:border-rose-800">
                👑 Super Admin Authorization Required
              </span>
              <button
                type="button"
                onClick={() => !isDeletingPatient && setPatientToDelete(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center my-4">
              <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-rose-600 dark:text-rose-400 shadow-inner">
                <Trash2 className="w-7 h-7 animate-bounce" />
              </div>

              <h3 className="font-extrabold text-lg sm:text-xl text-slate-900 dark:text-white">
                Purge Patient & All Clinical History?
              </h3>

              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                You are about to permanently delete this patient record and all linked clinical data.
              </p>
            </div>

            {/* Target Patient Card */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 text-left my-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                  {patientToDelete.full_name_en}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 font-mono font-bold text-xs">
                  {patientToDelete.file_number}
                </span>
              </div>
              {patientToDelete.full_name_ar && (
                <p className="text-xs text-slate-500 font-arabic">{patientToDelete.full_name_ar}</p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>CPR: <strong className="text-slate-700 dark:text-slate-200">{patientToDelete.cpr_number || 'N/A'}</strong></span>
                <span>•</span>
                <span>Phone: <strong className="text-slate-700 dark:text-slate-200">{patientToDelete.phone}</strong></span>
              </div>
            </div>

            {/* Irreversible Warning Box */}
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-300 flex items-start gap-2 mb-6">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Irreversible Action:</strong> Deleting this patient will permanently purge all associated <strong>Appointments, Vitals Recordings, Dental X-Rays, Lab Reports, and Invoices</strong> across all branch locations and MySQL sync databases.
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPatientToDelete(null)}
                disabled={isDeletingPatient}
                className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePatient}
                disabled={isDeletingPatient}
                className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-600/25 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeletingPatient ? 'Purging Records...' : 'Permanently Delete'}</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
