import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Lock,
  Unlock,
  Plus,
  Trash2,
  CheckCircle2,
  Layers,
  Eye,
  EyeOff,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Image as ImageIcon,
  Upload,
  Contrast,
  ChevronLeft,
  ChevronRight,
  X
} from 'lucide-react';

// Adult Permanent FDI Quadrants
export const ADULT_UPPER_RIGHT = ['18', '17', '16', '15', '14', '13', '12', '11'];
export const ADULT_UPPER_LEFT = ['21', '22', '23', '24', '25', '26', '27', '28'];
export const ADULT_LOWER_RIGHT = ['48', '47', '46', '45', '44', '43', '42', '41'];
export const ADULT_LOWER_LEFT = ['31', '32', '33', '34', '35', '36', '37', '38'];

// Pediatric Primary (Deciduous) FDI Quadrants
export const PRIMARY_UPPER_RIGHT = ['55', '54', '53', '52', '51'];
export const PRIMARY_UPPER_LEFT = ['61', '62', '63', '64', '65'];
export const PRIMARY_LOWER_RIGHT = ['85', '84', '83', '82', '81'];
export const PRIMARY_LOWER_LEFT = ['71', '72', '73', '74', '75'];

export const DENTAL_PROCEDURES = [
  { id: 'RCT', label: 'Root Canal Treatment (RCT)', short: 'RCT', color: '#DC2626', bg: '#FEE2E2', defaultAreas: ['ROOT', 'O'] },
  { id: 'CARIES', label: 'Dental Caries / Decay', short: 'Caries', color: '#EA580C', bg: '#FFEDD5', defaultAreas: ['O'] },
  { id: 'FILLING', label: 'Composite / Amalgam Filling', short: 'Filling', color: '#2563EB', bg: '#DBEAFE', defaultAreas: ['O', 'M'] },
  { id: 'CROWN', label: 'Zirconia / PFM Crown', short: 'Crown', color: '#D97706', bg: '#FEF3C7', defaultAreas: ['FULL'] },
  { id: 'IMPLANT', label: 'Titanium Dental Implant', short: 'Implant', color: '#0D9488', bg: '#CCFBF1', defaultAreas: ['ROOT', 'FULL'] },
  { id: 'POST_CORE', label: 'Fiber Post & Core Build-Up', short: 'Post&Core', color: '#0284C7', bg: '#E0F2FE', defaultAreas: ['ROOT', 'O'] },
  { id: 'VENEER', label: 'Porcelain / E-Max Veneer', short: 'Veneer', color: '#8B5CF6', bg: '#EDE9FE', defaultAreas: ['B'] },
  { id: 'PERIO', label: 'Periodontal / Deep Scaling', short: 'Perio', color: '#059669', bg: '#D1FAE5', defaultAreas: ['GUM'] },
  { id: 'ORTHO_BRACKET', label: 'Ortho Bracket & Archwire', short: 'Ortho', color: '#E11D48', bg: '#FFE4E6', defaultAreas: ['B'] },
  { id: 'EXTRACTION', label: 'Extraction / Missing Tooth', short: 'Extracted', color: '#475569', bg: '#F1F5F9', defaultAreas: ['FULL'] }
];

export const TOOTH_AREAS = [
  { id: 'O', label: 'Occlusal / Incisal (O/I)', short: 'O/I' },
  { id: 'M', label: 'Mesial (M)', short: 'M' },
  { id: 'D', label: 'Distal (D)', short: 'D' },
  { id: 'B', label: 'Buccal / Labial (B)', short: 'B' },
  { id: 'L', label: 'Lingual / Palatal (L)', short: 'L' },
  { id: 'ROOT', label: 'Root / Pulp Canal', short: 'Root' },
  { id: 'APEX', label: 'Periapical / Apex', short: 'Apex' },
  { id: 'FULL', label: 'Full Crown / Tooth', short: 'Full' },
  { id: 'GUM', label: 'Gingival / Perio', short: 'Gum' }
];

const LOCK_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 Hours

export function getToothMeta(fdiStr) {
  const num = Number(fdiStr);
  const quad = Math.floor(num / 10);
  const pos = num % 10;
  const isUpper = quad === 1 || quad === 2 || quad === 5 || quad === 6;
  const isRight = quad === 1 || quad === 4 || quad === 5 || quad === 8;
  const isPrimary = quad >= 5;

  let type = 'MOLAR';
  let name = 'Molar';
  if (pos === 1) { type = 'INCISOR_CENTRAL'; name = 'Central Incisor'; }
  else if (pos === 2) { type = 'INCISOR_LATERAL'; name = 'Lateral Incisor'; }
  else if (pos === 3) { type = 'CANINE'; name = 'Canine (Cuspid)'; }
  else if (!isPrimary && (pos === 4 || pos === 5)) { type = 'PREMOLAR'; name = pos === 4 ? '1st Premolar' : '2nd Premolar'; }
  else if (isPrimary && (pos === 4 || pos === 5)) { type = 'MOLAR'; name = pos === 4 ? '1st Primary Molar' : '2nd Primary Molar'; }
  else if (pos === 6) { type = 'MOLAR'; name = '1st Molar'; }
  else if (pos === 7) { type = 'MOLAR'; name = '2nd Molar'; }
  else if (pos === 8) { type = 'MOLAR'; name = '3rd Molar (Wisdom)'; }

  const archSide = `${isUpper ? 'Upper' : 'Lower'} ${isRight ? 'Right' : 'Left'}`;
  return { fdi: String(fdiStr), quad, pos, isUpper, isRight, isPrimary, type, fullName: `${archSide} ${name}` };
}

export function isChartEntryLocked(entry, chartAdminUnlocked = false) {
  if (!entry) return { locked: false, reason: '' };
  if (chartAdminUnlocked || entry.admin_unlocked_for_doctor) {
    return { locked: false, reason: 'Unlocked by Admin for Doctor' };
  }
  if (entry.is_billed) {
    return { locked: true, code: 'BILLED', reason: 'Procedure Completed & Billed — Locked' };
  }
  if (entry.confirmed_locked || entry.status === 'COMPLETED') {
    return { locked: true, code: 'CONFIRMED', reason: 'Procedure Confirmed/Completed — Locked' };
  }
  const ts = new Date(entry.updated_at || entry.created_at || 0).getTime();
  if (ts > 0 && Date.now() - ts >= LOCK_WINDOW_MS) {
    return { locked: true, code: 'AUTO_24H', reason: '24-Hour Edit Window Expired — Auto-Locked' };
  }
  return { locked: false, reason: '' };
}

