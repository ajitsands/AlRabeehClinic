// ============================================================================
// CLINICAL MASTERS: DRUG & DENTAL ALLERGIES + MEDICAL ALERTS / CHRONIC ILLNESS
// Stored in settings.allergies_master and settings.medical_alerts_master so
// Super Admin & Branch Admin can manage master tags, and Patient Registration
// can select multiple tags using Select2-style multi-tag pickers.
// ============================================================================

export const DEFAULT_ALLERGIES_MASTER = [
  'Penicillin',
  'Amoxicillin',
  'Latex',
  'Lidocaine / Local Anesthesia',
  'Aspirin / NSAIDs',
  'Ibuprofen',
  'Sulfa Drugs',
  'Codeine / Opioids',
  'Nickel / Dental Metals',
  'Acrylic / Dental Resin',
  'Iodine / Contrast Dye',
  'Chlorhexidine',
  'Epinephrine',
  'Cephalosporins',
  'Erythromycin'
];

export const DEFAULT_MEDICAL_ALERTS_MASTER = [
  'Hypertension (High BP)',
  'Diabetes Mellitus (Type 1 / 2)',
  'Heart Disease / Cardiac Stent',
  'Blood Thinners (Warfarin / Aspirin)',
  'Asthma / Respiratory Disorder',
  'Thyroid Disorder',
  'Pregnancy',
  'Kidney / Renal Disease',
  'Liver Disease / Hepatitis',
  'Epilepsy / Seizures',
  'Osteoporosis (Bisphosphonates)',
  'Bleeding Disorder / Hemophilia',
  'Immunocompromised',
  'Cardiac Pacemaker',
  'Prosthetic Heart Valve'
];

export const DEFAULT_INSURANCE_COMPANIES_MASTER = [
  'GIG Bahrain (Gulf Insurance Group)',
  'Solidarity Bahrain',
  'MedNet Bahrain',
  'NextCare',
  'GlobeMed Bahrain',
  'Bupa Global / Arabia',
  'Takaful International',
  'SNIC Insurance',
  'Cigna Healthcare',
  'Al Hilal Insurance',
  'Other Insurance Provider'
];

export function getInsuranceCompaniesMasterList(settings) {
  if (
    Array.isArray(settings?.insurance_companies_master) &&
    settings.insurance_companies_master.length > 0
  ) {
    return settings.insurance_companies_master;
  }
  return DEFAULT_INSURANCE_COMPANIES_MASTER;
}

export function getAllergiesMasterList(settings) {
  if (Array.isArray(settings?.allergies_master) && settings.allergies_master.length > 0) {
    return settings.allergies_master;
  }
  return DEFAULT_ALLERGIES_MASTER;
}

export function getMedicalAlertsMasterList(settings) {
  if (Array.isArray(settings?.medical_alerts_master) && settings.medical_alerts_master.length > 0) {
    return settings.medical_alerts_master;
  }
  return DEFAULT_MEDICAL_ALERTS_MASTER;
}

/**
 * Convert comma-separated string OR array into clean de-duplicated tag array.
 */
export function parseTagsString(value) {
  if (!value) return [];
  const rawList = Array.isArray(value) ? value : String(value).split(',');
  const seen = new Set();
  const clean = [];
  rawList.forEach((item) => {
    const t = String(item || '').trim();
    if (!t) return;
    const key = t.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(t);
    }
  });
  return clean;
}

/**
 * Serialize tag array back to clean comma-separated string for backwards compatibility
 * across Patient File banners, Case Files, and Search.
 */
export function serializeTagsArray(tags = []) {
  return parseTagsString(tags).join(', ');
}
