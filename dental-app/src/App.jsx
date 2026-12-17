import React, { useState, useEffect } from 'react';
import { AppProvider, useApp, computeZoneStyle } from './context/AppContext';
import LoginScreen from './components/auth/LoginScreen';
import HorizontalNavbar from './components/navigation/HorizontalNavbar';
import ClinicalDashboardView from './components/dashboard/ClinicalDashboardView';
import MultiDoctorCalendar from './components/calendar/MultiDoctorCalendar';
import PatientListAndRegistration from './components/patients/PatientListAndRegistration';
import DentalOrthoCaseManager from './components/clinical/DentalOrthoCaseManager';
import FollowUpsAndRecallView from './components/clinical/FollowUpsAndRecallView';
import CollectionsAndLedgerView from './components/billing/CollectionsAndLedgerView';
import DoctorManagement from './components/doctors/DoctorManagement';
import ServicesCatalog from './components/services/ServicesCatalog';
import BranchesAndUsersView from './components/branches/BranchesAndUsersView';
import SettingsView from './components/settings/SettingsView';
import SuperAdminAuditAndVersions from './components/admin/SuperAdminAuditAndVersions';
import Toast from './components/common/Toast';
import SandsLabModal from './components/common/SandsLabModal';
import GlobalPatientSearchModal from './components/common/GlobalPatientSearchModal';
import { Sparkles, GitBranch } from 'lucide-react';

