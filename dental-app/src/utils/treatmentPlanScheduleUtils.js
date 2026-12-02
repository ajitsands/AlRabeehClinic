// ============================================================================
// MASTER TREATMENT PLAN CATALOG, PER-SITTING SCHEDULE & UNSCHEDULED POOL ENGINE
// Shared across Plans & Services Catalog, Case Manager, Follow-Ups Pool & Dashboard
// ============================================================================

export const DEFAULT_TREATMENT_PLAN_CATALOG = [
  {
    id: 'tpl-rct-3',
    name: 'Root Canal Treatment — Anterior / Premolar',
    specialty: 'DENTAL',
    sittings: 3,
    defaultFee: 95.0,
    intervalDays: 7,
    is_active: true,
    description: 'Complete 3-sitting endodontic therapy from access opening to final obturation.',
    stages: [
      'Sitting 1: Access Opening, Pulp Extirpation & Working Length',
      'Sitting 2: Rotary Biomechanical Preparation (BMP) & Intracanal Dressing',
      'Sitting 3: Master Cone Verification & Final Obturation'
    ]
  },
  {
    id: 'tpl-rct-4',
    name: 'Molar Root Canal + Core Build-Up',
    specialty: 'DENTAL',
    sittings: 4,
    defaultFee: 135.0,
    intervalDays: 7,
    is_active: true,
    description: '4-sitting molar root canal therapy including post-endodontic composite core build-up.',
    stages: [
      'Sitting 1: Access Cavity, 4-Canal Localization & Working Length',
      'Sitting 2: Rotary Biomechanical Preparation (BMP) & Ca(OH)2 Medicament',
      'Sitting 3: Master Cone Radiograph & Bioceramic Obturation',
      'Sitting 4: Post-Endodontic Composite Core Build-Up & Crown Prep'
    ]
  },
  {
    id: 'tpl-implant-3',
    name: 'Titanium Dental Implant + Zirconia Crown',
    specialty: 'DENTAL',
    sittings: 3,
    defaultFee: 380.0,
    intervalDays: 30,
    is_active: true,
    description: 'Surgical implant fixture placement, osseointegration scan, and final Zirconia crown.',
    stages: [
      'Sitting 1: Surgical Implant Fixture Placement & Primary Stability Check',
      'Sitting 2: Osseointegration Check, Healing Collar & 3D Digital Scan',
      'Sitting 3: Custom Abutment Torque & Final Zirconia Crown Delivery'
    ]
  },
  {
    id: 'tpl-crown-2',
    name: 'Zirconia / Porcelain Crown or Bridge',
    specialty: 'DENTAL',
    sittings: 2,
    defaultFee: 110.0,
    intervalDays: 7,
    is_active: true,
    description: '2-sitting tooth preparation, digital/silicone impression, trial fit, and permanent cementation.',
    stages: [
      'Sitting 1: Tooth Preparation, Shade Selection, Impression & Temp Crown',
      'Sitting 2: Crown Fit/Occlusion Trial & Permanent Resin Cementation'
    ]
  },
  {
    id: 'tpl-single-1',
    name: 'Single-Sitting Restoration / Scaling Plan',
    specialty: 'DENTAL',
    sittings: 1,
    defaultFee: 30.0,
    intervalDays: 0,
    is_active: true,
    description: 'Single-visit composite restoration, ultrasonic scaling, or routine extraction plan.',
    stages: [
      'Sitting 1: Complete Clinical Procedure & Post-Op Review'
    ]
  },
  {
    id: 'tpl-ortho-12',
    name: 'Fixed Metal Braces — Full Arch Orthodontics',
    specialty: 'ORTHO',
    sittings: 12,
    defaultFee: 650.0,
    intervalDays: 28,
    is_active: true,
    description: 'Comprehensive 12-sitting upper & lower fixed orthodontic appliance progression and retainers.',
    stages: [
      'Sitting 1: Upper & Lower Bracket Bonding + 0.012 NiTi Initial Archwire',
      'Sitting 2: Leveling & Alignment — 0.014 NiTi Wire Progression',
      'Sitting 3: Alignment Review — 0.016 x 0.022 NiTi Wire',
      'Sitting 4: Working Archwire — 0.017 x 0.025 SS & Lacebacks',
      'Sitting 5: Space Closure & Elastomeric Power Chain',
      'Sitting 6: Intermaxillary Elastics & Bite Relationship Correction',
      'Sitting 7: Midline & Arch Coordination Check',
      'Sitting 8: Root Parallelism Check & Bracket Repositioning',
      'Sitting 9: Finishing & Torque Expression Sitting',
      'Sitting 10: Settling Elastics & Occlusal Intercuspation',
      'Sitting 11: Debonding, Enamel Polishing & Retainer Impression',
      'Sitting 12: Final Retainer Delivery & Stability Review'
    ]
  },
  {
    id: 'tpl-ortho-aligner-10',
    name: 'Clear Invisible Aligners / Ceramic Ortho',
    specialty: 'ORTHO',
    sittings: 10,
    defaultFee: 950.0,
    intervalDays: 28,
    is_active: true,
    description: '10-sitting clear aligner tray progression with enamel attachments, IPR, and Vivera retainers.',
    stages: Array.from({ length: 10 }, (_, i) =>
      i === 0
        ? 'Sitting 1: Enamel Attachments, IPR & Aligner Trays #1–#3 Delivery'
        : i === 9
        ? 'Sitting 10: Refinement Check, Attachment Removal & Vivera Retainers'
        : `Sitting ${i + 1}: Aligner Tracking Audit & Next Tray Batch Delivery`
    )
  }
];

