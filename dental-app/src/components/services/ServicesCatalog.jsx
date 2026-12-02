import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../../db/indexedDB';
import { useApp } from '../../context/AppContext';
import { syncEngine } from '../../services/syncEngine';
import {
  DEFAULT_TREATMENT_PLAN_CATALOG,
  getTreatmentPlanCatalog
} from '../../utils/treatmentPlanScheduleUtils';
import {
  Sparkles,
  Plus,
  Clock,
  Edit3,
  X,
  Layers,
  Search,
  Filter,
  ArrowUpDown,
  Power,
  CheckCircle2,
  Ban,
  Calendar
} from 'lucide-react';

export default function ServicesCatalog() {
  const { formatCurrency, showToast, settings, updateSettings } = useApp();

  // Top Tab: 'PLANS' (Multi-Sitting & Single-Sitting Treatment Plans) | 'SERVICES' (Individual Procedures)
  const [catalogMode, setCatalogMode] = useState('PLANS');

  // Master Treatment Plan Catalog (Stored in global synced settings)
  const planTemplates = useMemo(() => getTreatmentPlanCatalog(settings), [settings]);
  const [planSearch, setPlanSearch] = useState('');
  const [planSpecialtyFilter, setPlanSpecialtyFilter] = useState('ALL'); // 'ALL' | 'DENTAL' | 'ORTHO'
  const [planStatusFilter, setPlanStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'DISABLED'

  // Add / Edit Master Treatment Plan Modal State
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlanTpl, setEditingPlanTpl] = useState(null);
  const [tplName, setTplName] = useState('');
  const [tplSpecialty, setTplSpecialty] = useState('DENTAL');
  const [tplSittings, setTplSittings] = useState(3);
  const [tplPrice, setTplPrice] = useState(95.0);
  const [tplIntervalDays, setTplIntervalDays] = useState(7);
  const [tplDescription, setTplDescription] = useState('');
  const [tplStages, setTplStages] = useState([
    'Sitting 1: Initial Clinical Preparation',
    'Sitting 2: Intermediate Stage',
    'Sitting 3: Final Completion & Review'
  ]);
  const [tplIsActive, setTplIsActive] = useState(true);

  // Individual Services State
  const [services, setServices] = useState([]);
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedDuration, setSelectedDuration] = useState('ALL');
  const [sortBy, setSortBy] = useState('NAME_ASC');

  // Service Form State
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Diagnostic');
  const [formDuration, setFormDuration] = useState(30);
  const [formSlots, setFormSlots] = useState(1);
  const [formDefaultSittings, setFormDefaultSittings] = useState(1);
  const [formPrice, setFormPrice] = useState(20.0);
  const [formDescription, setFormDescription] = useState('');

  const loadServices = async () => {
    const list = await db.services.toArray();
    setServices(list);
  };

  useEffect(() => {
    loadServices();
  }, []);

  // ============================================================================
  // MASTER TREATMENT PLAN HANDLERS (ADD, EDIT, ENABLE / DISABLE)
  // ============================================================================
  const handleOpenPlanTplModal = (tpl = null) => {
    if (tpl) {
      setEditingPlanTpl(tpl);
      setTplName(tpl.name || '');
      setTplSpecialty(tpl.specialty || 'DENTAL');
      const count = Math.max(1, Number(tpl.sittings || 1));
      setTplSittings(count);
      setTplPrice(Number(tpl.defaultFee || 0));
      setTplIntervalDays(Number(tpl.intervalDays ?? 7));
      setTplDescription(tpl.description || '');
      setTplIsActive(tpl.is_active !== false);
      const baseStages = Array.isArray(tpl.stages) && tpl.stages.length > 0
        ? [...tpl.stages]
        : Array.from({ length: count }, (_, i) => `Sitting ${i + 1}: ${tpl.name} — Stage ${i + 1}`);
      while (baseStages.length < count) {
        baseStages.push(`Sitting ${baseStages.length + 1}: Clinical Stage ${baseStages.length + 1}`);
      }
      setTplStages(baseStages.slice(0, count));
    } else {
      setEditingPlanTpl(null);
      setTplName('');
      setTplSpecialty('DENTAL');
      setTplSittings(3);
      setTplPrice(95.0);
      setTplIntervalDays(7);
      setTplDescription('');
      setTplIsActive(true);
      setTplStages([
        'Sitting 1: Diagnosis, Preparation & Stage 1',
        'Sitting 2: Intermediate Clinical Progression',
        'Sitting 3: Final Delivery / Completion'
      ]);
    }
    setIsPlanModalOpen(true);
  };

  const handleTplSittingsCountChange = (rawCount) => {
    const count = Math.max(1, Math.min(36, Number(rawCount) || 1));
    setTplSittings(count);
    setTplStages((prev) => {
      const next = [...prev];
      while (next.length < count) {
        next.push(
          `Sitting ${next.length + 1}: ${tplName.trim() || 'Clinical Procedure'} — Stage ${next.length + 1}`
        );
      }
      return next.slice(0, count);
    });
  };

  const handleSavePlanTemplate = async (e) => {
    e.preventDefault();
    if (!tplName.trim()) {
      showToast('Please enter a Treatment Plan Name.', 'warning');
      return;
    }

    const count = Math.max(1, Math.min(36, Number(tplSittings) || 1));
    const cleanStages = Array.from({ length: count }, (_, idx) =>
      (tplStages[idx] && tplStages[idx].trim()) ||
      `Sitting ${idx + 1}: ${tplName.trim()} — Stage ${idx + 1}`
    );

    const record = {
      id: editingPlanTpl ? editingPlanTpl.id : `tpl-custom-${Date.now()}`,
      name: tplName.trim(),
      specialty: tplSpecialty,
      sittings: count,
      defaultFee: Number(Number(tplPrice || 0).toFixed(3)),
      intervalDays: Math.max(0, Number(tplIntervalDays) || 0),
      description: tplDescription.trim(),
      stages: cleanStages,
      is_active: tplIsActive,
      updated_at: new Date().toISOString()
    };

    const currentList = [...planTemplates];
    const existingIdx = currentList.findIndex((item) => item.id === record.id);
    if (existingIdx >= 0) {
      currentList[existingIdx] = record;
    } else {
      currentList.unshift(record);
    }

    await updateSettings({ treatment_plan_catalog: currentList });
    setIsPlanModalOpen(false);
    showToast(
      editingPlanTpl
        ? `Treatment Plan "${record.name}" updated!`
        : `New Treatment Plan "${record.name}" (${count} Sitting${count === 1 ? '' : 's'}) added!`,
      'success'
    );
  };

  const handleTogglePlanTemplateActive = async (tpl) => {
    const nextState = tpl.is_active === false;
    const updatedList = planTemplates.map((item) =>
      item.id === tpl.id
        ? { ...item, is_active: nextState, updated_at: new Date().toISOString() }
        : item
    );
    await updateSettings({ treatment_plan_catalog: updatedList });
    showToast(
      `Treatment Plan "${tpl.name}" ${nextState ? 'enabled for patient assignment' : 'disabled (hidden from new assignments)'}.`,
      'info'
    );
  };

  const filteredPlanTemplates = useMemo(() => {
    return planTemplates.filter((tpl) => {
      const isActive = tpl.is_active !== false;
      if (planStatusFilter === 'ACTIVE' && !isActive) return false;
      if (planStatusFilter === 'DISABLED' && isActive) return false;
      if (planSpecialtyFilter !== 'ALL' && tpl.specialty !== planSpecialtyFilter) return false;

      if (planSearch.trim()) {
        const q = planSearch.toLowerCase().trim();
        const hay = `${tpl.name} ${tpl.description || ''} ${tpl.sittings} sittings ${tpl.defaultFee} ${(tpl.stages || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [planTemplates, planStatusFilter, planSpecialtyFilter, planSearch]);

  // ============================================================================
  // INDIVIDUAL SERVICE HANDLERS
  // ============================================================================
  const handleOpenServiceModal = (srv = null) => {
    if (srv) {
      setEditingService(srv);
      setFormName(srv.name);
      setFormCategory(srv.category);
      setFormDuration(srv.default_duration_mins);
      setFormSlots(srv.required_slots);
      setFormDefaultSittings(srv.default_sittings || 1);
      setFormPrice(srv.price);
      setFormDescription(srv.description || '');
    } else {
      setEditingService(null);
      setFormName('');
      setFormCategory('Restorative');
      setFormDuration(30);
      setFormSlots(1);
      setFormDefaultSittings(1);
      setFormPrice(25.0);
      setFormDescription('');
    }
    setIsServiceModalOpen(true);
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    if (!formName) {
      showToast('Please enter Service Name', 'error');
      return;
    }

    const srvData = {
      id: editingService ? editingService.id : `srv-${Date.now()}`,
      name: formName,
      category: formCategory,
      default_duration_mins: Number(formDuration),
      required_slots: Number(formSlots),
      default_sittings: Math.max(1, Number(formDefaultSittings) || 1),
      price: Number(formPrice),
      description: formDescription,
      is_active: editingService ? editingService.is_active !== false : true,
      updated_at: new Date().toISOString()
    };

    if (editingService) {
      await db.services.put(srvData);
      await syncEngine.queueChange('services', srvData.id, 'UPDATE', srvData);
      showToast('Service updated successfully', 'success');
    } else {
      await db.services.add(srvData);
      await syncEngine.queueChange('services', srvData.id, 'INSERT', srvData);
      showToast('New dental service added', 'success');
    }

    setIsServiceModalOpen(false);
    loadServices();
  };

  const handleToggleServiceActive = async (srv) => {
    const updated = { ...srv, is_active: !srv.is_active };
    await db.services.put(updated);
    await syncEngine.queueChange('services', srv.id, 'UPDATE', updated);
    showToast(`Service "${srv.name}" ${updated.is_active ? 'enabled' : 'disabled'}`, 'info');
    loadServices();
  };

  const filteredServices = services
    .filter((srv) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = srv.name && srv.name.toLowerCase().includes(q);
        const categoryMatch = srv.category && srv.category.toLowerCase().includes(q);
        const descMatch = srv.description && srv.description.toLowerCase().includes(q);
        const priceStr = String(srv.price || '');
        const priceFormatted = formatCurrency(srv.price).toLowerCase();
        const priceMatch = priceStr.includes(q) || priceFormatted.includes(q);
        const durationStr = String(srv.default_duration_mins || '');
        const slotStr = String(srv.required_slots || '');
        const durationMatch =
          durationStr.includes(q) ||
          `${durationStr}m`.includes(q) ||
          slotStr === q ||
          `${slotStr} slot`.includes(q);

        if (!nameMatch && !categoryMatch && !descMatch && !priceMatch && !durationMatch) {
          return false;
        }
      }

      if (selectedCategory !== 'ALL' && srv.category !== selectedCategory) return false;
      if (selectedDuration !== 'ALL') {
        if (selectedDuration === '30' && srv.default_duration_mins !== 30) return false;
        if (selectedDuration === '60' && srv.default_duration_mins !== 60) return false;
        if (selectedDuration === '90' && srv.default_duration_mins !== 90) return false;
        if (selectedDuration === '120+' && srv.default_duration_mins < 120) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'PRICE_ASC') return a.price - b.price;
      if (sortBy === 'PRICE_DESC') return b.price - a.price;
      if (sortBy === 'DURATION_ASC') return a.default_duration_mins - b.default_duration_mins;
      if (sortBy === 'DURATION_DESC') return b.default_duration_mins - a.default_duration_mins;
      return a.name.localeCompare(b.name);
    });

  const allCategories = ['ALL', ...Array.from(new Set(services.map((s) => s.category).filter(Boolean)))];

  return (
    <div className="space-y-4">
      {/* Top Mode Header Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
            Master Treatment Plans, Sittings & Services Pricing Catalog
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create, edit, or disable Multi-Sitting / Single-Sitting Treatment Plans (with pricing, number of sittings, stage titles & default intervals) and clinic procedure tariffs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="p-1 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setCatalogMode('PLANS')}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                catalogMode === 'PLANS'
                  ? 'bg-[#1C8DCD] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Treatment Plans ({planTemplates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCatalogMode('SERVICES')}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                catalogMode === 'SERVICES'
                  ? 'bg-[#1C8DCD] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Single Services ({services.length})</span>
            </button>
          </div>

          {catalogMode === 'PLANS' ? (
            <button
              type="button"
              onClick={() => handleOpenPlanTplModal(null)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold text-xs shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Treatment Plan</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenServiceModal(null)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Dental Service</span>
            </button>
          )}
        </div>
      </div>

      {catalogMode === 'PLANS' ? (
        /* =====================================================================
           TAB 1: MASTER TREATMENT PLANS & PRICING CATALOG (ADD, EDIT, DISABLE)
           ===================================================================== */
        <>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'ALL', label: `All Plans (${planTemplates.length})` },
                { id: 'DENTAL', label: `🦷 Dental (${planTemplates.filter((t) => t.specialty !== 'ORTHO').length})` },
                { id: 'ORTHO', label: `😁 Orthodontics (${planTemplates.filter((t) => t.specialty === 'ORTHO').length})` }
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setPlanSpecialtyFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    planSpecialtyFilter === pill.id
                      ? 'bg-[#1C8DCD] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {pill.label}
                </button>
              ))}

              <select
                value={planStatusFilter}
                onChange={(e) => setPlanStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="ALL">Status: All (Active & Disabled)</option>
                <option value="ACTIVE">Active Only ({planTemplates.filter((t) => t.is_active !== false).length})</option>
                <option value="DISABLED">Disabled Only ({planTemplates.filter((t) => t.is_active === false).length})</option>
              </select>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder="Search plan name, price, sittings..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {filteredPlanTemplates.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <Layers className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">No treatment plans match this filter</h3>
              <button
                type="button"
                onClick={() => handleOpenPlanTplModal(null)}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-extrabold cursor-pointer"
              >
                + Create New Treatment Plan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredPlanTemplates.map((tpl) => {
                const isActive = tpl.is_active !== false;
                const perSitting = Number((Number(tpl.defaultFee || 0) / Math.max(1, Number(tpl.sittings || 1))).toFixed(3));

                return (
                  <div
                    key={tpl.id}
                    className={`rounded-2xl p-5 border shadow-xs flex flex-col justify-between transition ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:shadow-md'
                        : 'bg-slate-100/70 dark:bg-slate-900/50 border-dashed border-slate-300 dark:border-slate-700 opacity-75'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            tpl.specialty === 'ORTHO'
                              ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                          }`}
                        >
                          {tpl.specialty === 'ORTHO' ? '😁 ORTHODONTICS' : '🦷 DENTAL / RCT'}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {isActive ? <CheckCircle2 className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          <span>{isActive ? 'ACTIVE' : 'DISABLED'}</span>
                        </span>
                      </div>

                      <div>
                        <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                          {tpl.name}
                        </h3>
                        {tpl.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {tpl.description}
                          </p>
                        )}
                      </div>

                      {/* Pricing, Sittings & Default Interval KPI Box */}
                      <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Price</span>
                          <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                            {formatCurrency(tpl.defaultFee)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">No. of Sittings</span>
                          <span className="font-black text-slate-900 dark:text-white text-sm">
                            {tpl.sittings} {tpl.sittings === 1 ? 'Sitting' : 'Sittings'}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            ~{formatCurrency(perSitting)}/sit
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Interval</span>
                          <span className="font-bold text-[#1C8DCD] dark:text-sky-300 text-xs block mt-0.5">
                            {Number(tpl.intervalDays) > 0 ? `Every ${tpl.intervalDays}d` : 'Dr Specifies'}
                          </span>
                        </div>
                      </div>

                      {/* Stage Preview */}
                      {Array.isArray(tpl.stages) && tpl.stages.length > 0 && (
                        <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 max-h-24 overflow-y-auto pr-1">
                          {tpl.stages.slice(0, 3).map((st, idx) => (
                            <div key={idx} className="truncate font-medium">
                              • {st}
                            </div>
                          ))}
                          {tpl.stages.length > 3 && (
                            <div className="text-[10px] font-bold text-[#1C8DCD]">
                              + {tpl.stages.length - 3} more sitting stages...
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Card Footer: Enable/Disable + Edit */}
                    <div className="flex items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleTogglePlanTemplateActive(tpl)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition cursor-pointer ${
                          isActive
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{isActive ? 'Disable Plan' : 'Enable Plan'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenPlanTplModal(tpl)}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#1C8DCD]" />
                        <span>Edit Plan & Pricing</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* =====================================================================
           TAB 2: INDIVIDUAL DENTAL SERVICES & PROCEDURE TARIFFS
           ===================================================================== */
        <>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by Title (e.g. Root Canal), Price (e.g. 25), Duration (e.g. 30m, 60m)..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs">
                  <Filter className="w-3.5 h-3.5 text-blue-500" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="bg-transparent font-bold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Categories ({services.length})</option>
                    {allCategories.filter((c) => c !== 'ALL').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs">
                  <Clock className="w-3.5 h-3.5 text-indigo-500" />
                  <select
                    value={selectedDuration}
                    onChange={(e) => setSelectedDuration(e.target.value)}
                    className="bg-transparent font-bold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Durations</option>
                    <option value="30">30 mins (1 Slot)</option>
                    <option value="60">60 mins (2 Slots)</option>
                    <option value="90">90 mins (3 Slots)</option>
                    <option value="120+">120+ mins (4+ Slots)</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-transparent font-bold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
                  >
                    <option value="NAME_ASC">Name (A to Z)</option>
                    <option value="PRICE_ASC">Price (Lowest First)</option>
                    <option value="PRICE_DESC">Price (Highest First)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {filteredServices.map((srv) => (
              <div
                key={srv.id}
                className={`rounded-2xl p-4 border shadow-sm flex flex-col justify-between transition-all ${
                  srv.is_active !== false
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:shadow-md'
                    : 'bg-slate-100/70 dark:bg-slate-900/50 border-dashed border-slate-300 dark:border-slate-700 opacity-75'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      {srv.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleServiceActive(srv)}
                      className={`px-2 py-0.5 text-[9px] font-bold rounded-full cursor-pointer ${
                        srv.is_active !== false
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {srv.is_active !== false ? 'Active' : 'Disabled'}
                    </button>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{srv.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {srv.description || 'Standard clinical dental procedure'}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100 dark:border-slate-800 my-3">
                    <div>
                      <span className="text-slate-400 text-[10px] font-bold uppercase block">Sittings & Slots</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {srv.default_sittings || 1} Sit • {srv.required_slots} Slot ({srv.default_duration_mins}m)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] font-bold uppercase block">Standard Fee</span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatCurrency(srv.price)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => handleToggleServiceActive(srv)}
                    className="text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    {srv.is_active !== false ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenServiceModal(srv)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* =====================================================================
          MODAL 1: CREATE / EDIT MASTER TREATMENT PLAN & PRICING
         ===================================================================== */}
      {isPlanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                  {editingPlanTpl ? 'Edit Treatment Plan & Pricing' : 'Create New Master Treatment Plan'}
                </h3>
                <p className="text-xs text-slate-500">
                  Configure total pricing, number of sittings (1 or multi-sitting), stage breakdown, and active status.
                </p>
              </div>
              <button onClick={() => setIsPlanModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlanTemplate} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label className="block font-bold uppercase text-slate-500 mb-1">Treatment Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g. Molar Root Canal + Zirconia Crown (4 Sittings)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-bold uppercase text-slate-500 mb-1">Specialty *</label>
                  <select
                    value={tplSpecialty}
                    onChange={(e) => setTplSpecialty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="DENTAL">🦷 Dental / RCT</option>
                    <option value="ORTHO">😁 Orthodontics</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-sky-50/60 dark:bg-slate-800/60 border border-sky-200/80 dark:border-slate-700">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Total Plan Price (BHD) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    required
                    value={tplPrice}
                    onChange={(e) => setTplPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-black text-sm text-emerald-700 dark:text-emerald-400"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    No. of Sittings (1–36) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    required
                    value={tplSittings}
                    onChange={(e) => handleTplSittingsCountChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-700 font-black text-sm text-orange-700 dark:text-orange-300"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Default Interval (Days)
                  </label>
                  <select
                    value={tplIntervalDays}
                    onChange={(e) => setTplIntervalDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value={0}>0 — Doctor Specifies Dates</option>
                    <option value={3}>Every 3 Days</option>
                    <option value={7}>Every 7 Days (Weekly)</option>
                    <option value={14}>Every 14 Days (Bi-Weekly)</option>
                    <option value={21}>Every 21 Days (3 Weeks)</option>
                    <option value={28}>Every 28 Days (Monthly Ortho)</option>
                    <option value={30}>Every 30 Days</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">Clinical Plan Description</label>
                <input
                  type="text"
                  value={tplDescription}
                  onChange={(e) => setTplDescription(e.target.value)}
                  placeholder="Optional protocol summary..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 max-h-56 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase text-slate-600 dark:text-slate-300">
                    Sitting-by-Sitting Stage Titles ({tplStages.length} Sitting{tplStages.length === 1 ? '' : 's'})
                  </span>
                  <span className="text-[11px] font-mono font-bold text-emerald-600">
                    Est. {formatCurrency(Number(tplPrice || 0) / Math.max(1, Number(tplSittings || 1)))} / Sitting
                  </span>
                </div>
                {tplStages.map((stageText, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 shrink-0">
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={stageText}
                      onChange={(e) => {
                        const copy = [...tplStages];
                        copy[idx] = e.target.value;
                        setTplStages(copy);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplIsActive}
                  onChange={(e) => setTplIsActive(e.target.checked)}
                  className="rounded text-[#1C8DCD]"
                />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Plan is Active & available when Doctors assign Treatment Plans to Patients
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold cursor-pointer"
                >
                  Save Treatment Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: ADD / EDIT INDIVIDUAL DENTAL SERVICE
         ===================================================================== */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {editingService ? 'Edit Dental Service' : 'Add New Dental Service'}
                </h3>
              </div>
              <button onClick={() => setIsServiceModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Service / Procedure Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Scaling & Root Planing"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  >
                    <option value="Diagnostic">Diagnostic</option>
                    <option value="Preventive">Preventive</option>
                    <option value="Restorative">Restorative</option>
                    <option value="Endodontics">Endodontics</option>
                    <option value="Periodontics">Periodontics</option>
                    <option value="Oral Surgery">Oral Surgery</option>
                    <option value="Orthodontics">Orthodontics</option>
                    <option value="Cosmetic">Cosmetic</option>
                    <option value="Implantology">Implantology</option>
                    <option value="Pediatric">Pediatric</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Standard Fee</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">No. of Sittings</label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={formDefaultSittings}
                    onChange={(e) => setFormDefaultSittings(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-blue-50/50 dark:bg-blue-950/20 p-3 rounded-2xl border border-blue-100 dark:border-blue-900">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Required Calendar Slots</label>
                  <select
                    value={formSlots}
                    onChange={(e) => {
                      const count = Number(e.target.value);
                      setFormSlots(count);
                      setFormDuration(count * 30);
                    }}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  >
                    <option value={1}>1 Slot (30 mins)</option>
                    <option value={2}>2 Slots (1 Hour)</option>
                    <option value={3}>3 Slots (1.5 Hours)</option>
                    <option value={4}>4 Slots (2 Hours)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    value={formDuration}
                    onChange={(e) => setFormDuration(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border rounded-xl font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">Procedure Description</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Details of the treatment..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs cursor-pointer"
                >
                  Save Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