// Anatomical Single Tooth SVG (Crown + Root + Live Procedure Overlays + 5-Surface Rosette)
function AnatomicalToothUnit({ fdi, entries = [], isSelected, onClick }) {
  const meta = getToothMeta(fdi);
  const procIds = new Set(entries.map((e) => e.procedure_id));
  const areaSet = new Set();
  const surfaceColors = {};

  entries.forEach((e) => {
    const procMeta = DENTAL_PROCEDURES.find((p) => p.id === e.procedure_id);
    const col = procMeta?.color || '#2563EB';
    (e.areas || []).forEach((a) => {
      areaSet.add(a);
      surfaceColors[a] = col;
    });
  });

  const isExtracted = procIds.has('EXTRACTION');
  const hasRct = procIds.has('RCT');
  const hasCrown = procIds.has('CROWN');
  const hasImplant = procIds.has('IMPLANT');
  const hasPost = procIds.has('POST_CORE');
  const hasOrtho = procIds.has('ORTHO_BRACKET');
  const hasVeneer = procIds.has('VENEER');
  const hasPerio = procIds.has('PERIO');

  const isMolar = meta.type === 'MOLAR';
  const isPremolar = meta.type === 'PREMOLAR';
  const isCanine = meta.type === 'CANINE';

  // Crown & Root SVG Paths oriented for Upper (roots top y=4..42, crown y=42..76)
  // For Lower jaw, we mirror vertically inside the SVG transform!
  const crownPath = isMolar
    ? 'M 8,42 C 6,52 7,68 12,73 C 16,75 20,71 24,74 C 28,71 32,75 36,73 C 41,68 42,52 40,42 Z'
    : isPremolar
      ? 'M 11,42 C 9,53 11,68 17,73 C 21,75 24,71 27,74 C 33,73 38,67 37,42 Z'
      : isCanine
        ? 'M 13,42 C 11,54 14,67 24,76 C 34,67 37,54 35,42 Z'
        : 'M 13,42 L 11,72 C 18,74 30,74 37,72 L 35,42 Z';

  const rootPaths = isMolar
    ? [
        'M 11,42 C 10,26 12,11 15,6 C 17,11 19,26 20,42 Z',
        'M 21,42 C 21,28 23,13 24,8 C 25,13 27,28 27,42 Z',
        'M 28,42 C 29,26 31,11 33,6 C 36,11 38,26 37,42 Z'
      ]
    : isPremolar
      ? [
          'M 14,42 C 14,25 17,10 20,6 C 22,12 23,27 24,42 Z',
          'M 24,42 C 25,27 26,12 28,6 C 31,10 34,25 34,42 Z'
        ]
      : ['M 16,42 C 17,23 20,8 24,4 C 28,8 31,23 32,42 Z'];

  const canalLines = isMolar
    ? ['M 15,8 Q 16,26 18,52', 'M 24,10 L 24,52', 'M 33,8 Q 32,26 30,52']
    : isPremolar
      ? ['M 20,8 Q 21,26 22,52', 'M 28,8 Q 27,26 26,52']
      : ['M 24,6 L 24,54'];

  const primaryBadge = entries[0]
    ? DENTAL_PROCEDURES.find((p) => p.id === entries[0].procedure_id)
    : null;

  const Rosette = (
    <svg viewBox="0 0 36 36" className="w-7 h-7 mx-auto shrink-0">
      {/* Top = Buccal (Upper) / Lingual (Lower) */}
      <polygon
        points="4,4 32,4 24,12 12,12"
        fill={surfaceColors[meta.isUpper ? 'B' : 'L'] || '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1.2"
      />
      {/* Bottom = Palatal (Upper) / Buccal (Lower) */}
      <polygon
        points="12,24 24,24 32,32 4,32"
        fill={surfaceColors[meta.isUpper ? 'L' : 'B'] || '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1.2"
      />
      {/* Left = Mesial/Distal depending on quadrant */}
      <polygon
        points="4,4 12,12 12,24 4,32"
        fill={surfaceColors[meta.isRight ? 'D' : 'M'] || '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1.2"
      />
      {/* Right = Mesial/Distal */}
      <polygon
        points="32,4 24,12 24,24 32,32"
        fill={surfaceColors[meta.isRight ? 'M' : 'D'] || '#F8FAFC'}
        stroke="#94A3B8"
        strokeWidth="1.2"
      />
      {/* Center = Occlusal / Incisal */}
      <rect
        x="12"
        y="12"
        width="12"
        height="12"
        fill={surfaceColors.O || (hasCrown ? '#FCD34D' : '#FFFFFF')}
        stroke="#64748B"
        strokeWidth="1.3"
      />
    </svg>
  );

  const ToothGraphic = (
    <svg viewBox="0 0 48 80" className={`w-9 h-14 mx-auto drop-shadow-2xs ${isExtracted ? 'opacity-40' : ''}`}>
      <g transform={meta.isUpper ? '' : 'translate(0, 80) scale(1, -1)'}>
        {/* Periapical Apex Infection / Lesion */}
        {areaSet.has('APEX') && (
          <circle cx="24" cy="7" r="6" fill="rgba(220, 38, 38, 0.35)" stroke="#DC2626" strokeWidth="1.2" />
        )}

        {/* Implant Screw or Natural Roots */}
        {hasImplant ? (
          <g>
            <rect x="18" y="8" width="12" height="33" rx="2" fill="#94A3B8" stroke="#334155" strokeWidth="1.3" />
            {[13, 18, 23, 28, 33, 38].map((ry) => (
              <line key={ry} x1="16" y1={ry} x2="32" y2={ry} stroke="#0F766E" strokeWidth="1.8" />
            ))}
          </g>
        ) : (
          rootPaths.map((rp, idx) => (
            <path
              key={idx}
              d={rp}
              fill="#FEF3C7"
              stroke="#B45309"
              strokeWidth="1.2"
            />
          ))
        )}

        {/* Gingival Perio Line */}
        <path
          d="M 5,42 Q 24,46 43,42"
          fill="none"
          stroke={hasPerio ? '#059669' : '#FDA4AF'}
          strokeWidth={hasPerio ? '3.5' : '2.2'}
          strokeLinecap="round"
        />

        {/* Anatomical Crown */}
        <path
          d={crownPath}
          fill={hasCrown ? '#FDE68A' : hasVeneer ? '#DDD6FE' : '#FFFFFF'}
          stroke={hasCrown ? '#D97706' : hasVeneer ? '#7C3AED' : '#475569'}
          strokeWidth={hasCrown ? '2.2' : '1.4'}
        />

        {/* Surface Caries / Filling Spot on Anatomical Crown */}
        {(procIds.has('CARIES') || procIds.has('FILLING')) && (
          <ellipse
            cx={areaSet.has('M') ? (meta.isRight ? 31 : 17) : areaSet.has('D') ? (meta.isRight ? 17 : 31) : 24}
            cy="61"
            rx="6"
            ry="4.5"
            fill={procIds.has('CARIES') ? '#DC2626' : '#2563EB'}
            opacity="0.88"
          />
        )}

        {/* Root Canal (RCT) Glowing Pulp Chamber + Canals */}
        {hasRct && (
          <g>
            {canalLines.map((cl, i) => (
              <path key={i} d={cl} fill="none" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" />
            ))}
            <ellipse cx="24" cy="52" rx="5.5" ry="4" fill="#DC2626" />
          </g>
        )}

        {/* Post & Core */}
        {hasPost && (
          <line x1="24" y1="14" x2="24" y2="58" stroke="#0284C7" strokeWidth="2.8" strokeLinecap="round" />
        )}

        {/* Orthodontic Bracket & Archwire */}
        {hasOrtho && (
          <g>
            <line x1="2" y1="57" x2="46" y2="57" stroke="#64748B" strokeWidth="1.8" />
            <rect x="19" y="52.5" width="10" height="9" rx="1.5" fill="#E11D48" stroke="#FFFFFF" strokeWidth="1" />
          </g>
        )}

        {/* Extracted Red Cross */}
        {isExtracted && (
          <g stroke="#DC2626" strokeWidth="3" strokeLinecap="round">
            <line x1="8" y1="12" x2="40" y2="70" />
            <line x1="40" y1="12" x2="8" y2="70" />
          </g>
        )}
      </g>
    </svg>
  );

  return (
    <button
      type="button"
      onClick={() => onClick(fdi)}
      className={`p-1 rounded-xl border transition-all flex flex-col items-center justify-between min-w-[44px] cursor-pointer relative group ${
        isSelected
          ? 'bg-sky-50 dark:bg-sky-950/60 border-[#1C8DCD] ring-2 ring-[#1C8DCD]/40 shadow-sm scale-[1.03]'
          : entries.length > 0
            ? 'bg-amber-50/40 dark:bg-slate-800/90 border-orange-300 dark:border-orange-800 hover:border-[#1C8DCD]'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-400'
      }`}
      title={`Tooth #${fdi} — ${meta.fullName}${entries.length > 0 ? ` (${entries.map((e) => e.procedure_label).join(', ')})` : ''}`}
    >
      {/* FDI Number Header */}
      <span className={`font-mono text-[10px] font-black px-1.5 py-0.2 rounded ${
        isSelected
          ? 'bg-[#1C8DCD] text-white'
          : entries.length > 0
            ? 'bg-orange-600 text-white'
            : 'text-slate-600 dark:text-slate-300'
      }`}>
        {fdi}
      </span>

      {meta.isUpper ? (
        <>
          {ToothGraphic}
          {Rosette}
        </>
      ) : (
        <>
          {Rosette}
          {ToothGraphic}
        </>
      )}

      {/* Compact Active Procedure Tag */}
      <div className="h-3.5 flex items-center justify-center w-full">
        {primaryBadge ? (
          <span
            style={{ backgroundColor: primaryBadge.color }}
            className="text-[8px] font-black text-white px-1 rounded truncate max-w-[42px] leading-tight"
          >
            {primaryBadge.short}{entries.length > 1 ? `+${entries.length - 1}` : ''}
          </span>
        ) : (
          <span className="text-[8px] text-slate-300 dark:text-slate-600 font-semibold">—</span>
        )}
      </div>
    </button>
  );
}

// Real-Time Interactive 3D Dental Arch Canvas (360° Orbit, Open/Close Jaw Bite, Raycast Tooth Selection)
function Interactive3DJawCanvas({
  chartByTooth = {},
  selectedTeeth = [],
  onSelectTooth,
  dentition = 'ADULT'
}) {
  const canvasRef = useRef(null);
  const hitRegionsRef = useRef([]);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, moved: false });

  const [yaw, setYaw] = useState(0.32); // Horizontal orbit radians
  const [pitch, setPitch] = useState(0.38); // Vertical tilt radians
  const [jawOpenDeg, setJawOpenDeg] = useState(26); // Mouth opening angle
  const [zoom, setZoom] = useState(1.05);
  const [archFilter, setArchFilter] = useState('BOTH'); // 'BOTH' | 'UPPER' | 'LOWER'

  // Build 3D Tooth Coordinates along realistic Maxillary & Mandibular parabolic arches
  const teeth3DModels = useMemo(() => {
    const upperList = dentition === 'PRIMARY'
      ? [...PRIMARY_UPPER_RIGHT, ...PRIMARY_UPPER_LEFT]
      : [...ADULT_UPPER_RIGHT, ...ADULT_UPPER_LEFT];
    const lowerList = dentition === 'PRIMARY'
      ? [...PRIMARY_LOWER_RIGHT, ...PRIMARY_LOWER_LEFT]
      : [...ADULT_LOWER_RIGHT, ...ADULT_LOWER_LEFT];

    const buildArch = (fdiList, isUpper) => {
      const n = fdiList.length; // 16 adult or 10 primary
      return fdiList.map((fdi, idx) => {
        // t goes from -1 (Right posterior) through 0 (Midline incisors) to +1 (Left posterior)
        const t = ((idx + 0.5) / n) * 2 - 1;
        const archWidth = isUpper ? 126 : 118;
        const archDepth = isUpper ? 138 : 130;
        const x = t * archWidth;
        // Parabolic dental arch curve: anterior at z = -archDepth/2, posterior at z = +archDepth/2
        const z = (t * t) * archDepth - archDepth * 0.52;
        const meta = getToothMeta(fdi);
        const w = meta.type === 'MOLAR' ? 14.5 : meta.type === 'PREMOLAR' ? 11.2 : meta.type === 'CANINE' ? 10.2 : 9.4;
        const d = meta.type === 'MOLAR' ? 14.0 : meta.type === 'PREMOLAR' ? 11.0 : 8.6;
        const crownH = meta.type === 'CANINE' ? 14.5 : meta.type === 'MOLAR' ? 11.5 : 12.5;
        const rootH = meta.type === 'CANINE' ? 19 : 15.5;
        const tangentAngle = Math.atan2(2 * t * archDepth, archWidth);

        return { fdi, meta, isUpper, x, z, w, d, crownH, rootH, tangentAngle };
      });
    };

    return [
      ...(archFilter !== 'LOWER' ? buildArch(upperList, true) : []),
      ...(archFilter !== 'UPPER' ? buildArch(lowerList, false) : [])
    ];
  }, [dentition, archFilter]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 680;
    const height = canvas.clientHeight || 390;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Subtle Clinical 3D Studio Backdrop
    const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.45, 30, width * 0.5, height * 0.5, width * 0.65);
    bgGrad.addColorStop(0, '#1E293B');
    bgGrad.addColorStop(1, '#0B1120');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const fov = 520 * zoom;
    const camDist = 430;

    // 3D -> 2D Perspective Projection Helper
    const project = (px, py, pz) => {
      // Rotate around Y (Yaw)
      const x1 = px * cosY - pz * sinY;
      const z1 = px * sinY + pz * cosY;
      // Rotate around X (Pitch)
      const y2 = py * cosP - z1 * sinP;
      const z2 = py * sinP + z1 * cosP;
      const depth = z2 + camDist;
      const scale = fov / Math.max(80, depth);
      return {
        sx: width * 0.5 + x1 * scale,
        sy: height * 0.52 + y2 * scale,
        depth,
        scale
      };
    };

    // Transform Jaw Point with Hinge Opening around Posterior TMJ Condyles (z = +90)
    const openRad = (jawOpenDeg * Math.PI) / 180;
    const transformJawPoint = (x, yLocal, z, isUpper) => {
      if (isUpper) {
        const halfUp = openRad * 0.35;
        const dz = z - 85;
        const yRot = yLocal * Math.cos(halfUp) + dz * Math.sin(halfUp);
        const zRot = -yLocal * Math.sin(halfUp) + dz * Math.cos(halfUp) + 85;
        return { x, y: yRot - 8, z: zRot };
      } else {
        const halfDown = openRad * 0.65;
        const dz = z - 85;
        const yRot = yLocal * Math.cos(halfDown) - dz * Math.sin(halfDown);
        const zRot = yLocal * Math.sin(halfDown) + dz * Math.cos(halfDown) + 85;
        return { x, y: yRot + 8, z: zRot };
      }
    };

    // Draw Translucent Pink 3D Gingiva Arch Curves first
    const drawGingivaArch = (isUpper) => {
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = (i / 28) * 2 - 1;
        const aw = isUpper ? 126 : 118;
        const ad = isUpper ? 138 : 130;
        const gx = t * aw;
        const gz = t * t * ad - ad * 0.52;
        const gy = isUpper ? -15 : 15;
        const wPt = transformJawPoint(gx, gy, gz, isUpper);
        pts.push(project(wPt.x, wPt.y, wPt.z));
      }
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.42)';
      ctx.lineWidth = 18 * zoom;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    };

    if (archFilter !== 'LOWER') drawGingivaArch(true);
    if (archFilter !== 'UPPER') drawGingivaArch(false);

    // Prepare Depth-Sorted 3D Teeth Render Queue (Painter's Algorithm back-to-front)
    const renderItems = teeth3DModels.map((tm) => {
      const centerWorld = transformJawPoint(tm.x, tm.isUpper ? -6 : 6, tm.z, tm.isUpper);
      const centerProj = project(centerWorld.x, centerWorld.y, centerWorld.z);
      return { tm, centerProj };
    });

    renderItems.sort((a, b) => b.centerProj.depth - a.centerProj.depth);
    const nextHitRegions = [];

    // Helper to build a rotated 3D box corners around (tm.x, yBase..yTip, tm.z)
    renderItems.forEach(({ tm }) => {
      const entries = chartByTooth[tm.fdi] || [];
      const procSet = new Set(entries.map((e) => e.procedure_id));
      const areaSet = new Set(entries.flatMap((e) => e.areas || []));
      const isSelected = selectedTeeth.includes(tm.fdi);
      const isExtracted = procSet.has('EXTRACTION');
      const hasRct = procSet.has('RCT');
      const hasCrown = procSet.has('CROWN');
      const hasImplant = procSet.has('IMPLANT');
      const hasOrtho = procSet.has('ORTHO_BRACKET');
      const hasCaries = procSet.has('CARIES');
      const hasFilling = procSet.has('FILLING');

      const dir = tm.isUpper ? 1 : -1; // Upper: root is negative Y, occlusal is toward 0; Lower: root is +Y, occlusal toward 0
      const yGum = tm.isUpper ? -13 : 13;
      const yOcclusal = tm.isUpper ? -13 + tm.crownH : 13 - tm.crownH;
      const yRootTip = tm.isUpper ? -13 - tm.rootH : 13 + tm.rootH;

      // 1. Draw 3D Root Cone(s) / Implant Screw inside translucent gum
      const rootBase = transformJawPoint(tm.x, yGum, tm.z, tm.isUpper);
      const rootApex = transformJawPoint(tm.x, yRootTip, tm.z, tm.isUpper);
      const pRootBase = project(rootBase.x, rootBase.y, rootBase.z);
      const pRootApex = project(rootApex.x, rootApex.y, rootApex.z);

      if (!isExtracted) {
        ctx.save();
        if (hasImplant) {
          ctx.strokeStyle = '#2DD4BF';
          ctx.lineWidth = Math.max(4, 7 * pRootBase.scale);
          ctx.setLineDash([2.5, 2]);
          ctx.beginPath();
          ctx.moveTo(pRootBase.sx, pRootBase.sy);
          ctx.lineTo(pRootApex.sx, pRootApex.sy);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
          ctx.lineWidth = Math.max(3, (tm.meta.type === 'MOLAR' ? 8 : 5) * pRootBase.scale);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pRootBase.sx, pRootBase.sy);
          ctx.lineTo(pRootApex.sx, pRootApex.sy);
          ctx.stroke();
        }

        // Glowing 3D Root Canal Line inside Root!
        if (hasRct) {
          ctx.strokeStyle = '#EF4444';
          ctx.shadowColor = '#EF4444';
          ctx.shadowBlur = 8;
          ctx.lineWidth = Math.max(2, 3.2 * pRootBase.scale);
          ctx.beginPath();
          ctx.moveTo(pRootBase.sx, pRootBase.sy);
          ctx.lineTo(pRootApex.sx, pRootApex.sy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      }

      // 2. Compute 8 Corners of 3D Anatomical Crown Prism
      const hw = tm.w * 0.5;
      const hd = tm.d * 0.5;
      const cA = Math.cos(-tm.tangentAngle * 0.55);
      const sA = Math.sin(-tm.tangentAngle * 0.55);

      const localCorner = (lx, ly, lz, taper = 1) => {
        const tx = lx * taper;
        const tz = lz * taper;
        const rx = tm.x + tx * cA - tz * sA;
        const rz = tm.z + tx * sA + tz * cA;
        const wp = transformJawPoint(rx, ly, rz, tm.isUpper);
        return project(wp.x, wp.y, wp.z);
      };

      // Gum-level 4 corners (slightly tapered neck = 0.84) & Occlusal-level 4 corners (1.0)
      const g0 = localCorner(-hw, yGum, -hd, 0.84); // Buccal-Right
      const g1 = localCorner(hw, yGum, -hd, 0.84);  // Buccal-Left
      const g2 = localCorner(hw, yGum, hd, 0.84);   // Lingual-Left
      const g3 = localCorner(-hw, yGum, hd, 0.84);  // Lingual-Right

      const o0 = localCorner(-hw, yOcclusal, -hd, 1.0);
      const o1 = localCorner(hw, yOcclusal, -hd, 1.0);
      const o2 = localCorner(hw, yOcclusal, hd, 1.0);
      const o3 = localCorner(-hw, yOcclusal, hd, 1.0);

      const faces = [
        { name: 'B', pts: [g0, g1, o1, o0], shade: 0.98 }, // Buccal/Labial
        { name: 'L', pts: [g2, g3, o3, o2], shade: 0.78 }, // Lingual/Palatal
        { name: tm.meta.isRight ? 'D' : 'M', pts: [g3, g0, o0, o3], shade: 0.86 },
        { name: tm.meta.isRight ? 'M' : 'D', pts: [g1, g2, o2, o1], shade: 0.88 },
        { name: 'O', pts: [o0, o1, o2, o3], shade: 1.06 }  // Occlusal / Incisal
      ];

      // Sort this tooth's 5 faces back-to-front
      faces.sort((fa, fb) => {
        const da = fa.pts.reduce((s, p) => s + p.depth, 0) / 4;
        const db = fb.pts.reduce((s, p) => s + p.depth, 0) / 4;
        return db - da;
      });

      const baseR = hasCrown ? 251 : isSelected ? 186 : 248;
      const baseG = hasCrown ? 191 : isSelected ? 230 : 250;
      const baseB = hasCrown ? 36  : isSelected ? 253 : 252;

      faces.forEach((f) => {
        ctx.save();
        ctx.beginPath();
        f.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.closePath();

        if (isExtracted) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
          ctx.setLineDash([3, 2]);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          let r = Math.min(255, Math.round(baseR * f.shade));
          let g = Math.min(255, Math.round(baseG * f.shade));
          let b = Math.min(255, Math.round(baseB * f.shade));

          // Highlight specific marked 3D surface!
          if (areaSet.has(f.name)) {
            if (hasCaries) { r = 220; g = 38; b = 38; }
            else if (hasFilling) { r = 37; g = 99; b = 235; }
            else if (hasRct && f.name === 'O') { r = 239; g = 68; b = 68; }
          }

          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.strokeStyle = isSelected
            ? '#0284C7'
            : entries.length > 0
              ? '#F97316'
              : 'rgba(71, 85, 105, 0.65)';
          ctx.lineWidth = isSelected ? 2.0 : 1.0;
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });

      // 3D Orthodontic Bracket on Labial Face
      if (hasOrtho && !isExtracted) {
        const bMid = localCorner(0, (yGum + yOcclusal) * 0.5, -hd - 1.2, 1.0);
        ctx.save();
        ctx.fillStyle = '#E11D48';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        const bs = Math.max(4, 6 * bMid.scale);
        ctx.fillRect(bMid.sx - bs * 0.5, bMid.sy - bs * 0.5, bs, bs);
        ctx.strokeRect(bMid.sx - bs * 0.5, bMid.sy - bs * 0.5, bs, bs);
        ctx.restore();
      }

      // Compute 2D Bounding Box for Mouse Click Hit-Testing & FDI Callout
      const allPts = [g0, g1, g2, g3, o0, o1, o2, o3];
      const minX = Math.min(...allPts.map((p) => p.sx));
      const maxX = Math.max(...allPts.map((p) => p.sx));
      const minY = Math.min(...allPts.map((p) => p.sy));
      const maxY = Math.max(...allPts.map((p) => p.sy));
      const midX = (minX + maxX) * 0.5;
      const midY = (minY + maxY) * 0.5;

      // FDI Tooth Number Tag on Selected or Marked 3D Teeth
      if (isSelected || entries.length > 0) {
        ctx.save();
        ctx.font = 'bold 10px monospace';
        const tag = `#${tm.fdi}`;
        const tw = ctx.measureText(tag).width + 8;
        const ty = tm.isUpper ? minY - 14 : maxY + 12;
        ctx.fillStyle = isSelected ? '#0284C7' : '#EA580C';
        ctx.beginPath();
        ctx.roundRect(midX - tw * 0.5, ty - 8, tw, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, midX, ty - 0.5);
        ctx.restore();
      }

      nextHitRegions.push({
        fdi: tm.fdi,
        minX: minX - 3,
        maxX: maxX + 3,
        minY: minY - 3,
        maxY: maxY + 3,
        depth: (g0.depth + o0.depth) * 0.5
      });
    });

    // Front-most teeth checked first on click!
    nextHitRegions.sort((a, b) => a.depth - b.depth);
    hitRegionsRef.current = nextHitRegions;
  }, [teeth3DModels, chartByTooth, selectedTeeth, yaw, pitch, jawOpenDeg, zoom, archFilter]);

  const handlePointerDown = (e) => {
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, moved: false };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
    setYaw((prev) => prev + dx * 0.011);
    setPitch((prev) => Math.max(-1.15, Math.min(1.15, prev + dy * 0.011)));
  };

  const handlePointerUp = (e) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const hit = hitRegionsRef.current.find(
        (r) => cx >= r.minX && cx <= r.maxX && cy >= r.minY && cy <= r.maxY
      );
      if (hit) {
        onSelectTooth(hit.fdi);
      }
    }
  };

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-700 bg-[#0B1120] text-white shadow-inner">
      {/* 3D Controls Top Bar */}
      <div className="px-3.5 py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-extrabold text-sky-400 uppercase tracking-wider mr-1">3D Jaw View:</span>
          {[
            { id: 'BOTH', label: 'Both Arches' },
            { id: 'UPPER', label: 'Upper Maxilla' },
            { id: 'LOWER', label: 'Lower Mandible' }
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setArchFilter(b.id)}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
                archFilter === b.id ? 'bg-[#1C8DCD] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {b.label}
            </button>
          ))}

          <span className="text-slate-600 mx-1">|</span>
          <button
            type="button"
            onClick={() => { setYaw(0); setPitch(0.18); setJawOpenDeg(14); }}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            Front Smile
          </button>
          <button
            type="button"
            onClick={() => { setYaw(0.02); setPitch(0.88); setJawOpenDeg(42); }}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            Open Occlusal
          </button>
          <button
            type="button"
            onClick={() => { setYaw(0.95); setPitch(0.22); setJawOpenDeg(20); }}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            Right Buccal
          </button>
          <button
            type="button"
            onClick={() => { setYaw(-0.95); setPitch(0.22); setJawOpenDeg(20); }}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            Left Buccal
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-slate-300 font-bold">
            <span>Bite Open:</span>
            <input
              type="range"
              min="4"
              max="48"
              value={jawOpenDeg}
              onChange={(e) => setJawOpenDeg(Number(e.target.value))}
              className="w-20 accent-sky-500 cursor-pointer"
            />
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.12).toFixed(2))))}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.65, Number((z + 0.12).toFixed(2))))}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => { setYaw(0.32); setPitch(0.38); setJawOpenDeg(26); setZoom(1.05); setArchFilter('BOTH'); }}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
              title="Reset 3D Camera"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive 3D Canvas */}
      <div className="relative">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => { dragRef.current.active = false; }}
          className="w-full h-[350px] sm:h-[390px] block cursor-grab active:cursor-grabbing touch-none"
        />
        <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none text-[10px] text-slate-300/90">
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-700">
            🖱 Drag to Rotate 360° in 3D • Click any 3D Tooth to Mark Root Canal, Crown, Implant, Filling, or Ortho
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-700 font-mono">
            Selected: {selectedTeeth.length > 0 ? selectedTeeth.map((t) => `#${t}`).join(', ') : 'Click a Tooth'}
          </span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN EXPORTED FULL PATIENT DENTAL CHART (ORIGINAL ANATOMICAL + 3D VIEW)