function DentalClinicApp() {
  const {
    activeTab,
    setActiveTab,
    isAuthInitializing,
    isAuthenticated,
    isSuperAdmin,
    appVersion,
    versionReleases,
    settings,
    formatDateTime
  } = useApp();

  // Global modal triggers
  const [isNewPatientModalOpen, setIsNewPatientModalOpen] = useState(false);
  const [isNewAppointmentModalOpen, setIsNewAppointmentModalOpen] = useState(false);
  const [selectedPatientForProfile, setSelectedPatientForProfile] = useState(null);
  const [isSandsModalOpen, setIsSandsModalOpen] = useState(false);
  const [isGlobalPatientSearchOpen, setIsGlobalPatientSearchOpen] = useState(false);

  // Global Ctrl+K / Cmd+K shortcut to open "Search Any Patient" from any screen for all users
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalPatientSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Remembers which screen opened the Patient File so the user can go straight back
  const [patientFileReturnTab, setPatientFileReturnTab] = useState(null);

  const RETURN_TAB_LABELS = {
    dashboard: 'Overview',
    follow_ups: 'Follow-ups & Recall',
    case_files: 'Case Files',
    appointments: 'Appointments',
    collections: 'Collections'
  };

  // Open Full Patient File (including Vitals & X-Rays / Uploads) inside Patients & CPR
  const handleSelectPatientProfile = (patientId, returnTab = null) => {
    setPatientFileReturnTab(returnTab);
    setSelectedPatientForProfile(patientId);
    setActiveTab('patients');
  };

  const handleReturnFromPatientFile = () => {
    const target = patientFileReturnTab;
    setPatientFileReturnTab(null);
    // Returning to Case Files keeps the same patient's case open; other screens return to their list
    if (target !== 'case_files') setSelectedPatientForProfile(null);
    if (target) setActiveTab(target);
  };

  // Open Dental / Ortho Case File for a specific patient
  const handleOpenPatientCaseFile = (patientId) => {
    setSelectedPatientForProfile(patientId);
    setActiveTab('case_files');
  };

  if (isAuthInitializing) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-white flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-[#1C8DCD] border-t-transparent animate-spin" />
        <p className="text-sm font-bold tracking-wide">Initializing Al Rabeeh Dental & Ortho EMRS v{appVersion}...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LoginScreen />
        <Toast />
      </>
    );
  }

  const latestRelease = versionReleases?.[0];

  return (
    <div className="min-h-screen bg-slate-100/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Horizontal Clinical Navbar */}
      <HorizontalNavbar
        onOpenGlobalPatientSearch={() => setIsGlobalPatientSearchOpen(true)}
        onOpenNewPatient={() => {
          setSelectedPatientForProfile(null);
          setPatientFileReturnTab(null);
          setActiveTab('patients');
          setIsNewPatientModalOpen(true);
        }}
        onOpenNewAppointment={() => {
          setActiveTab('appointments');
          setIsNewAppointmentModalOpen(true);
        }}
        onResetPatientFile={() => {
          setSelectedPatientForProfile(null);
          setPatientFileReturnTab(null);
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full px-1.5 sm:px-2.5 md:px-4 py-3">
        {activeTab === 'dashboard' && (
          <ClinicalDashboardView
            onOpenNewPatient={() => {
              setActiveTab('patients');
              setIsNewPatientModalOpen(true);
            }}
            onOpenNewAppointment={() => {
              setActiveTab('appointments');
              setIsNewAppointmentModalOpen(true);
            }}
            onOpenPatientProfile={(patientId) => handleSelectPatientProfile(patientId, 'dashboard')}
            onOpenPatientCaseFile={handleOpenPatientCaseFile}
          />
        )}

        {activeTab === 'appointments' && (
          <MultiDoctorCalendar
            onOpenPatientProfile={handleSelectPatientProfile}
            isModalOpen={isNewAppointmentModalOpen}
            setIsModalOpen={setIsNewAppointmentModalOpen}
          />
        )}

        {(activeTab === 'patients' || activeTab === 'vitals') && (
          <PatientListAndRegistration
            isRegisterModalOpen={isNewPatientModalOpen}
            setIsRegisterModalOpen={setIsNewPatientModalOpen}
            selectedPatientFileId={selectedPatientForProfile}
            onSelectPatientFile={setSelectedPatientForProfile}
            onSelectPatient={handleOpenPatientCaseFile}
            returnTabLabel={patientFileReturnTab ? RETURN_TAB_LABELS[patientFileReturnTab] || 'Previous Screen' : null}
            onReturnBack={patientFileReturnTab ? handleReturnFromPatientFile : null}
          />
        )}

        {activeTab === 'case_files' && (
          <DentalOrthoCaseManager
            initialPatientId={selectedPatientForProfile}
            onOpenPatientFile={(patientId) => handleSelectPatientProfile(patientId, 'case_files')}
            onClearInitialPatient={() => setSelectedPatientForProfile(null)}
          />
        )}

        {activeTab === 'follow_ups' && (
          <FollowUpsAndRecallView
            onOpenPatientFile={(patientId) => handleSelectPatientProfile(patientId, 'follow_ups')}
          />
        )}

        {activeTab === 'collections' && (
          <CollectionsAndLedgerView
            onOpenPatientFile={(patientId) => handleSelectPatientProfile(patientId, 'collections')}
          />
        )}

        {activeTab === 'doctors' && <DoctorManagement />}

        {activeTab === 'services' && <ServicesCatalog />}

        {activeTab === 'branches_users' && <BranchesAndUsersView />}

        {activeTab === 'settings' && <SettingsView />}

        {activeTab === 'audit_versions' && <SuperAdminAuditAndVersions />}
      </main>

      {/* Global Search Any Patient & 360° Clinical History Lookup (Available to All Users) */}
      <GlobalPatientSearchModal
        isOpen={isGlobalPatientSearchOpen}
        onClose={() => setIsGlobalPatientSearchOpen(false)}
        onOpenPatientFile={(patientId) => handleSelectPatientProfile(patientId, activeTab !== 'patients' ? activeTab : null)}
        onOpenPatientCaseFile={handleOpenPatientCaseFile}
      />

      {/* Global Toast Notification System */}
      <Toast />

      {/* SaNDS Lab Interactive Information Modal */}
      <SandsLabModal
        isOpen={isSandsModalOpen}
        onClose={() => setIsSandsModalOpen(false)}
      />

      {/* Footer with Active Version Release Stamp & Powered By SaNDS Lab */}
      <footer
        style={computeZoneStyle(settings, 'footer')}
        className="py-3 px-4 border-t border-black/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs transition-colors duration-200"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">
            Al Rabeeh Dental & Orthodontic EMRS
          </span>
          <button
            type="button"
            onClick={() => isSuperAdmin && setActiveTab('audit_versions')}
            style={computeZoneStyle(settings, 'menu')}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold shadow-xs cursor-pointer border border-white/20"
          >
            <GitBranch className="w-3 h-3" />
            <span>v{appVersion}</span>
          </button>
          {latestRelease?.released_at && (
            <span className="hidden lg:inline text-[11px] font-mono opacity-85">
              • Release Stamp: {formatDateTime(latestRelease.released_at)}
            </span>
          )}
          <span className="hidden md:inline opacity-85">• Bahrain Smart CPR Active • Audit Trail Enabled</span>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setIsSandsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold border border-black/10 dark:border-slate-700 shadow-2xs transition cursor-pointer group"
          >
            <Sparkles className="w-3.5 h-3.5 text-orange-500 group-hover:rotate-12 transition-transform" />
            <span>Powered By</span>
            <span className="font-extrabold text-[#0a2540] dark:text-orange-400 group-hover:underline">
              SaNDS Lab
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <DentalClinicApp />
    </AppProvider>
  );
}