export function getTreatmentPlanCatalog(settings = {}) {
  if (Array.isArray(settings?.treatment_plan_catalog) && settings.treatment_plan_catalog.length > 0) {
    return settings.treatment_plan_catalog;
  }
  return DEFAULT_TREATMENT_PLAN_CATALOG;
}

export function addDaysToIsoDate(baseDateStr, daysToAdd = 0) {
  if (!baseDateStr) return '';
  const parts = String(baseDateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  d.setDate(d.getDate() + Number(daysToAdd || 0));
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function generateAutoSittingDates(startDateStr, sittingCount = 1, intervalDays = 7) {
  const count = Math.max(1, Number(sittingCount) || 1);
  if (!startDateStr) {
    return Array.from({ length: count }, () => '');
  }
  const step = Math.max(0, Number(intervalDays) || 0);
  return Array.from({ length: count }, (_, idx) =>
    idx === 0 ? startDateStr : step > 0 ? addDaysToIsoDate(startDateStr, idx * step) : ''
  );
}

// Keep leading "Sitting X:" or "Sitting X of Y:" labels aligned when chronological re-sequencing shifts numbers
export function normalizeStageTitleSittingPrefix(stageTitle = '', newSittingNumber = 1, newTotalSittings = 1) {
  const raw = String(stageTitle || '').trim();
  if (!raw) return `Sitting ${newSittingNumber}`;
  if (/^Sitting\s+\d+\s+of\s+\d+\s*:/i.test(raw)) {
    return raw.replace(/^Sitting\s+\d+\s+of\s+\d+\s*:/i, `Sitting ${newSittingNumber} of ${newTotalSittings}:`);
  }
  if (/^Sitting\s+\d+\s*:/i.test(raw)) {
    return raw.replace(/^Sitting\s+\d+\s*:/i, `Sitting ${newSittingNumber}:`);
  }
  return raw;
}

/**
 * Chronologically order all sittings of a Treatment Plan so that:
 * 1. Any consecutive COMPLETED sittings starting from #1 remain fixed at #1..#m.
 * 2. All remaining sittings with dates (scheduled_date or completed_date) are sorted in ascending chronological order —
 *    so scheduling/inserting a sitting between two existing dates ALWAYS places it between those dates (never after the last sitting!).
 * 3. Undated core sittings that precede all dated sittings stay ahead of them; undated newly added/trailing sittings stay at the end.
 */
export function orderPlanSittingsChronologically(sittingsArray = []) {
  if (!Array.isArray(sittingsArray) || sittingsArray.length === 0) return [];

  const initialSorted = [...sittingsArray].sort((a, b) => {
    const aNew = a._isNewlyInserted ? 1 : 0;
    const bNew = b._isNewlyInserted ? 1 : 0;
    const numDiff = Number(a.sitting_number || 9999) - Number(b.sitting_number || 9999);
    if (numDiff !== 0) return numDiff;
    return aNew - bNew;
  });

  // 1. Preserve consecutive completed prefix from #1 (already finished in valid sequential order)
  const completedPrefix = [];
  let idx = 0;
  while (
    idx < initialSorted.length &&
    initialSorted[idx].status === 'COMPLETED' &&
    !initialSorted[idx]._isNewlyInserted
  ) {
    completedPrefix.push(initialSorted[idx]);
    idx += 1;
  }

  // Also ensure consecutive completed prefix itself is non-decreasing if multiple completed dates exist
  const remaining = initialSorted.slice(idx);

  const getEffectiveDate = (s) => {
    const d = s.scheduled_date || (s.status === 'COMPLETED' ? s.completed_date : '') || '';
    return String(d).trim();
  };

  const datedRemaining = remaining
    .filter((s) => Boolean(getEffectiveDate(s)))
    .sort((a, b) => {
      const da = getEffectiveDate(a);
      const dbStr = getEffectiveDate(b);
      const cmp = da.localeCompare(dbStr);
      if (cmp !== 0) return cmp;
      const aNew = a._isNewlyInserted ? 1 : 0;
      const bNew = b._isNewlyInserted ? 1 : 0;
      if (aNew !== bNew) return aNew - bNew;
      return Number(a.sitting_number || 9999) - Number(b.sitting_number || 9999);
    });

  const undatedRemaining = remaining.filter((s) => !getEffectiveDate(s));
  const minDatedNum =
    datedRemaining.length > 0
      ? Math.min(...datedRemaining.map((s) => Number(s.sitting_number || 9999)))
      : Infinity;

  const leadingUndated = undatedRemaining.filter(
    (s) => !s.added_by_doctor_at && !s._isNewlyInserted && Number(s.sitting_number || 9999) < minDatedNum
  );
  const trailingUndated = undatedRemaining.filter((s) => !leadingUndated.includes(s));

  const merged = [...completedPrefix, ...leadingUndated, ...datedRemaining, ...trailingUndated];
  const totalCount = merged.length;

  return merged.map((sit, i) => {
    const newNum = i + 1;
    const { _isNewlyInserted, ...cleanSit } = sit;
    return {
      ...cleanSit,
      sitting_number: newNum,
      total_sittings: totalCount,
      stage_title: normalizeStageTitleSittingPrefix(cleanSit.stage_title, newNum, totalCount)
    };
  });
}

// Live preview helper for the "+ Add / Insert Sitting" modal so Doctor sees exact Sitting # before saving
export function previewInsertedSittingPosition(existingSittings = [], candidateScheduledDate = '') {
  const tempId = '__preview_new_sitting__';
  const simulated = [
    ...existingSittings,
    {
      id: tempId,
      sitting_number: existingSittings.length + 1,
      stage_title: 'New Sitting',
      status: candidateScheduledDate ? 'SCHEDULED' : 'PENDING',
      scheduled_date: candidateScheduledDate || null,
      added_by_doctor_at: new Date().toISOString(),
      _isNewlyInserted: true
    }
  ];
  const ordered = orderPlanSittingsChronologically(simulated);
  const posIdx = ordered.findIndex((s) => s.id === tempId);
  const prevSit = posIdx > 0 ? ordered[posIdx - 1] : null;
  const nextSit = posIdx >= 0 && posIdx + 1 < ordered.length ? ordered[posIdx + 1] : null;
  return {
    insertedNumber: posIdx >= 0 ? posIdx + 1 : ordered.length,
    newTotal: ordered.length,
    prevSitting: prevSit,
    nextSitting: nextSit
  };
}

/**
 * Validate whether targetSitting is allowed to be marked COMPLETED.
 * Rule: A Doctor CANNOT complete a sitting if ANY earlier sequential sitting OR ANY earlier-dated sitting
 * in the same Treatment Plan is still unfinished (PENDING / SCHEDULED / IN_PROGRESS / MISSED).
 */
export function validateSittingCompletionOrder(
  targetSitting,
  allPlanSittings = [],
  candidateScheduledDate = undefined,
  candidateCompletedDate = undefined
) {
  if (!targetSitting) {
    return { canComplete: false, blockingSittings: [], primaryBlocker: null, resolvedNumber: 1, reason: 'Invalid sitting.' };
  }
  // If already completed previously, editing notes under Admin Unlock is allowed
  if (targetSitting.status === 'COMPLETED') {
    return {
      canComplete: true,
      blockingSittings: [],
      primaryBlocker: null,
      resolvedNumber: targetSitting.sitting_number,
      reason: ''
    };
  }

  const effectiveSchedDate =
    candidateScheduledDate !== undefined
      ? candidateScheduledDate
        ? String(candidateScheduledDate).trim()
        : null
      : targetSitting.scheduled_date || null;

  const simulated = allPlanSittings.map((s) =>
    s.id === targetSitting.id
      ? {
          ...s,
          scheduled_date: effectiveSchedDate,
          status: effectiveSchedDate ? 'SCHEDULED' : 'PENDING'
        }
      : s
  );

  const ordered = orderPlanSittingsChronologically(simulated);
  const targetIdx = ordered.findIndex((s) => s.id === targetSitting.id);
  const resolvedNumber = targetIdx >= 0 ? targetIdx + 1 : targetSitting.sitting_number;

  const compareDate = String(
    effectiveSchedDate || candidateCompletedDate || targetSitting.completed_date || ''
  ).trim();

  const blockersMap = new Map();

  // 1. Every sitting positioned before targetSitting in chronological order must already be COMPLETED
  if (targetIdx > 0) {
    for (let i = 0; i < targetIdx; i++) {
      const earlier = ordered[i];
      if (earlier.status !== 'COMPLETED') {
        blockersMap.set(earlier.id, earlier);
      }
    }
  }

  // 2. Also check any unfinished sitting with an explicitly earlier scheduled_date than compareDate
  if (compareDate) {
    ordered.forEach((other) => {
      if (other.id === targetSitting.id || other.status === 'COMPLETED') return;
      const otherDate = String(other.scheduled_date || '').trim();
      if (otherDate && otherDate < compareDate) {
        blockersMap.set(other.id, other);
      }
    });
  }

  const blockingSittings = Array.from(blockersMap.values()).sort(
    (a, b) => Number(a.sitting_number || 0) - Number(b.sitting_number || 0)
  );

  if (blockingSittings.length > 0) {
    const first = blockingSittings[0];
    const dateNote = first.scheduled_date ? ` (Scheduled: ${first.scheduled_date})` : ' (Unscheduled)';
    const reason = `Cannot complete Sitting #${resolvedNumber} until previous Sitting #${first.sitting_number} ("${first.stage_title}"${dateNote} — ${first.status}) is completed first.`;
    return {
      canComplete: false,
      blockingSittings,
      primaryBlocker: first,
      resolvedNumber,
      reason
    };
  }

  return {
    canComplete: true,
    blockingSittings: [],
    primaryBlocker: null,
    resolvedNumber,
    reason: ''
  };
}

// Re-sequence all sittings of a Treatment Plan in Dexie DB chronologically and re-sync Follow-Ups + Parent Plan
export async function resequencePlanSittingsAndSync({ planId, db, syncEngine }) {
  if (!planId || !db) return [];
  const planRecord = await db.treatment_plans.get(planId);
  const rawSits = await db.treatment_sittings.where('treatment_plan_id').equals(planId).toArray();
  if (!rawSits.length) return [];

  const nowIso = new Date().toISOString();
  const orderedSits = orderPlanSittingsChronologically(rawSits);

  const rawById = {};
  rawSits.forEach((s) => {
    rawById[s.id] = s;
  });

  const changedSits = [];
  for (const sit of orderedSits) {
    const prev = rawById[sit.id];
    if (
      !prev ||
      prev.sitting_number !== sit.sitting_number ||
      prev.total_sittings !== sit.total_sittings ||
      prev.stage_title !== sit.stage_title
    ) {
      const updated = { ...sit, updated_at: nowIso };
      changedSits.push(updated);
    }
  }

  if (changedSits.length > 0) {
    await db.treatment_sittings.bulkPut(changedSits);
    if (syncEngine) {
      for (const s of changedSits) {
        await syncEngine.queueChange('treatment_sittings', s.id, 'UPDATE', s);
      }
    }
  }

  if (planRecord) {
    const doneCount = orderedSits.filter((s) => s.status === 'COMPLETED').length;
    const totalCount = orderedSits.length;
    const allFinished = totalCount > 0 && doneCount >= totalCount;
    const nextClinicalStatus = planRecord.is_disabled
      ? 'DISABLED'
      : allFinished
        ? 'COMPLETED'
        : doneCount > 0 || planRecord.approval_status === 'APPROVED'
          ? 'IN_PROGRESS'
          : 'NOT_STARTED';

    const updatedPlan = {
      ...planRecord,
      total_sittings: totalCount,
      completed_sittings: doneCount,
      stage_templates: orderedSits.map((s) => s.stage_title),
      planned_sitting_dates: orderedSits.map((s) => s.scheduled_date || ''),
      clinical_status: nextClinicalStatus,
      updated_at: nowIso
    };
    await db.treatment_plans.put(updatedPlan);
    if (syncEngine) {
      await syncEngine.queueChange('treatment_plans', updatedPlan.id, 'UPDATE', updatedPlan);
    }

    // Keep Caller Follow-Ups & Plan Schedule Overview synchronized with the chronological sitting numbers!
    const planScheduleOverview = orderedSits.map((s) => ({
      sitting_number: s.sitting_number,
      stage_title: s.stage_title,
      scheduled_date: s.scheduled_date || null,
      status: s.status
    }));
    const scheduledSummaryText = orderedSits
      .map((s) => `S${s.sitting_number}: ${s.scheduled_date || (s.status === 'COMPLETED' ? s.completed_date || 'Done' : 'Unscheduled')}`)
      .join(' | ');

    const allFollowUps = await db.follow_ups.where('treatment_plan_id').equals(planId).toArray();
    const fupBySittingId = {};
    allFollowUps.forEach((f) => {
      if (f.sitting_id) fupBySittingId[f.sitting_id] = f;
    });

    for (const s of orderedSits) {
      const existingFup = fupBySittingId[s.id];
      if (s.status === 'COMPLETED') {
        if (existingFup && existingFup.status !== 'COMPLETED' && existingFup.status !== 'BOOKED') {
          const closedFup = { ...existingFup, status: 'COMPLETED', plan_schedule_overview: planScheduleOverview, updated_at: nowIso };
          await db.follow_ups.put(closedFup);
          if (syncEngine) await syncEngine.queueChange('follow_ups', closedFup.id, 'UPDATE', closedFup);
        }
        continue;
      }

      if (s.scheduled_date) {
        const fupId = existingFup?.id || `fup-${planRecord.id}-${s.id}`;
        const fupRec = {
          ...(existingFup || {}),
          id: fupId,
          patient_id: planRecord.patient_id,
          case_file_id: planRecord.case_file_id,
          treatment_plan_id: planRecord.id,
          sitting_id: s.id,
          doctor_id: planRecord.doctor_id,
          branch_id: planRecord.branch_id,
          specialty: planRecord.specialty,
          due_date: s.scheduled_date,
          next_call_date: existingFup?.next_call_date || s.scheduled_date,
          next_call_time: existingFup?.next_call_time || '10:00',
          priority_level: existingFup?.priority_level || (s.sitting_number === 1 ? 'HIGH' : 'NORMAL'),
          priority_reason: `Plan ${planRecord.plan_number} Sitting ${s.sitting_number}/${totalCount} Due`,
          reason: `Sitting ${s.sitting_number} of ${totalCount}: ${s.stage_title} (${planRecord.title})`,
          status: existingFup?.status === 'BOOKED' ? 'BOOKED' : 'PENDING',
          call_outcome: existingFup?.call_outcome || 'NOT_CALLED',
          doctor_notes: `Plan Schedule: ${scheduledSummaryText}`,
          plan_schedule_overview: planScheduleOverview,
          reception_notes: existingFup?.reception_notes || '',
          call_history: existingFup?.call_history || [],
          created_at: existingFup?.created_at || nowIso,
          updated_at: nowIso
        };
        await db.follow_ups.put(fupRec);
        if (syncEngine) {
          await syncEngine.queueChange('follow_ups', fupId, existingFup ? 'UPDATE' : 'INSERT', fupRec);
        }
      }
    }
  }

  return orderedSits;
}

// Create or synchronize sittings AND caller follow-ups for an assigned/updated Treatment Plan
export async function syncPlanSittingsAndFollowUps({
  planRecord,
  stageTitles = [],
  sittingDates = [],
  existingSittings = [],
  db,
  syncEngine
}) {
  const count = Math.max(1, Number(planRecord.total_sittings || 1));
  const perSittingInstallment = Number((Number(planRecord.approved_amount || 0) / count).toFixed(3));
  const nowIso = new Date().toISOString();

  const existingByNumber = {};
  const existingById = {};
  existingSittings.forEach((s) => {
    existingByNumber[s.sitting_number] = s;
    existingById[s.id] = s;
  });

  const draftSittings = [];
  for (let i = 0; i < count; i++) {
    const num = i + 1;
    const prevSit = existingByNumber[num];
    const rawDate = sittingDates[i] ? String(sittingDates[i]).trim() : '';
    const isAlreadyCompleted = prevSit?.status === 'COMPLETED';

    const resolvedDate = isAlreadyCompleted
      ? prevSit.scheduled_date || prevSit.completed_date || rawDate || null
      : rawDate || null;

    const resolvedStatus = isAlreadyCompleted
      ? 'COMPLETED'
      : prevSit?.status === 'IN_PROGRESS'
      ? 'IN_PROGRESS'
      : resolvedDate
      ? 'SCHEDULED'
      : 'PENDING';

    const sit = {
      ...(prevSit || {}),
      id: prevSit?.id || `sit-${planRecord.id}-${num}`,
      treatment_plan_id: planRecord.id,
      case_file_id: planRecord.case_file_id,
      patient_id: planRecord.patient_id,
      doctor_id: planRecord.doctor_id,
      branch_id: planRecord.branch_id,
      specialty: planRecord.specialty,
      sitting_number: num,
      total_sittings: count,
      tooth_numbers: planRecord.procedures?.[0]?.tooth_numbers?.join(', ') || prevSit?.tooth_numbers || '',
      stage_title: stageTitles[i] || prevSit?.stage_title || `Sitting ${num} of ${count}: ${planRecord.title}`,
      status: resolvedStatus,
      scheduled_date: resolvedDate,
      completed_date: prevSit?.completed_date || null,
      doctor_clinical_notes: prevSit?.doctor_clinical_notes || '',
      next_sitting_date: prevSit?.next_sitting_date || null,
      performed_by_doctor_name: prevSit?.performed_by_doctor_name || planRecord.doctor_name,
      planned_installment: prevSit?.planned_installment ?? perSittingInstallment,
      is_billed: Boolean(prevSit?.is_billed),
      process_confirmed: Boolean(prevSit?.process_confirmed),
      created_at: prevSit?.created_at || nowIso,
      updated_at: nowIso
    };
    draftSittings.push(sit);
  }

  // Chronologically order sittings so out-of-order dates never stay after a later sitting!
  const finalSittings = orderPlanSittingsChronologically(draftSittings);

  await db.treatment_sittings.bulkPut(finalSittings);
  for (const s of finalSittings) {
    await syncEngine.queueChange('treatment_sittings', s.id, existingById[s.id] ? 'UPDATE' : 'INSERT', s);
  }

  // Keep parent plan's stage_templates & planned_sitting_dates aligned with chronological order
  await db.treatment_plans.update(planRecord.id, {
    stage_templates: finalSittings.map((s) => s.stage_title),
    planned_sitting_dates: finalSittings.map((s) => s.scheduled_date || ''),
    updated_at: nowIso
  });

  // Build full Plan Schedule Summary so the Caller knows when ALL stages of the plan are due!
  const planScheduleOverview = finalSittings.map((s) => ({
    sitting_number: s.sitting_number,
    stage_title: s.stage_title,
    scheduled_date: s.scheduled_date || null,
    status: s.status
  }));

  const scheduledSummaryText = finalSittings
    .map((s) => `S${s.sitting_number}: ${s.scheduled_date || 'Unscheduled'}`)
    .join(' | ');

  // Sync Follow-Ups for every non-completed sitting that HAS a due/scheduled date!
  const allFollowUps = await db.follow_ups.where('treatment_plan_id').equals(planRecord.id).toArray();
  const fupBySittingId = {};
  allFollowUps.forEach((f) => {
    if (f.sitting_id) fupBySittingId[f.sitting_id] = f;
  });

  for (const s of finalSittings) {
    if (s.status === 'COMPLETED') continue;
    const existingFup = fupBySittingId[s.id];

    if (s.scheduled_date) {
      const fupId = existingFup?.id || `fup-${planRecord.id}-${s.id}`;
      const fupRec = {
        ...(existingFup || {}),
        id: fupId,
        patient_id: planRecord.patient_id,
        case_file_id: planRecord.case_file_id,
        treatment_plan_id: planRecord.id,
        sitting_id: s.id,
        doctor_id: planRecord.doctor_id,
        branch_id: planRecord.branch_id,
        specialty: planRecord.specialty,
        due_date: s.scheduled_date,
        next_call_date: existingFup?.next_call_date || s.scheduled_date,
        next_call_time: existingFup?.next_call_time || '10:00',
        priority_level: existingFup?.priority_level || (s.sitting_number === 1 ? 'HIGH' : 'NORMAL'),
        priority_reason:
          existingFup?.priority_reason ||
          `Plan ${planRecord.plan_number} Sitting ${s.sitting_number}/${count} Due`,
        reason: `Sitting ${s.sitting_number} of ${count}: ${s.stage_title} (${planRecord.title})`,
        status: existingFup?.status === 'BOOKED' ? 'BOOKED' : 'PENDING',
        call_outcome: existingFup?.call_outcome || 'NOT_CALLED',
        doctor_notes: `Plan Schedule: ${scheduledSummaryText}`,
        plan_schedule_overview: planScheduleOverview,
        reception_notes: existingFup?.reception_notes || '',
        call_history: existingFup?.call_history || [],
        created_at: existingFup?.created_at || nowIso,
        updated_at: nowIso
      };
      await db.follow_ups.put(fupRec);
      await syncEngine.queueChange('follow_ups', fupId, existingFup ? 'UPDATE' : 'INSERT', fupRec);
    }
  }

  return { finalSittings, planScheduleOverview };
}

// Compute all Active Treatment Plans that have Unscheduled Sittings (Doctor has NOT specified dates)
export function computeUnscheduledPlanItems({
  plans = [],
  sittings = [],
  patientsMap = {},
  doctorsMap = {},
  activeBranchId = null,
  isSuperAdmin = false
}) {
  const sittingsByPlan = {};
  sittings.forEach((s) => {
    if (!s.treatment_plan_id) return;
    if (!sittingsByPlan[s.treatment_plan_id]) sittingsByPlan[s.treatment_plan_id] = [];
    sittingsByPlan[s.treatment_plan_id].push(s);
  });

  const nowMs = Date.now();
  const result = [];

  plans.forEach((plan) => {
    if (!isSuperAdmin && activeBranchId && plan.branch_id && plan.branch_id !== activeBranchId) return;
    if (
      plan.is_disabled ||
      plan.clinical_status === 'DISABLED' ||
      plan.clinical_status === 'CANCELLED' ||
      plan.clinical_status === 'COMPLETED' ||
      plan.approval_status === 'REJECTED' ||
      plan.approval_status === 'DISABLED'
    ) {
      return;
    }

    const planSits = (sittingsByPlan[plan.id] || []).sort((a, b) => a.sitting_number - b.sitting_number);
    const totalCount = Number(plan.total_sittings || planSits.length || 1);
    const completedSits = planSits.filter((s) => s.status === 'COMPLETED');

    // If all sittings are completed, plan is fully done
    if (planSits.length > 0 && completedSits.length >= totalCount) return;

    const remainingSits = planSits.filter((s) => s.status !== 'COMPLETED');
    const unscheduledSits = remainingSits.filter((s) => !s.scheduled_date || !String(s.scheduled_date).trim());
    const scheduledRemainingSits = remainingSits.filter((s) => s.scheduled_date && String(s.scheduled_date).trim());

    // A plan is in the Unscheduled Pool if:
    // 1. It is SUGGESTED (no sittings generated yet or dates not specified), OR
    // 2. It is APPROVED and has 1+ remaining sittings with NO scheduled_date specified!
    const isSuggestedUnscheduled = plan.approval_status === 'SUGGESTED' || planSits.length === 0;
    const hasMissingDates = isSuggestedUnscheduled || unscheduledSits.length > 0;

    if (!hasMissingDates) return;

    const createdMs = plan.created_at ? new Date(plan.created_at).getTime() : nowMs;
    const daysWaiting = Math.max(0, Math.floor((nowMs - createdMs) / 86400000));
    const pt = patientsMap[plan.patient_id] || null;
    const doc = doctorsMap[plan.doctor_id] || null;

    result.push({
      plan,
      patient: pt,
      doctor: doc,
      doctorName: doc?.name || plan.doctor_name || 'Unassigned Doctor',
      totalSittings: totalCount,
      completedCount: completedSits.length,
      scheduledCount: scheduledRemainingSits.length,
      unscheduledCount: isSuggestedUnscheduled ? totalCount : unscheduledSits.length,
      allUnscheduled: isSuggestedUnscheduled || scheduledRemainingSits.length === 0,
      isSuggestedOnly: isSuggestedUnscheduled,
      nextUnscheduledSitting: unscheduledSits[0] || null,
      sittingsList: planSits,
      daysWaiting
    });
  });

  // Sort: completely unscheduled first, then longest waiting, then highest balance
  return result.sort((a, b) => {
    if (a.allUnscheduled !== b.allUnscheduled) return a.allUnscheduled ? -1 : 1;
    if (b.daysWaiting !== a.daysWaiting) return b.daysWaiting - a.daysWaiting;
    return Number(b.plan.balance_amount || 0) - Number(a.plan.balance_amount || 0);
  });
}
