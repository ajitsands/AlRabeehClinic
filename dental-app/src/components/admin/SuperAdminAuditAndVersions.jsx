import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp } from '../../context/AppContext';
import {
  ShieldAlert,
  GitBranch,
  History,
  Search,
  Eye,
  Plus,
  Download,
  RefreshCw,
  CheckCircle2,
  Edit3,
  Trash2,
  PlusCircle,
  Lock,
  Clock,
  User,
  X,
  Tag,
  Bug,
  Sparkles,
  Layers
} from 'lucide-react';

const MODULE_OPTIONS = [
  'Authentication & RBAC',
  'Dental & Ortho Case Files',
  'Multi-Sitting Treatment Plans',
  'Follow-ups & Recall Engine',
  'Collections & Cashier Ledger',
  'Doctor Schedule & Calendar',
  'Patients & Smart CPR',
  'Vitals & Clinical X-Rays',
  'Audit & Version Control'
];

export default function SuperAdminAuditAndVersions({ defaultSubTab = 'AUDIT' }) {
  const {
    isSuperAdmin,
    appVersion,
    versionReleases,
    publishVersionRelease,
    formatDateTime,
    showToast
  } = useApp();

  const [subTab, setSubTab] = useState(defaultSubTab); // 'AUDIT' | 'VERSIONS'
  const [auditLogs, setAuditLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  // Publish New Version Release Form State
  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [relType, setRelType] = useState('MINOR'); // 'MAJOR' | 'MINOR' | 'BUG_FIX'
  const [relTitle, setRelTitle] = useState('');
  const [relModules, setRelModules] = useState(['Dental & Ortho Case Files']);
  const [relChangeItems, setRelChangeItems] = useState([
    { type: 'MINOR', text: '' }
  ]);

  const loadAuditLogs = async () => {
    const rows = await db.audit_logs.toArray();
    rows.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    setAuditLogs(rows);
  };

  useEffect(() => {
    if (isSuperAdmin) {
      loadAuditLogs();
    }
  }, [isSuperAdmin, subTab]);

  // Preview Next Semantic Version Number
  const nextVersionPreview = useMemo(() => {
    const latest = versionReleases?.[0] || { major: 1, minor: 0, patch: 0 };
    let maj = Number(latest.major || 1);
    let min = Number(latest.minor || 0);
    let pat = Number(latest.patch || 0);
    if (relType === 'MAJOR') return `${maj + 1}.0.0`;
    if (relType === 'MINOR') return `${maj}.${min + 1}.0`;
    return `${maj}.${min}.${pat + 1}`;
  }, [versionReleases, relType]);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (actionFilter !== 'ALL') {
        if (actionFilter === 'AUTH') {
          if (!['LOGIN', 'LOGOUT', 'FAILED_LOGIN'].includes(log.action)) return false;
        } else if (log.action !== actionFilter) {
          return false;
        }
      }
      if (entityFilter !== 'ALL' && log.entity_type !== entityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${log.summary || ''} ${log.user_full_name || ''} ${log.username || ''} ${log.entity_type || ''} ${log.entity_id || ''} ${log.branch_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, actionFilter, entityFilter, searchQuery]);

  const stats = useMemo(() => ({
    total: auditLogs.length,
    creates: auditLogs.filter((l) => l.action === 'CREATE').length,
    updates: auditLogs.filter((l) => l.action === 'UPDATE' || l.action === 'APPROVE').length,
    deletes: auditLogs.filter((l) => l.action === 'DELETE').length,
    auths: auditLogs.filter((l) => ['LOGIN', 'LOGOUT', 'FAILED_LOGIN'].includes(l.action)).length
  }), [auditLogs]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-900 p-10 text-center max-w-xl mx-auto my-8 space-y-3">
        <Lock className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-black text-slate-900 dark:text-white">
          Super Admin Restricted Governance Console
        </h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          System-wide Edit, Update, Delete Audit Trails and Official Version Release Publishing are strictly restricted to <strong>HQ Super Admin</strong> accounts per SLA Data Governance rules.
        </p>
      </div>
    );
  }

  const getActionBadge = (action) => {
    switch (action) {
      case 'CREATE':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300';
      case 'UPDATE':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300';
      case 'DELETE':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300';
      case 'PAYMENT':
      case 'APPROVE':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-300';
      case 'FAILED_LOGIN':
        return 'bg-red-200 text-red-900 dark:bg-red-950 dark:text-red-200 border-red-400';
      default:
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300';
    }
  };

  const handleExportAuditJson = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Al_Rabeeh_Audit_Logs_v${appVersion}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredLogs.length} audit log records.`, 'success');
  };

  const handlePublishReleaseSubmit = async (e) => {
    e.preventDefault();
    const validChanges = relChangeItems.filter((c) => c.text.trim() !== '');
    if (!relTitle.trim() || validChanges.length === 0) {
      showToast('Please provide a Release Title and at least one Changelog item.', 'error');
      return;
    }

    await publishVersionRelease({
      release_type: relType,
      title: relTitle,
      modules_impacted: relModules,
      changes: validChanges
    });

    setIsReleaseModalOpen(false);
    setRelTitle('');
    setRelChangeItems([{ type: 'MINOR', text: '' }]);
    await loadAuditLogs();
  };

  const toggleModuleTag = (mod) => {
    setRelModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Banner & Sub-Tab Switcher */}
      <div
        style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
        className="rounded-2xl p-5 border-b-4 border-orange-500 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-black uppercase">
              👑 Super Admin Exclusive
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-500 text-white font-mono text-[11px] font-black">
              Active Build: v{appVersion}
            </span>
          </div>
          <h2 className="text-xl font-extrabold">
            Immutable System Audit Trail & Version Control Release Timeline
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Track every moment across all branches (Creates, Edits with Before/After values, Deletions, Logins) & Semantic Releases (Major.Minor.BugFix)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubTab('AUDIT')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'AUDIT'
                ? 'bg-orange-600 text-white shadow-md'
                : 'bg-white/10 hover:bg-white/20 text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Activity, Edit & Delete Logs ({auditLogs.length})</span>
          </button>

          <button
            onClick={() => setSubTab('VERSIONS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'VERSIONS'
                ? 'bg-orange-600 text-white shadow-md'
                : 'bg-white/10 hover:bg-white/20 text-slate-200'
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>Version Timeline (v{appVersion})</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: SUPER ADMIN ACTIVITY, EDIT, UPDATE & DELETE AUDIT LOGS
          ===================================================================== */}
      {subTab === 'AUDIT' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-slate-400">Total Moments</span>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{stats.total}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-emerald-600">Created Records</span>
              <div className="text-xl font-black text-emerald-600 mt-0.5">{stats.creates}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-amber-600">Edits & Updates</span>
              <div className="text-xl font-black text-amber-600 mt-0.5">{stats.updates}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-rose-600">Deleted Records</span>
              <div className="text-xl font-black text-rose-600 mt-0.5">{stats.deletes}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase text-purple-600">Login / Auth Events</span>
              <div className="text-xl font-black text-purple-600 mt-0.5">{stats.auths}</div>
            </div>
          </div>

          {/* Filter & Export Controls */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'ALL', label: 'All Events' },
                { id: 'CREATE', label: '➕ Creates' },
                { id: 'UPDATE', label: '✏️ Edits / Updates' },
                { id: 'DELETE', label: '🗑️ Deletes' },
                { id: 'PAYMENT', label: '💳 Payments' },
                { id: 'AUTH', label: '🔐 Logins / Logouts' }
              ].map((btn) => (
                <button
                  key={btn.id}
                  onClick={() => setActionFilter(btn.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    actionFilter === btn.id
                      ? 'bg-[#0a2540] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {btn.label}
                </button>
              ))}

              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value="ALL">All Modules</option>
                <option value="patients">Patients</option>
                <option value="appointments">Calendar Appointments</option>
                <option value="case_files">Dental & Ortho Case Files</option>
                <option value="treatment_plans">Treatment Plans</option>
                <option value="treatment_sittings">Multi-Sittings</option>
                <option value="follow_ups">Follow-ups</option>
                <option value="collections">Collections / Receipts</option>
                <option value="vitals">Vitals</option>
                <option value="attachments">Attachments</option>
                <option value="users">Staff Users</option>
                <option value="branches">Branches</option>
                <option value="version_releases">Version Releases</option>
                <option value="auth">Authentication</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search user, summary, record ID..."
                  className="pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs w-56"
                />
              </div>
              <button
                onClick={loadAuditLogs}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 cursor-pointer"
                title="Refresh Logs"
              >
                <RefreshCw className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>
              <button
                onClick={handleExportAuditJson}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>

          {/* Audit Logs Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  style={{ background: 'var(--brand-menu-bg)', color: 'var(--brand-menu-text)' }}
                  className="uppercase text-[11px] font-bold"
                >
                  <tr>
                    <th className="py-3 px-4">Date & Exact Timestamp</th>
                    <th className="py-3 px-4">Staff Actor & Role</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Module</th>
                    <th className="py-3 px-4">Activity Summary & Field Changes</th>
                    <th className="py-3 px-4">Version</th>
                    <th className="py-3 px-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        No audit log entries match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedLog(log)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{log.user_full_name}</div>
                          <div className="text-[10px] text-slate-500">
                            @{log.username} • {log.user_role} • {log.branch_name}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${getActionBadge(log.action)}`}>
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-400">
                          {log.entity_type}
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {log.summary}
                          </div>
                          {log.changed_fields?.length > 0 && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold mt-0.5 truncate">
                              Changed fields ({log.changed_fields.length}): {log.changed_fields.map((d) => d.field).join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] font-bold text-orange-600">
                          v{log.app_version || '1.0.0'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
                            <Eye className="w-3.5 h-3.5" /> Diff
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: VERSION CONTROL & SEMANTIC RELEASE TIMELINE (v1.0.0+)
          ===================================================================== */}
      {subTab === 'VERSIONS' && (
        <div className="space-y-4">
          {/* Semantic Versioning Architecture Header */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-orange-500" />
                Semantic Versioning Standard: <span className="font-mono text-orange-600">MAJOR . MINOR . BUG_FIX</span>
              </h3>
              <p className="text-xs text-slate-500">
                Current Production Version: <strong className="font-mono text-slate-900 dark:text-white">v{appVersion}</strong> • Every architectural release, feature addition, and bug fix is stamped with date, time, and author.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-bold">
                <span className="px-2.5 py-0.5 rounded bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
                  1st Digit = MAJOR (Core Milestone / Architecture)
                </span>
                <span className="px-2.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                  2nd Digit = MINOR (New Feature / Enhancement)
                </span>
                <span className="px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  3rd Digit = PATCH (Bug Fix / Hotfix)
                </span>
              </div>
            </div>

            <button
              onClick={() => setIsReleaseModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white text-xs font-extrabold flex items-center gap-2 shadow-md cursor-pointer shrink-0"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Log New Version Release</span>
            </button>
          </div>

          {/* Vertical Release Timeline */}
          <div className="space-y-4">
            {versionReleases.map((rel, index) => {
              const isLatest = index === 0;
              return (
                <div
                  key={rel.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border p-6 shadow-xs relative ${
                    isLatest
                      ? 'border-orange-500 ring-2 ring-orange-500/15'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-1 rounded-xl bg-[#0a2540] text-white font-mono text-sm font-black">
                          v{rel.version}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          rel.release_type === 'MAJOR'
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300'
                            : rel.release_type === 'MINOR'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                        }`}>
                          {rel.release_type} RELEASE
                        </span>
                        {isLatest && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                            ACTIVE BUILD
                          </span>
                        )}
                      </div>
                      <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-2">
                        {rel.title}
                      </h4>
                    </div>

                    <div className="text-xs text-slate-500 text-right">
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-200 flex items-center justify-end gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-orange-500" />
                        {formatDateTime(rel.released_at)}
                      </div>
                      <div className="mt-0.5">Published by: <strong>{rel.released_by}</strong></div>
                    </div>
                  </div>

                  {/* Impacted Modules */}
                  {rel.modules_impacted?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 my-3">
                      {rel.modules_impacted.map((m) => (
                        <span key={m} className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                          {m}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Itemized Changelog */}
                  <ul className="space-y-2 mt-3">
                    {(rel.changes || []).map((chg, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0 mt-0.5 ${
                          chg.type === 'MAJOR'
                            ? 'bg-orange-100 text-orange-800'
                            : chg.type === 'BUG_FIX'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-blue-100 text-blue-800'
                        }`}>
                          {chg.type || 'CHANGE'}
                        </span>
                        <span>{chg.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL A: AUDIT DIFF & SNAPSHOT INSPECTOR */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${getActionBadge(selectedLog.action)}`}>
                    {selectedLog.action}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{formatDateTime(selectedLog.timestamp)}</span>
                  <span className="font-mono text-xs font-bold text-orange-600">v{selectedLog.app_version}</span>
                </div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white mt-1.5">
                  {selectedLog.summary}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Actor: <strong>{selectedLog.user_full_name}</strong> (@{selectedLog.username} • {selectedLog.user_role}) • Branch: {selectedLog.branch_name} • Entity ID: <span className="font-mono">{selectedLog.entity_id}</span>
                </p>
              </div>
              <button onClick={() => setSelectedLog(null)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Field-Level Before vs After Diff Table for Updates */}
            {selectedLog.changed_fields?.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase text-amber-600">
                  Exact Field-by-Field Modifications ({selectedLog.changed_fields.length})
                </h4>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 font-bold">
                      <tr>
                        <th className="py-2 px-3">Field Name</th>
                        <th className="py-2 px-3 text-rose-600">Previous Value (Before)</th>
                        <th className="py-2 px-3 text-emerald-600">Updated Value (After)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                      {selectedLog.changed_fields.map((d, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-200">{d.field}</td>
                          <td className="py-2 px-3 bg-rose-50/50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 break-all">
                            {typeof d.before === 'object' ? JSON.stringify(d.before) : String(d.before ?? 'null')}
                          </td>
                          <td className="py-2 px-3 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 break-all">
                            {typeof d.after === 'object' ? JSON.stringify(d.after) : String(d.after ?? 'null')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Full Before & After JSON Snapshots */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {selectedLog.before_data && (
                <div>
                  <span className="font-extrabold uppercase text-[10px] text-rose-600 block mb-1">
                    Before / Deleted Record Snapshot
                  </span>
                  <pre className="p-3 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-64">
                    {JSON.stringify(selectedLog.before_data, null, 2)}
                  </pre>
                </div>
              )}
              {selectedLog.after_data && (
                <div className={selectedLog.before_data ? '' : 'md:col-span-2'}>
                  <span className="font-extrabold uppercase text-[10px] text-emerald-600 block mb-1">
                    After / Created Record Snapshot
                  </span>
                  <pre className="p-3 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-64">
                    {JSON.stringify(selectedLog.after_data, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={() => setSelectedLog(null)} className="px-5 py-2 rounded-xl bg-[#0a2540] text-white text-xs font-extrabold cursor-pointer">
                Close Audit Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL B: PUBLISH NEW SEMANTIC VERSION RELEASE */}
      {isReleaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                  Publish Official Application Version Release
                </h3>
                <p className="text-xs text-slate-500">
                  Current: <strong className="font-mono">v{appVersion}</strong> → Next Calculated Version:{' '}
                  <strong className="font-mono text-orange-600">v{nextVersionPreview}</strong>
                </p>
              </div>
              <button onClick={() => setIsReleaseModalOpen(false)} className="cursor-pointer"><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handlePublishReleaseSubmit} className="space-y-4">
              {/* Release Type Selector */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'MAJOR', title: 'MAJOR Release', sub: 'Core Milestone (X.0.0)' },
                  { id: 'MINOR', title: 'MINOR Update', sub: 'New Feature (1.X.0)' },
                  { id: 'BUG_FIX', title: 'BUG FIX / Patch', sub: 'Defect Fix (1.0.X)' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRelType(opt.id)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      relType === opt.id
                        ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-500 ring-2 ring-orange-500/20'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="font-extrabold text-xs text-slate-900 dark:text-white">{opt.title}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Release Headline / Summary *</label>
                <input
                  type="text"
                  required
                  value={relTitle}
                  onChange={(e) => setRelTitle(e.target.value)}
                  placeholder="e.g. Ortho Multi-Sitting Enhancement & Receipt Print Fix"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>

              {/* Impacted Modules */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Impacted Modules</label>
                <div className="flex flex-wrap gap-1.5">
                  {MODULE_OPTIONS.map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => toggleModuleTag(mod)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        relModules.includes(mod)
                          ? 'bg-[#0a2540] text-white border-[#0a2540]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {mod}
                    </button>
                  ))}
                </div>
              </div>

              {/* Itemized Changes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase text-slate-500">Itemized Changes Tracked in Release *</label>
                  <button
                    type="button"
                    onClick={() => setRelChangeItems([...relChangeItems, { type: relType, text: '' }])}
                    className="text-xs font-extrabold text-orange-600 hover:underline cursor-pointer"
                  >
                    + Add Change Line
                  </button>
                </div>
                {relChangeItems.map((item, idx) => (
                  <div key={idx} className="flex gap-2">
                    <select
                      value={item.type}
                      onChange={(e) => {
                        const copy = [...relChangeItems];
                        copy[idx].type = e.target.value;
                        setRelChangeItems(copy);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    >
                      <option value="MAJOR">MAJOR</option>
                      <option value="MINOR">MINOR</option>
                      <option value="BUG_FIX">BUG_FIX</option>
                    </select>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => {
                        const copy = [...relChangeItems];
                        copy[idx].text = e.target.value;
                        setRelChangeItems(copy);
                      }}
                      placeholder="Describe exact feature, update, or bug fix..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setIsReleaseModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer">
                  Stamp & Publish v{nextVersionPreview}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