// ============================================================================
export default function Dental3DOdontogramChart({
  patient,
  activeCase,
  currentUser,
  isAdminUser = false,
  patientAttachments = [],
  onTriggerUploadImage = null,
  onSavePatientChart,
  onToggleAdminChartUnlock,
  showPromptPopup
}) {
  const [viewMode, setViewMode] = useState('SPLIT'); // 'ANATOMICAL' | '3D' | 'SPLIT'
  const [dentition, setDentition] = useState('ADULT'); // 'ADULT' | 'PRIMARY'
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedTeeth, setSelectedTeeth] = useState(['46']);
  const [showPatientImagesStrip, setShowPatientImagesStrip] = useState(true);

  // Interactive Lightbox State for Patient Portrait & Clinical / X-Ray Images
  const [activeImageIndex, setActiveImageIndex] = useState(null);
  const [imgZoom, setImgZoom] = useState(1);
  const [imgRotation, setImgRotation] = useState(0);
  const [imgInverted, setImgInverted] = useState(false);

  const defaultAvatarUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=240&auto=format&fit=crop&q=80';

  // Combine Patient Portrait Photo + All Image Attachments (Intraoral Photos, Facial Photos, OPG/IOPA/CBCT X-Rays)
  const patientGalleryImages = useMemo(() => {
    const items = [];
    if (patient) {
      items.push({
        id: `portrait-${patient.id}`,
        title: `${patient.full_name_en || 'Patient'} — Profile Photo`,
        category: 'PATIENT PHOTO',
        src: patient.photo_base64 || defaultAvatarUrl,
        dateLabel: patient.file_number ? `File: ${patient.file_number}` : 'Registered Portrait',
        notes: patient.cpr_number ? `CPR: ${patient.cpr_number}` : '',
        isPortrait: true
      });
    }

    (patientAttachments || []).forEach((att) => {
      const mime = String(att.mime_type || '').toLowerCase();
      const fname = String(att.original_name || att.file_name || '').toLowerCase();
      const isImg =
        Boolean(att.file_data_base64) &&
        (mime.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(fname));
      if (isImg) {
        items.push({
          id: att.id,
          title: att.file_name || att.original_name || 'Clinical Image',
          category: att.category || 'CLINICAL IMAGE',
          src: att.file_data_base64,
          dateLabel: att.created_at ? new Date(att.created_at).toLocaleDateString() : '',
          notes: att.notes || (att.case_number ? `Case: ${att.case_number}` : ''),
          isPortrait: false
        });
      }
    });

    return items;
  }, [patient, patientAttachments]);

  const openImageViewer = (idx) => {
    setActiveImageIndex(idx);
    setImgZoom(1);
    setImgRotation(0);
    setImgInverted(false);
  };

  const closeImageViewer = () => {
    setActiveImageIndex(null);
  };

  // Procedure Marking Form State
  const [procId, setProcId] = useState('RCT');
  const [selectedAreas, setSelectedAreas] = useState(['ROOT', 'O']);
  const [procStatus, setProcStatus] = useState('IN_PROGRESS'); // 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'EXISTING'
  const [procNote, setProcNote] = useState('');

  // Merge patient.dental_chart + legacy activeCase.tooth_conditions seamlessly
  const chartEntries = useMemo(() => {
    const rawList = Array.isArray(patient?.dental_chart) ? [...patient.dental_chart] : [];
    // If patient has no structured dental_chart yet, synthesize from activeCase.tooth_conditions
    if (rawList.length === 0 && activeCase?.tooth_conditions && typeof activeCase.tooth_conditions === 'object') {
      Object.entries(activeCase.tooth_conditions).forEach(([toothKey, desc]) => {
        if (toothKey === 'FULL_ARCH') return;
        const lower = String(desc || '').toLowerCase();
        const inferredProc = lower.includes('rct') || lower.includes('root canal')
          ? 'RCT'
          : lower.includes('ortho') || lower.includes('bracket') || lower.includes('inclination') || lower.includes('rotation')
            ? 'ORTHO_BRACKET'
            : lower.includes('crown')
              ? 'CROWN'
              : lower.includes('implant')
                ? 'IMPLANT'
                : 'CARIES';
        const pMeta = DENTAL_PROCEDURES.find((p) => p.id === inferredProc);
        rawList.push({
          id: `legacy-${toothKey}`,
          tooth: String(toothKey),
          procedure_id: inferredProc,
          procedure_label: pMeta?.label || desc,
          areas: pMeta?.defaultAreas || ['O'],
          status: 'IN_PROGRESS',
          notes: String(desc),
          doctor_name: activeCase.doctor_name || 'Doctor',
          case_number: activeCase.case_number,
          created_at: activeCase.created_at || new Date().toISOString(),
          updated_at: activeCase.updated_at || new Date().toISOString()
        });
      });
    }
    return rawList;
  }, [patient?.dental_chart, activeCase]);

  const chartByTooth = useMemo(() => {
    const map = {};
    chartEntries.forEach((entry) => {
      if (!entry?.tooth) return;
      if (!map[entry.tooth]) map[entry.tooth] = [];
      map[entry.tooth].push(entry);
    });
    return map;
  }, [chartEntries]);

  const chartAdminUnlocked = Boolean(activeCase?.chart_unlocked_for_doctor);

  const handleToothClick = (fdi) => {
    if (multiSelectMode) {
      setSelectedTeeth((prev) =>
        prev.includes(fdi) ? prev.filter((t) => t !== fdi) : [...prev, fdi]
      );
    } else {
      setSelectedTeeth([fdi]);
    }
  };

  const handleSelectProcedure = (nextProcId) => {
    setProcId(nextProcId);
    const meta = DENTAL_PROCEDURES.find((p) => p.id === nextProcId);
    if (meta?.defaultAreas) {
      setSelectedAreas([...meta.defaultAreas]);
    }
  };

  const toggleArea = (areaId) => {
    setSelectedAreas((prev) =>
      prev.includes(areaId) ? prev.filter((a) => a !== areaId) : [...prev, areaId]
    );
  };

  const handleApplyProcedureToSelectedTeeth = async (e) => {
    e.preventDefault();
    if (!patient || selectedTeeth.length === 0) return;
    const procMeta = DENTAL_PROCEDURES.find((p) => p.id === procId) || DENTAL_PROCEDURES[0];
    const areasToSave = selectedAreas.length > 0 ? selectedAreas : procMeta.defaultAreas;
    const nowIso = new Date().toISOString();

    const newRecords = selectedTeeth.map((fdi) => ({
      id: `dc-${fdi}-${procId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tooth: fdi,
      procedure_id: procId,
      procedure_label: procMeta.label,
      areas: areasToSave,
      status: procStatus,
      confirmed_locked: procStatus === 'COMPLETED',
      notes: procNote.trim(),
      doctor_name: currentUser?.full_name || activeCase?.doctor_name || 'Doctor',
      recorded_by_role: currentUser?.role || 'DOCTOR',
      case_id: activeCase?.id || null,
      case_number: activeCase?.case_number || null,
      created_at: nowIso,
      updated_at: nowIso
    }));

    const nextChart = [...chartEntries.filter((c) => !String(c.id).startsWith('legacy-')), ...newRecords];
    const areaLabels = areasToSave.join(', ');
    await onSavePatientChart(nextChart, {
      action_type: procStatus === 'COMPLETED' ? 'CHART_PROCEDURE_CONFIRMED' : 'CHART_MARKED',
      summary: `Marked Tooth ${selectedTeeth.map((t) => `#${t}`).join(', ')} [${areaLabels}] → ${procMeta.label} (${procStatus})${procNote.trim() ? ` — Note: ${procNote.trim()}` : ''}`,
      teeth_affected: selectedTeeth,
      after_snapshot: newRecords
    });

    setProcNote('');
  };

  const handleDeleteChartEntry = async (entry) => {
    const lockInfo = isChartEntryLocked(entry, chartAdminUnlocked);
    if (lockInfo.locked && !isAdminUser) {
      return;
    }
    let adminReason = '';
    if (lockInfo.locked && isAdminUser) {
      if (showPromptPopup) {
        adminReason = await showPromptPopup({
          title: `Admin Override — Tooth #${entry.tooth}`,
          message: `Enter authorization reason for removing locked Dental Chart procedure "${entry.procedure_label}" on Tooth #${entry.tooth}:`,
          inputLabel: 'Admin Override Reason *',
          defaultValue: 'Clinical charting correction approved by Admin',
          confirmText: 'Authorize & Remove',
          variant: 'danger'
        });
      } else {
        adminReason = 'Clinical charting correction approved by Admin';
      }
      if (adminReason === null) return;
    }

    const baseList = chartEntries.filter((c) => c.id !== entry.id);
    await onSavePatientChart(baseList, {
      action_type: lockInfo.locked && isAdminUser ? 'ADMIN_OVERRIDE_CHART_DELETE' : 'CHART_ENTRY_REMOVED',
      summary: `${lockInfo.locked && isAdminUser ? `[ADMIN OVERRIDE: ${adminReason}] ` : ''}Removed ${entry.procedure_label} [${(entry.areas || []).join(', ')}] from Tooth #${entry.tooth}`,
      before_snapshot: entry
    });
  };

  const upperRight = dentition === 'PRIMARY' ? PRIMARY_UPPER_RIGHT : ADULT_UPPER_RIGHT;
  const upperLeft = dentition === 'PRIMARY' ? PRIMARY_UPPER_LEFT : ADULT_UPPER_LEFT;
  const lowerRight = dentition === 'PRIMARY' ? PRIMARY_LOWER_RIGHT : ADULT_LOWER_RIGHT;
  const lowerLeft = dentition === 'PRIMARY' ? PRIMARY_LOWER_LEFT : ADULT_LOWER_LEFT;

  const activeSingleToothMeta = selectedTeeth.length === 1 ? getToothMeta(selectedTeeth[0]) : null;
  const selectedTeethEntries = chartEntries.filter((c) => selectedTeeth.includes(c.tooth));

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
      {/* Header & View Mode Switcher (With Patient Portrait & Images Toggle) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start sm:items-center gap-3.5">
          {/* Clickable Patient Portrait Thumbnail right inside the Dental Chart */}
          <div
            onClick={() => patientGalleryImages.length > 0 && openImageViewer(0)}
            className="relative group cursor-pointer shrink-0"
            title="Click to enlarge Patient Photo & Clinical Images"
          >
            <img
              src={patient?.photo_base64 || defaultAvatarUrl}
              alt={patient?.full_name_en || 'Patient'}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#1C8DCD]/40 shadow-sm group-hover:scale-105 transition-transform"
            />
            <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-[#1C8DCD] text-white text-[9px] font-black shadow-2xs flex items-center gap-0.5">
              <ZoomIn className="w-2.5 h-2.5" />
            </span>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#1C8DCD] text-white text-[10px] font-black uppercase tracking-wider">
                Full Patient Odontogram
              </span>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                Original Anatomical & Interactive 3D Dental Chart — {patient?.full_name_en || 'Patient'}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200 text-[10px] font-extrabold">
                {chartEntries.length} Marked Procedure{chartEntries.length === 1 ? '' : 's'}
              </span>
              {chartAdminUnlocked && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black flex items-center gap-1">
                  <Unlock className="w-3 h-3" /> Admin Unlocked for Doctor
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any tooth on the Original Anatomical Chart or 3D Jaw to mark Root Canal, Crown, Implant, Caries, Filling, or Ortho with exact tooth surfaces/areas. Completed or &gt;24h entries auto-lock.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Show / Hide Patient Images Strip Button */}
          <button
            type="button"
            onClick={() => setShowPatientImagesStrip((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition cursor-pointer ${
              showPatientImagesStrip
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
            }`}
            title="Show or hide Patient Profile, Intraoral Photos & X-Ray Images while charting"
          >
            {showPatientImagesStrip ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Patient Images ({patientGalleryImages.length})</span>
          </button>

          {/* View Mode Selector */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('ANATOMICAL')}
              className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'ANATOMICAL' ? 'bg-white dark:bg-slate-900 text-[#1C8DCD] shadow-2xs font-extrabold' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🦷 Original Chart
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3D')}
              className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                viewMode === '3D' ? 'bg-white dark:bg-slate-900 text-[#1C8DCD] shadow-2xs font-extrabold' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🧊 3D Jaw View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('SPLIT')}
              className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'SPLIT' ? 'bg-white dark:bg-slate-900 text-[#1C8DCD] shadow-2xs font-extrabold' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ⚡ Original + 3D
            </button>
          </div>

          {/* Adult vs Pediatric Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = dentition === 'ADULT' ? 'PRIMARY' : 'ADULT';
              setDentition(next);
              setSelectedTeeth([next === 'PRIMARY' ? '55' : '46']);
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            {dentition === 'ADULT' ? 'Adult (32 Teeth)' : 'Pediatric (20 Primary)'}
          </button>

          {/* Admin Unlock Toggle for Chart */}
          {isAdminUser && onToggleAdminChartUnlock && (
            <button
              type="button"
              onClick={onToggleAdminChartUnlock}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer transition ${
                chartAdminUnlocked
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
              }`}
              title="Admin Only: Unlock or Re-Lock completed / >24h Dental Chart markings for Doctor edits"
            >
              {chartAdminUnlocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{chartAdminUnlocked ? 'Re-Lock Chart' : 'Unlock Chart for Doctor'}</span>
            </button>
          )}
        </div>
      </div>

      {/* PATIENT IMAGES & CLINICAL X-RAYS REFERENCE STRIP INSIDE DENTAL CHART */}
      {showPatientImagesStrip && (
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-50 via-sky-50/40 to-indigo-50/40 dark:from-slate-800/70 dark:via-slate-800/60 dark:to-indigo-950/20 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                Patient Portrait, Intraoral Photos & X-Ray Images ({patientGalleryImages.length})
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
                • Click any image to inspect with Zoom, Rotate & X-Ray Invert while charting
              </span>
            </div>

            {onTriggerUploadImage && (
              <button
                type="button"
                onClick={onTriggerUploadImage}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold shadow-2xs transition cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>+ Upload Patient Image / X-Ray</span>
              </button>
            )}
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto pb-1 settings-x-scroller">
            {patientGalleryImages.map((imgItem, idx) => (
              <div
                key={imgItem.id}
                onClick={() => openImageViewer(idx)}
                className="w-40 shrink-0 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 p-2 shadow-2xs hover:shadow-md transition cursor-pointer group flex flex-col justify-between"
              >
                <div className="relative h-24 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <img
                    src={imgItem.src}
                    alt={imgItem.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <span
                    className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[8px] font-black uppercase text-white backdrop-blur-xs ${
                      imgItem.isPortrait ? 'bg-[#1C8DCD]/90' : 'bg-slate-900/80'
                    }`}
                  >
                    {imgItem.category}
                  </span>
                  <span className="opacity-0 group-hover:opacity-100 absolute inset-0 bg-slate-900/35 flex items-center justify-center transition">
                    <span className="px-2 py-1 rounded-lg bg-white/95 text-slate-900 text-[10px] font-extrabold flex items-center gap-1 shadow-sm">
                      <ZoomIn className="w-3 h-3 text-indigo-600" />
                      View
                    </span>
                  </span>
                </div>

                <div className="mt-1.5 min-w-0">
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                    {imgItem.title}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {imgItem.dateLabel || imgItem.notes || 'Click to enlarge'}
                  </p>
                </div>
              </div>
            ))}

            {onTriggerUploadImage && (
              <button
                type="button"
                onClick={onTriggerUploadImage}
                className="w-36 shrink-0 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-800 hover:border-indigo-500 bg-white/60 dark:bg-slate-900/50 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 p-3 flex flex-col items-center justify-center gap-1.5 text-indigo-600 dark:text-indigo-400 transition cursor-pointer"
              >
                <Upload className="w-5 h-5" />
                <span className="text-[11px] font-extrabold text-center leading-tight">
                  Add Intraoral / X-Ray Image
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Color Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-[11px]">
        <div className="flex flex-wrap items-center gap-2.5">
          {DENTAL_PROCEDURES.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: p.color }} />
              <span>{p.short}</span>
            </span>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 font-bold text-blue-700 dark:text-blue-300 cursor-pointer">
          <input
            type="checkbox"
            checked={multiSelectMode}
            onChange={(e) => setMultiSelectMode(e.target.checked)}
            className="rounded text-blue-600 cursor-pointer"
          />
          <span>Multi-Tooth Selection (Bridge / Ortho Arch)</span>
        </label>
      </div>

      {/* ODONTOGRAM VISUALIZATION AREA (ANATOMICAL 2D, 3D JAW, OR BOTH) */}
      <div className="space-y-4">
        {(viewMode === 'ANATOMICAL' || viewMode === 'SPLIT') && (
          <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 overflow-x-auto settings-x-scroller">
            <div className="min-w-[760px] space-y-3">
              {/* Upper Maxillary Arch */}
              <div>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                  <span>Upper Right (Q1)</span>
                  <span className="text-[#1C8DCD]">Maxillary Arch (Upper Jaw)</span>
                  <span>Upper Left (Q2)</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex justify-end gap-1">
                    {upperRight.map((t) => (
                      <AnatomicalToothUnit
                        key={t}
                        fdi={t}
                        entries={chartByTooth[t] || []}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={handleToothClick}
                      />
                    ))}
                  </div>
                  <div className="flex justify-start gap-1 border-l-2 border-dashed border-sky-400/60 pl-2">
                    {upperLeft.map((t) => (
                      <AnatomicalToothUnit
                        key={t}
                        fdi={t}
                        entries={chartByTooth[t] || []}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={handleToothClick}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Occlusal Plane Divider */}
              <div className="border-t-2 border-dashed border-slate-300 dark:border-slate-700 relative my-1">
                <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 px-2.5 bg-slate-100 dark:bg-slate-900 text-[9px] font-black uppercase tracking-widest text-slate-400 rounded-full">
                  Occlusal Bite Plane (Midline)
                </span>
              </div>

              {/* Lower Mandibular Arch */}
              <div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex justify-end gap-1">
                    {lowerRight.map((t) => (
                      <AnatomicalToothUnit
                        key={t}
                        fdi={t}
                        entries={chartByTooth[t] || []}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={handleToothClick}
                      />
                    ))}
                  </div>
                  <div className="flex justify-start gap-1 border-l-2 border-dashed border-sky-400/60 pl-2">
                    {lowerLeft.map((t) => (
                      <AnatomicalToothUnit
                        key={t}
                        fdi={t}
                        entries={chartByTooth[t] || []}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={handleToothClick}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mt-1.5 px-1">
                  <span>Lower Right (Q4)</span>
                  <span className="text-[#1C8DCD]">Mandibular Arch (Lower Jaw)</span>
                  <span>Lower Left (Q3)</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {(viewMode === '3D' || viewMode === 'SPLIT') && (
          <Interactive3DJawCanvas
            chartByTooth={chartByTooth}
            selectedTeeth={selectedTeeth}
            onSelectTooth={handleToothClick}
            dentition={dentition}
          />
        )}
      </div>

      {/* DOCTOR CLINICAL PROCEDURE & AREA MARKING WORKSTATION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
        {/* Left: Add Procedure & Surface Marking Form */}
        <form
          onSubmit={handleApplyProcedureToSelectedTeeth}
          className="lg:col-span-7 p-4 rounded-2xl bg-sky-50/50 dark:bg-slate-800/50 border border-sky-200/80 dark:border-slate-700 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1C8DCD] block">
                Mark Clinical Procedure on Selected Tooth / Teeth
              </span>
              <h4 className="font-black text-sm text-slate-900 dark:text-white">
                {activeSingleToothMeta
                  ? `Tooth #${activeSingleToothMeta.fdi} — ${activeSingleToothMeta.fullName}`
                  : `${selectedTeeth.length} Teeth Selected (${selectedTeeth.map((t) => `#${t}`).join(', ')})`}
              </h4>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTeeth(['13', '12', '11', '21', '22', '23'])}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold cursor-pointer"
              >
                Upper Anterior
              </button>
              <button
                type="button"
                onClick={() => setSelectedTeeth([...upperRight, ...upperLeft, ...lowerRight, ...lowerLeft])}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold cursor-pointer"
              >
                Full Arch
              </button>
            </div>
          </div>

          {/* 1. Select Procedure */}
          <div>
            <label className="block font-bold uppercase text-slate-500 text-[10px] mb-1">
              1. Dental / Ortho Procedure
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {DENTAL_PROCEDURES.map((p) => {
                const active = procId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectProcedure(p.id)}
                    style={active ? { backgroundColor: p.color, color: '#FFFFFF', borderColor: p.color } : {}}
                    className={`px-2 py-1.5 rounded-xl font-extrabold text-[11px] border text-left truncate transition cursor-pointer ${
                      active
                        ? 'shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                    title={p.label}
                  >
                    {p.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Select Specific Tooth Area / Surface */}
          <div>
            <label className="block font-bold uppercase text-slate-500 text-[10px] mb-1">
              2. Tooth Surface / Anatomical Area (Multi-Select)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TOOTH_AREAS.map((area) => {
                const active = selectedAreas.includes(area.id);
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => toggleArea(area.id)}
                    className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] border transition cursor-pointer ${
                      active
                        ? 'bg-[#0a2540] text-white border-[#0a2540]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {area.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Status + Clinical Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block font-bold uppercase text-slate-500 text-[10px] mb-1">
                3. Procedure Status
              </label>
              <select
                value={procStatus}
                onChange={(e) => setProcStatus(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-xs"
              >
                <option value="PLANNED">Planned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">✔ Completed (Locks)</option>
                <option value="EXISTING">Existing Restoration</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold uppercase text-slate-500 text-[10px] mb-1">
                4. Clinical Surface / Canal Note
              </label>
              <input
                type="text"
                value={procNote}
                onChange={(e) => setProcNote(e.target.value)}
                placeholder="e.g. 4 Canals WL 21mm, Disto-Occlusal Caries, Zirconia A2..."
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#1C8DCD] hover:bg-sky-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span>Mark on Patient Dental Chart</span>
            </button>
          </div>
        </form>

        {/* Right: Selected Tooth & Full Patient Charted Procedures List */}
        <div className="lg:col-span-5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3 text-xs max-h-[340px] overflow-y-auto">
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
              <span className="font-extrabold uppercase tracking-wider text-[11px] text-slate-700 dark:text-slate-200">
                Patient Charted Teeth History ({chartEntries.length})
              </span>
              <span className="text-[10px] text-slate-400">
                Selected: {selectedTeethEntries.length}
              </span>
            </div>

            {chartEntries.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">
                No procedures marked on this patient's Dental Chart yet. Select a tooth and click "Mark on Patient Dental Chart".
              </p>
            ) : (
              <div className="space-y-2">
                {[...chartEntries].reverse().map((entry) => {
                  const pMeta = DENTAL_PROCEDURES.find((p) => p.id === entry.procedure_id);
                  const lockInfo = isChartEntryLocked(entry, chartAdminUnlocked);
                  const isHighlighted = selectedTeeth.includes(entry.tooth);

                  return (
                    <div
                      key={entry.id}
                      onClick={() => setSelectedTeeth([entry.tooth])}
                      className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start justify-between gap-2 ${
                        isHighlighted
                          ? 'bg-white dark:bg-slate-900 border-[#1C8DCD] shadow-2xs'
                          : 'bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#0a2540] text-white font-mono font-black text-[10px]">
                            #{entry.tooth}
                          </span>
                          <span
                            style={{ backgroundColor: pMeta?.bg || '#E0F2FE', color: pMeta?.color || '#0284C7' }}
                            className="px-2 py-0.5 rounded font-extrabold text-[10px]"
                          >
                            {entry.procedure_label}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-bold text-[9px]">
                            Area: {(entry.areas || []).join(', ')}
                          </span>
                          {lockInfo.locked && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[9px] font-black"
                              title={lockInfo.reason}
                            >
                              <Lock className="w-2.5 h-2.5" /> Locked
                            </span>
                          )}
                        </div>
                        {entry.notes && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">{entry.notes}</p>
                        )}
                        <div className="text-[10px] text-slate-400">
                          {entry.status} • {entry.doctor_name || 'Doctor'} • {entry.created_at ? new Date(entry.created_at).toLocaleString() : ''}
                        </div>
                      </div>

                      {(!lockInfo.locked || isAdminUser) && !String(entry.id).startsWith('legacy-') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteChartEntry(entry);
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0 cursor-pointer"
                          title={lockInfo.locked ? 'Admin Override: Delete Locked Chart Entry' : 'Delete Chart Entry'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* INTERACTIVE PATIENT IMAGE & X-RAY VIEWER MODAL (WHILE CHARTING) */}
      {activeImageIndex !== null && patientGalleryImages[activeImageIndex] && (() => {
        const currentImg = patientGalleryImages[activeImageIndex];
        return (
          <div
            onClick={closeImageViewer}
            className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              {/* Viewer Top Toolbar */}
              <div className="px-4 py-3 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2 py-0.5 rounded-md bg-[#1C8DCD] text-[10px] font-black uppercase shrink-0">
                    {currentImg.category}
                  </span>
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-xs sm:text-sm truncate">{currentImg.title}</h4>
                    <p className="text-[10px] text-slate-400 truncate">
                      {patient?.full_name_en} • Image {activeImageIndex + 1} of {patientGalleryImages.length}
                      {currentImg.notes ? ` • ${currentImg.notes}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setImgZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-mono font-bold px-1.5 text-slate-300">
                    {Math.round(imgZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setImgZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgRotation((r) => (r + 90) % 360)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgInverted((inv) => !inv)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      imgInverted ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                    title="Invert Colors (Helpful for Periapical / OPG X-Ray inspection)"
                  >
                    <Contrast className="w-3.5 h-3.5" />
                    <span>Invert</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImgZoom(1);
                      setImgRotation(0);
                      setImgInverted(false);
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Reset View"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={closeImageViewer}
                    className="p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white ml-1 cursor-pointer"
                    title="Close Viewer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Main Image Canvas */}
              <div className="relative flex-1 min-h-[360px] max-h-[70vh] bg-black/90 flex items-center justify-center overflow-auto p-4">
                {patientGalleryImages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const prevIdx = (activeImageIndex - 1 + patientGalleryImages.length) % patientGalleryImages.length;
                      openImageViewer(prevIdx);
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2.5 rounded-full bg-slate-800/80 hover:bg-[#1C8DCD] text-white shadow-lg cursor-pointer transition"
                    title="Previous Patient Image"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <img
                  src={currentImg.src}
                  alt={currentImg.title}
                  style={{
                    transform: `scale(${imgZoom}) rotate(${imgRotation}deg)`,
                    filter: imgInverted ? 'invert(1) contrast(1.15)' : 'none'
                  }}
                  className="max-h-[62vh] max-w-full object-contain transition-transform duration-150 select-none rounded-lg"
                />

                {patientGalleryImages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (activeImageIndex + 1) % patientGalleryImages.length;
                      openImageViewer(nextIdx);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2.5 rounded-full bg-slate-800/80 hover:bg-[#1C8DCD] text-white shadow-lg cursor-pointer transition"
                    title="Next Patient Image"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Bottom Thumbnail Selector inside Lightbox */}
              {patientGalleryImages.length > 1 && (
                <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800 flex items-center gap-2 overflow-x-auto">
                  {patientGalleryImages.map((thumb, idx) => (
                    <button
                      key={thumb.id}
                      type="button"
                      onClick={() => openImageViewer(idx)}
                      className={`relative h-12 w-16 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                        idx === activeImageIndex ? 'border-[#1C8DCD] scale-105' : 'border-slate-700 opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img src={thumb.src} alt={thumb.title} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
