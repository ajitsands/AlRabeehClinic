import React, { useState, useEffect } from 'react';
import { db, deriveDoctorUsername } from '../../db/indexedDB';
import { useApp, DEFAULT_SHIFT_TEMPLATES, resolveDoctorSchedule, formatTime12h, ALL_WEEK_DAYS } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import {
  DepartmentBadge,
  GenderBadge,
  resolveDoctorDepartment,
  resolvePersonGender
} from '../common/ClinicalIdentityBadges';
import { 
  Stethoscope, 
  Plus, 
  Phone, 
  Mail, 
  Clock, 
  CheckCircle, 
  X, 
  Upload, 
  Edit3, 
  User, 
  ShieldCheck,
  Sparkles,
  Link as LinkIcon,
  Camera,
  Image as ImageIcon,
  Trash2,
  RefreshCw,
  Check,
  MapPin,
  KeyRound
} from 'lucide-react';

// Clean Vector Icon Presets (SVG Data URIs — NO real-person stock photos)
const makeSvgDataUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;

const DOCTOR_ICON_PRESETS = {
  MALE: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="28" fill="#E0F2FE"/>
      <circle cx="64" cy="44" r="21" fill="#0A2540"/>
      <path d="M26 112c0-22 17-36 38-36s38 14 38 36" fill="#1C8DCD"/>
      <path d="M51 78l13 18 13-18" fill="#FFFFFF"/>
      <circle cx="82" cy="96" r="6" fill="none" stroke="#FFFFFF" stroke-width="3.5"/>
      <path d="M46 80v11c0 7 6 12 13 12h10c7 0 13-5 13-12v-1" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
    </svg>
  `),
  FEMALE: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="28" fill="#FCE7F3"/>
      <path d="M38 56c0-20 11-32 26-32s26 12 26 32c0 8-3 14-6 18H44c-3-4-6-10-6-18z" fill="#0F766E"/>
      <circle cx="64" cy="46" r="18" fill="#0A2540"/>
      <path d="M26 112c0-22 17-36 38-36s38 14 38 36" fill="#0D9488"/>
      <path d="M52 78l12 18 12-18" fill="#FFFFFF"/>
      <circle cx="82" cy="96" r="6" fill="none" stroke="#FFFFFF" stroke-width="3.5"/>
      <path d="M46 80v11c0 7 6 12 13 12h10c7 0 13-5 13-12v-1" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
    </svg>
  `),
  SURGEON: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="28" fill="#EEF2FF"/>
      <circle cx="64" cy="64" r="42" fill="#0A2540"/>
      <rect x="57" y="38" width="14" height="52" rx="4" fill="#FFFFFF"/>
      <rect x="38" y="57" width="52" height="14" rx="4" fill="#FFFFFF"/>
      <circle cx="94" cy="94" r="13" fill="#1C8DCD" stroke="#FFFFFF" stroke-width="3"/>
      <path d="M89 94h10M94 89v10" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"/>
    </svg>
  `)
};

export default function DoctorManagement() {
  const {
    showToast,
    branches,
    users = [],
    activeBranchId,
    reconcileDoctorAccounts,
    refreshUsers,
    settings,
    updateSettings,
    currentUser,
    isSuperAdmin
  } = useApp();

  const isAdminOrSuperAdmin =
    isSuperAdmin ||
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'BRANCH_ADMIN' ||
    currentUser?.role === 'ADMIN';

  const adminDefaultDoctorPhoto = settings?.default_doctor_photo_url || '';

  const [doctors, setDoctors] = useState([]);
  const [filterBranch, setFilterBranch] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [isDefaultImgModalOpen, setIsDefaultImgModalOpen] = useState(false);
  const [defaultImgDraft, setDefaultImgDraft] = useState('');

  const shiftTemplates = Array.isArray(settings?.shift_templates) && settings.shift_templates.length > 0
    ? settings.shift_templates
    : DEFAULT_SHIFT_TEMPLATES;

  // Photo Input Mode: 'UPLOAD' | 'URL'
  const [photoInputMode, setPhotoInputMode] = useState('UPLOAD');

  // Form State
  const [formName, setFormName] = useState('');
  const [formGender, setFormGender] = useState('MALE');
  const [formDepartment, setFormDepartment] = useState('DENTAL');
  const [formSpecialty, setFormSpecialty] = useState('');
  const [formQualification, setFormQualification] = useState('');
  const [formPrimaryBranchId, setFormPrimaryBranchId] = useState(activeBranchId || 'branch-mnm');
  const [formRoom, setFormRoom] = useState('');
  const [formChair, setFormChair] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formColor, setFormColor] = useState('#2563EB');
  const [formShiftId, setFormShiftId] = useState('shift-morning');
  const [formStartTime, setFormStartTime] = useState('07:00');
  const [formEndTime, setFormEndTime] = useState('14:00');
  const [formPhoto, setFormPhoto] = useState('');
  const [formLoginUsername, setFormLoginUsername] = useState('');
  const [formLoginPassword, setFormLoginPassword] = useState('doc123');

  const findDoctorUser = (doc, userList = users) => {
    if (!doc) return null;
    const expectedUsername = deriveDoctorUsername(doc.name);
    return (userList || []).find(
      (u) =>
        u.id === doc.id ||
        u.id === doc.id.replace('doc-', 'usr-') ||
        u.username === expectedUsername ||
        u.full_name?.toLowerCase().trim() === doc.name?.toLowerCase().trim()
    );
  };

  const loadDoctors = async () => {
    if (reconcileDoctorAccounts) {
      await reconcileDoctorAccounts();
    }
    const list = await db.doctors.toArray();
    setDoctors(list);
  };

  useEffect(() => {
    loadDoctors();
  }, [activeBranchId]);

  const handleOpenModal = (doc = null) => {
    if (doc) {
      const resolved = resolveDoctorSchedule(doc, settings);
      const matchedUser = findDoctorUser(doc, users);
      setEditingDoctor(doc);
      setFormName(doc.name);
      setFormGender(resolvePersonGender(doc));
      setFormDepartment(resolveDoctorDepartment(doc));
      setFormSpecialty(doc.specialty);
      setFormQualification(doc.qualification);
      setFormPrimaryBranchId(doc.primary_branch_id || activeBranchId || 'branch-mnm');
      setFormRoom(doc.room_number);
      setFormChair(doc.chair_number);
      setFormPhone(doc.phone || '');
      setFormEmail(doc.email || '');
      setFormColor(doc.color_tag || '#2563EB');
      setFormShiftId(resolved.shift_id || 'CUSTOM');
      setFormStartTime(resolved.start_time || doc.start_time || '07:00');
      setFormEndTime(resolved.end_time || doc.end_time || '14:00');
      setFormPhoto(doc.photo_url || '');
      setFormLoginUsername(matchedUser?.username || deriveDoctorUsername(doc.name));
      setFormLoginPassword(matchedUser?.password_hash || 'doc123');
      setPhotoInputMode(doc.photo_url && doc.photo_url.startsWith('data:image/') ? 'UPLOAD' : 'URL');
    } else {
      const defTpl = shiftTemplates[0] || DEFAULT_SHIFT_TEMPLATES[0];
      setEditingDoctor(null);
      setFormName('');
      setFormGender('MALE');
      setFormDepartment('DENTAL');
      setFormSpecialty('General Dental Surgeon');
      setFormQualification('BDS');
      setFormPrimaryBranchId(activeBranchId || 'branch-mnm');
      setFormRoom(`Room 10${doctors.length + 1}`);
      setFormChair(`Dental Chair ${doctors.length + 1}`);
      setFormPhone('');
      setFormEmail('');
      setFormColor('#3B82F6');
      setFormShiftId(defTpl.id);
      setFormStartTime(defTpl.start_time || '07:00');
      setFormEndTime(defTpl.end_time || '14:00');
      setFormPhoto(adminDefaultDoctorPhoto || '');
      setFormLoginUsername('');
      setFormLoginPassword('doc123');
      setPhotoInputMode('UPLOAD');
    }
    setIsModalOpen(true);
  };

  const handleSaveDefaultDoctorImage = async (imgData) => {
    if (!isAdminOrSuperAdmin || !updateSettings) return;
    await updateSettings({ default_doctor_photo_url: imgData || '' });
    showToast(
      imgData
        ? 'Default Doctor Profile Image updated! All new Doctor profiles will use this image automatically.'
        : 'Default Doctor Profile Image cleared.',
      'success'
    );
    setIsDefaultImgModalOpen(false);
  };

  const handleDefaultImgFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP, GIF)', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size exceeds 5MB limit.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setDefaultImgDraft(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP, GIF)', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size exceeds 5MB limit. Please upload a smaller image file.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setFormPhoto(uploadEvent.target.result);
      showToast('Doctor profile photo uploaded successfully!', 'success');
    };
    reader.onerror = () => {
      showToast('Failed to read image file', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDoctor = async (e) => {
    e.preventDefault();
    if (!formName || !formChair) {
      showToast('Please fill in Doctor Name and Chair Number', 'error');
      return;
    }

    const docId = editingDoctor ? editingDoctor.id : `doc-${Date.now()}`;
    const matchedTpl = shiftTemplates.find((t) => t.id === formShiftId);
    const docData = {
      ...(editingDoctor || {}),
      id: docId,
      name: formName.trim(),
      gender: formGender,
      department: formDepartment,
      specialty: formSpecialty,
      qualification: formQualification,
      primary_branch_id: formPrimaryBranchId || activeBranchId,
      branches_assigned: [formPrimaryBranchId || activeBranchId],
      room_number: formRoom,
      chair_number: formChair,
      phone: formPhone.trim(),
      email: formEmail.trim(),
      color_tag: formColor,
      shift_id: formShiftId,
      start_time: formStartTime,
      end_time: formEndTime,
      slot_duration_mins: 30,
      photo_url: formPhoto,
      is_active: editingDoctor?.is_active !== undefined ? editingDoctor.is_active : true,
      updated_at: new Date().toISOString()
    };

    if (editingDoctor) {
      await db.doctors.put(docData);
      await syncEngine.queueChange('doctors', docData.id, 'UPDATE', docData);
      showToast('Doctor details & shift updated successfully', 'success');
    } else {
      await db.doctors.add(docData);
      await syncEngine.queueChange('doctors', docData.id, 'INSERT', docData);
      showToast('New Doctor & shift schedule added', 'success');
    }

    // Persist shift assignment in global settings.doctor_schedules as well
    if (updateSettings) {
      const existingMap = settings?.doctor_schedules || {};
      const prevEntry = existingMap[docId] || {};
      await updateSettings({
        doctor_schedules: {
          ...existingMap,
          [docId]: {
            doctor_id: docId,
            shift_id: formShiftId,
            shift_label: matchedTpl?.short_label || 'Custom Timing',
            start_time: formStartTime,
            end_time: formEndTime,
            working_days: prevEntry.working_days || [...ALL_WEEK_DAYS],
            custom_break_enabled: Boolean(prevEntry.custom_break_enabled),
            custom_break_start: prevEntry.custom_break_start || '13:00',
            custom_break_end: prevEntry.custom_break_end || '14:00',
            blocked_dates: prevEntry.blocked_dates || [],
            is_schedule_active: true
          }
        }
      });
    }

    // Also sync matching user in db.users with valid username & password_hash
    const allUsers = await db.users.toArray();
    const expectedUsername = deriveDoctorUsername(formName);
    const matchingUser = allUsers.find(u => 
      u.id === docId || 
      u.id === docId.replace('doc-', 'usr-') || 
      u.username === expectedUsername ||
      u.full_name?.toLowerCase().trim() === formName.toLowerCase().trim()
    );

    const sanitizedUsername = (formLoginUsername.trim().toLowerCase() || matchingUser?.username || expectedUsername)
      .replace(/^@/, '')
      .replace(/[^a-z0-9_.-]/g, '') || expectedUsername;
    const resolvedPassword = formLoginPassword.trim() || matchingUser?.password_hash || 'doc123';

    const userData = {
      ...(matchingUser || {}),
      id: matchingUser ? matchingUser.id : `usr-${docId.replace('doc-', '')}`,
      username: sanitizedUsername,
      password_hash: resolvedPassword,
      full_name: formName.trim(),
      role: 'DOCTOR',
      branch_id: formPrimaryBranchId || activeBranchId,
      phone: formPhone.trim() || matchingUser?.phone || '',
      email: formEmail.trim() || matchingUser?.email || '',
      is_active: docData.is_active,
      created_at: matchingUser?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await db.users.put(userData);
    await syncEngine.queueChange('users', userData.id, matchingUser ? 'UPDATE' : 'INSERT', userData);
    if (refreshUsers) await refreshUsers();

    setIsModalOpen(false);
    loadDoctors();
  };

  const handleToggleStatus = async (doc) => {
    const updated = { ...doc, is_active: !doc.is_active, updated_at: new Date().toISOString() };
    await db.doctors.put(updated);
    await syncEngine.queueChange('doctors', doc.id, 'UPDATE', updated);
    
    // Also toggle matching user in db.users
    const allUsers = await db.users.toArray();
    const matchingUser = allUsers.find(u => 
      u.id === doc.id || 
      u.id === doc.id.replace('doc-', 'usr-') || 
      u.full_name?.toLowerCase().trim() === doc.name.toLowerCase().trim()
    );
    if (matchingUser) {
      const updatedUser = { ...matchingUser, is_active: updated.is_active, updated_at: new Date().toISOString() };
      await db.users.put(updatedUser);
      await syncEngine.queueChange('users', updatedUser.id, 'UPDATE', updatedUser);
      if (refreshUsers) await refreshUsers();
    }

    showToast(`Doctor ${doc.name} status updated`, 'info');
    loadDoctors();
  };

  const filteredDoctors = doctors.filter(doc => {
    if (filterBranch === 'ALL') return true;
    return doc.primary_branch_id === filterBranch || (doc.branches_assigned && doc.branches_assigned.includes(filterBranch));
  });

  return (
    <div className="space-y-4">
      
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div>
          <h2 className="font-extrabold text-base text-slate-900 dark:text-white">
            Doctors & Dental Chairs Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure working hours, assigned branch, rooms/chairs, and calendar timeline tags
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          {/* Branch Filter */}
          <select
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">🌐 All Branches ({doctors.length})</option>
            {branches.map(b => (
              <option key={b.id} value={b.id}>
                📍 {b.name.replace('Al Rabeesh ', '')} ({doctors.filter(d => d.primary_branch_id === b.id).length})
              </option>
            ))}
          </select>

          {isAdminOrSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setDefaultImgDraft(adminDefaultDoctorPhoto);
                setIsDefaultImgModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs transition cursor-pointer shrink-0"
              title="Assign Default Profile Image for all new Doctor Profiles (Super Admin / Admin)"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Default Doctor Image</span>
            </button>
          )}

          <button
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Doctor</span>
          </button>
        </div>
      </div>

      {/* Doctors Grid - 4 Cards in One Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-4 gap-3.5">
        {filteredDoctors.map((doc) => {
          const docBranch = branches.find(b => b.id === doc.primary_branch_id);
          return (
            <div
              key={doc.id}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between hover:shadow-md transition-all"
              style={{ borderTop: `4px solid ${doc.color_tag}` }}
            >
              <div>
                {/* Photo & Basic Details */}
                <div className="flex items-start gap-3.5 mb-3">
                  <img
                    src={doc.photo_url || adminDefaultDoctorPhoto || DOCTOR_ICON_PRESETS.SURGEON}
                    alt={doc.name}
                    onError={(e) => {
                      e.currentTarget.src = adminDefaultDoctorPhoto || DOCTOR_ICON_PRESETS.SURGEON;
                    }}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-slate-100 dark:border-slate-800 shadow-xs shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 rounded-md border border-blue-200 dark:border-blue-900">
                        {doc.chair_number}
                      </span>
                      <button
                        onClick={() => handleToggleStatus(doc)}
                        className={`px-2 py-0.5 text-[9px] font-bold rounded-full cursor-pointer ${
                          doc.is_active ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {doc.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </div>

                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate mt-1">
                      {doc.name}
                    </h3>
                    <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold truncate">
                      {doc.specialty}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {doc.qualification}
                    </p>

                    {/* Branch Chip */}
                    <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <div 
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: docBranch?.color || '#3B82F6' }}
                      />
                      <span className="truncate">{docBranch?.name?.replace('Al Rabeesh ', '').replace('Al Rabeeh ', '') || 'Manama'}</span>
                    </div>
                  </div>
                </div>

                {/* Doctor Specialty (Dental / Ortho / Both), Gender & Portal Login ID Strip */}
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <DepartmentBadge department={resolveDoctorDepartment(doc)} size="sm" />
                  <GenderBadge gender={resolvePersonGender(doc)} size="sm" />
                  {(() => {
                    const docUser = findDoctorUser(doc, users);
                    const loginId = docUser?.username || deriveDoctorUsername(doc.name);
                    return (
                      <span
                        title={`Doctor Portal Login ID: ${loginId}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                      >
                        <KeyRound className="w-2.5 h-2.5 text-blue-500" />
                        <span>@{loginId}</span>
                      </span>
                    );
                  })()}
                </div>

                {/* Schedule and Contact */}
                <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100 dark:border-slate-800 my-2">
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Room / Clinic</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {doc.room_number}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Assigned Shift</span>
                    {(() => {
                      const resolved = resolveDoctorSchedule(doc, settings);
                      return (
                        <div className="space-y-0.5">
                          <span className="font-extrabold text-[11px] text-blue-600 dark:text-blue-400 block truncate">
                            {resolved.shift_label}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 text-[11px]">
                            <Clock className="w-3 h-3 text-blue-500 shrink-0" />
                            <span>{formatTime12h(resolved.start_time)} – {formatTime12h(resolved.end_time)}</span>
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Phone</span>
                    <span className="text-slate-700 dark:text-slate-300 font-medium truncate block">
                      {doc.phone || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] font-bold uppercase block">Email</span>
                    <span className="text-slate-700 dark:text-slate-300 truncate block">
                      {doc.email || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Edit Action */}
              <div className="pt-3 flex items-center justify-end border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => handleOpenModal(doc)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
              </div>

            </div>
          );
        })}
      </div>

      {/* MODAL: ADD / EDIT DOCTOR */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Stethoscope className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {editingDoctor ? 'Edit Doctor Profile' : 'Add New Clinic Doctor'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDoctor} className="space-y-3 mt-4 text-xs">
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Doctor Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Dr. Tariq Al-Mansoor"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Primary Branch *
                  </label>
                  <select
                    value={formPrimaryBranchId}
                    onChange={(e) => setFormPrimaryBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.name.replace('Al Rabeesh ', '')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Clinical Department *
                  </label>
                  <select
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="DENTAL">🦷 Dental</option>
                    <option value="ORTHO">😁 Orthodontics (Ortho)</option>
                    <option value="BOTH">🦷+😁 Both (Dental & Ortho)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Doctor Gender *
                  </label>
                  <select
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="MALE">♂ Male</option>
                    <option value="FEMALE">♀ Female</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Specialty Title
                  </label>
                  <input
                    type="text"
                    value={formSpecialty}
                    onChange={(e) => setFormSpecialty(e.target.value)}
                    placeholder="e.g. Consultant Orthodontist"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Qualification
                  </label>
                  <input
                    type="text"
                    value={formQualification}
                    onChange={(e) => setFormQualification(e.target.value)}
                    placeholder="e.g. BDS, MSc Ortho (UK)"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Room Number
                  </label>
                  <input
                    type="text"
                    value={formRoom}
                    onChange={(e) => setFormRoom(e.target.value)}
                    placeholder="e.g. Room 101"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Assigned Chair *
                  </label>
                  <input
                    type="text"
                    required
                    value={formChair}
                    onChange={(e) => setFormChair(e.target.value)}
                    placeholder="e.g. Dental Chair 1"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Duty Shift Template
                  </label>
                  <select
                    value={formShiftId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormShiftId(val);
                      const tpl = shiftTemplates.find((t) => t.id === val);
                      if (tpl) {
                        setFormStartTime(tpl.start_time);
                        setFormEndTime(tpl.end_time);
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {shiftTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.short_label} ({formatTime12h(t.start_time)} – {formatTime12h(t.end_time)})
                      </option>
                    ))}
                    <option value="CUSTOM">Custom Timing</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Start ({formatTime12h(formStartTime)})
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => {
                      setFormShiftId('CUSTOM');
                      setFormStartTime(e.target.value);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    End ({formatTime12h(formEndTime)})
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => {
                      setFormShiftId('CUSTOM');
                      setFormEndTime(e.target.value);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Calendar Color Tag
                  </label>
                  <input
                    type="color"
                    value={formColor}
                    onChange={(e) => setFormColor(e.target.value)}
                    className="w-full h-10 rounded-xl cursor-pointer p-1 bg-slate-50 dark:bg-slate-800 border"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+973 3912 3456"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Doctor Portal Login Credentials */}
              <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/25 rounded-2xl border border-blue-200/80 dark:border-blue-800/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold uppercase text-blue-700 dark:text-blue-300 text-[11px] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Doctor Portal Login Credentials</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Role: DOCTOR
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Login Username
                    </label>
                    <input
                      type="text"
                      value={formLoginUsername}
                      onChange={(e) => setFormLoginUsername(e.target.value)}
                      placeholder={formName ? deriveDoctorUsername(formName) : 'e.g. dr_salman'}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                      Login Password
                    </label>
                    <input
                      type="text"
                      value={formLoginPassword}
                      onChange={(e) => setFormLoginPassword(e.target.value)}
                      placeholder="doc123"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Doctor Profile Image Upload / URL Switcher */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-extrabold uppercase text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-blue-500" />
                    <span>Doctor Profile Image</span>
                  </label>
                  
                  {/* Mode Selector Tabs: Upload File vs Web URL */}
                  <div className="flex items-center bg-slate-200/80 dark:bg-slate-900 p-0.5 rounded-lg text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setPhotoInputMode('UPLOAD')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                        photoInputMode === 'UPLOAD'
                          ? 'bg-white dark:bg-blue-600 text-blue-600 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoInputMode('URL')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer ${
                        photoInputMode === 'URL'
                          ? 'bg-white dark:bg-blue-600 text-blue-600 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      <LinkIcon className="w-3 h-3" />
                      <span>Web URL</span>
                    </button>
                  </div>
                </div>

                {/* Live Preview Card */}
                <div className="flex items-center gap-3.5 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700">
                  <div className="relative shrink-0">
                    {formPhoto ? (
                      <img
                        src={formPhoto}
                        alt="Doctor Preview"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-16 h-16 rounded-xl object-cover border-2 shadow-xs"
                        style={{ borderColor: formColor || '#3B82F6' }}
                      />
                    ) : (
                      <div
                        className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 border-2 border-dashed flex items-center justify-center text-slate-400"
                        style={{ borderColor: formColor || '#3B82F6' }}
                      >
                        <User className="w-7 h-7" />
                      </div>
                    )}
                    {formPhoto && (
                      <span className="absolute -bottom-1 -right-1 p-0.5 bg-emerald-500 text-white rounded-full shadow-2xs">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {formName || 'Doctor Name'}
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-extrabold uppercase rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {!formPhoto
                          ? 'No Image Assigned'
                          : formPhoto === adminDefaultDoctorPhoto
                          ? 'Admin Default Image'
                          : formPhoto.startsWith('data:image/')
                          ? 'Uploaded Image'
                          : 'Image URL'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {formPhoto
                        ? formPhoto.startsWith('data:image/')
                          ? 'Stored image ready for Doctor Profile'
                          : formPhoto
                        : adminDefaultDoctorPhoto
                        ? 'Click "Use Admin Default" or upload a custom photo'
                        : 'No default doctor image configured by Admin yet'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {adminDefaultDoctorPhoto && formPhoto !== adminDefaultDoctorPhoto && (
                        <button
                          type="button"
                          onClick={() => setFormPhoto(adminDefaultDoctorPhoto)}
                          className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                        >
                          Use Admin Default
                        </button>
                      )}
                      {isAdminOrSuperAdmin && formPhoto && formPhoto !== adminDefaultDoctorPhoto && (
                        <button
                          type="button"
                          onClick={() => handleSaveDefaultDoctorImage(formPhoto)}
                          className="text-[10px] font-bold text-emerald-600 hover:underline cursor-pointer"
                        >
                          Set as Default for New Doctors
                        </button>
                      )}
                      {formPhoto && (
                        <button
                          type="button"
                          onClick={() => setFormPhoto('')}
                          className="flex items-center gap-1 text-[10px] font-bold text-rose-600 hover:text-rose-700 dark:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove Photo</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Option 1: File Upload Dropzone */}
                {photoInputMode === 'UPLOAD' && (
                  <div>
                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl p-3 bg-white dark:bg-slate-900/50 cursor-pointer transition group">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                        <Upload className="w-4 h-4 text-blue-500 group-hover:scale-110 transition-transform" />
                        <span>Click to Select & Upload Doctor Image</span>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        Supports PNG, JPG, WebP, GIF (Max 5MB)
                      </span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}

                {/* Option 2: Direct Web URL Input */}
                {photoInputMode === 'URL' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <LinkIcon className="w-3.5 h-3.5" />
                      </div>
                      <input
                        type="url"
                        value={formPhoto.startsWith('data:image/') ? '' : formPhoto}
                        onChange={(e) => setFormPhoto(e.target.value)}
                        placeholder="https://... or /assets/doctor.png"
                        className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}

                {/* Quick Icon Presets (Vector Icons Only — No Stock Photos) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Icon Presets:</span>
                  <button
                    type="button"
                    onClick={() => setFormPhoto(DOCTOR_ICON_PRESETS.MALE)}
                    className="text-[10px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-sky-50 hover:border-sky-300 cursor-pointer font-bold"
                  >
                    👨‍⚕️ Male Doctor Icon
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormPhoto(DOCTOR_ICON_PRESETS.FEMALE)}
                    className="text-[10px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-pink-50 hover:border-pink-300 cursor-pointer font-bold"
                  >
                    👩‍⚕️ Female Doctor Icon
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormPhoto(DOCTOR_ICON_PRESETS.SURGEON)}
                    className="text-[10px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 hover:border-indigo-300 cursor-pointer font-bold"
                  >
                    🩺 Medical Icon
                  </button>
                </div>

              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs"
                >
                  Save Doctor
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* MODAL: ADMIN / SUPER ADMIN DEFAULT DOCTOR IMAGE */}
      {isDefaultImgModalOpen && isAdminOrSuperAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-indigo-600" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Default Doctor Profile Image (Admin)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDefaultImgModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload or assign a default doctor portrait. Whenever a new Doctor profile is created, this image will be automatically assigned instead of any external URL.
            </p>

            <div className="flex items-center gap-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              {defaultImgDraft ? (
                <img
                  src={defaultImgDraft}
                  alt="Default Doctor"
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-indigo-400 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                  <User className="w-7 h-7" />
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-1.5">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Default Image</span>
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                    onChange={handleDefaultImgFileUpload}
                    className="hidden"
                  />
                </label>
                {defaultImgDraft && (
                  <button
                    type="button"
                    onClick={() => setDefaultImgDraft('')}
                    className="block text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear Default Image
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                Or Pick a Clean Icon Preset
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                <button
                  type="button"
                  onClick={() => setDefaultImgDraft(DOCTOR_ICON_PRESETS.MALE)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer hover:border-sky-400"
                >
                  👨‍⚕️ Male Icon
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultImgDraft(DOCTOR_ICON_PRESETS.FEMALE)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer hover:border-pink-400"
                >
                  👩‍⚕️ Female Icon
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultImgDraft(DOCTOR_ICON_PRESETS.SURGEON)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer hover:border-indigo-400"
                >
                  🩺 Medical Icon
                </button>
              </div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-500 mb-1">
                Or Paste Image URL (Optional)
              </label>
              <input
                type="text"
                value={defaultImgDraft.startsWith('data:image/') ? '' : defaultImgDraft}
                onChange={(e) => setDefaultImgDraft(e.target.value)}
                placeholder="https://... or /logo.png"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsDefaultImgModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSaveDefaultDoctorImage(defaultImgDraft)}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Save Default Image
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
