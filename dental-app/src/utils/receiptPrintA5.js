// ============================================================================
// OFFICIAL A5 CLINIC RECEIPT PRINT ENGINE (148mm x 210mm Portrait / Landscape)
// Prints ONLY the A5 Receipt Voucher via an isolated same-origin iframe so
// background UI, dark overlays, and toast popups NEVER appear in Print / PDF.
// ============================================================================

import {
  normalizeCollectionSplits,
  getPaymentMethodMeta,
  computePlanFinancialSummary
} from './paymentReconciliationUtils';

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];
const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

function integerToWords(num) {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';
  if (n < 20) return ONES[n];
  if (n < 100) {
    return `${TENS[Math.floor(n / 10)]}${n % 10 !== 0 ? '-' + ONES[n % 10] : ''}`;
  }
  if (n < 1000) {
    return `${ONES[Math.floor(n / 100)]} Hundred${n % 100 !== 0 ? ' ' + integerToWords(n % 100) : ''}`;
  }
  if (n < 1000000) {
    return `${integerToWords(Math.floor(n / 1000))} Thousand${n % 1000 !== 0 ? ' ' + integerToWords(n % 1000) : ''}`;
  }
  return String(n);
}

export function amountToBHDWords(amount) {
  const numeric = Math.max(0, Number(amount || 0));
  const wholeDinars = Math.floor(numeric + 1e-6);
  const fils = Math.round((numeric - wholeDinars) * 1000);

  const dinarPart =
    wholeDinars > 0
      ? `${integerToWords(wholeDinars)} Bahraini Dinar${wholeDinars === 1 ? '' : 's'}`
      : 'Zero Bahraini Dinars';

  if (fils > 0) {
    return `${dinarPart} and ${String(fils).padStart(3, '0')} Fils Only`;
  }
  return `${dinarPart} Only`;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildReceiptDerivedData({
  receipt,
  patient,
  plan,
  planCollections = [],
  doctor,
  branch,
  settings,
  formatCurrency,
  formatDate
}) {
  const splits = normalizeCollectionSplits(receipt);
  const directAmount = splits
    .filter((s) => s.method !== 'INSURANCE_PAY')
    .reduce((sum, s) => sum + Number(s.amount || 0), 0);
  const insuranceReconciled = splits
    .filter((s) => s.method === 'INSURANCE_PAY' && s.insurance_status === 'RECONCILED')
    .reduce((sum, s) => sum + Number(s.reconciled_amount ?? s.amount ?? 0), 0);
  const insuranceUnreconciled = splits
    .filter((s) => s.method === 'INSURANCE_PAY' && s.insurance_status !== 'RECONCILED')
    .reduce((sum, s) => sum + Number(s.verified_confirmed_amount ?? s.amount ?? 0), 0);

  const planFin = plan ? computePlanFinancialSummary(plan, planCollections) : null;

  const rawLogo = settings?.clinic_logo_url || '/logo.png';
  const logoUrl =
    rawLogo.startsWith('http') || rawLogo.startsWith('data:')
      ? rawLogo
      : `${window.location.origin}${rawLogo.startsWith('/') ? '' : '/'}${rawLogo}`;

  const clinicName = settings?.clinic_name || 'AL RABEEH DENTAL & ORTHO CENTER';
  const branchName = branch?.name || 'Kingdom of Bahrain';
  const branchAddress = branch?.address || 'Kingdom of Bahrain';
  const branchPhone = branch?.phone || settings?.clinic_phone || '';

  const fmtCurr = formatCurrency || ((v) => `BD ${Number(v || 0).toFixed(3)}`);
  const fmtDate = formatDate || ((d) => d || '-');

  return {
    splits,
    directAmount,
    insuranceReconciled,
    insuranceUnreconciled,
    planFin,
    logoUrl,
    clinicName,
    branchName,
    branchAddress,
    branchPhone,
    patientName: patient?.full_name_en || receipt?.patient_name || 'Walk-in Patient',
    patientNameAr: patient?.full_name_ar || '',
    fileNumber: patient?.file_number || '-',
    cprNumber: patient?.cpr_number || '-',
    phone: patient?.phone || '-',
    planNumber: plan?.plan_number || '-',
    planTitle: plan?.title || (receipt?.specialty ? `${receipt.specialty} Procedure` : 'Clinical Treatment'),
    doctorName: doctor?.name || plan?.doctor_name || '-',
    paymentDateFormatted: fmtDate(receipt?.payment_date),
    collectedBy: receipt?.collected_by_name || 'Clinic Cashier',
    amountWords: amountToBHDWords(receipt?.amount || 0),
    fmtCurr,
    fmtDate
  };
}

export function printOfficialReceiptA5({
  receipt,
  patient,
  plan,
  planCollections = [],
  doctor,
  branch,
  settings,
  formatCurrency,
  formatDate,
  orientation = 'portrait' // 'portrait' (148mm x 210mm) | 'landscape' (210mm x 148mm)
}) {
  if (!receipt) return;

  const d = buildReceiptDerivedData({
    receipt,
    patient,
    plan,
    planCollections,
    doctor,
    branch,
    settings,
    formatCurrency,
    formatDate
  });

  const isLandscape = orientation === 'landscape';
  const pageCssSize = isLandscape ? 'A5 landscape' : 'A5 portrait';
  const containerMaxWidth = isLandscape ? '194mm' : '134mm';

  const splitRowsHtml = d.splits
    .map((sp, idx) => {
      const meta = getPaymentMethodMeta(sp.method);
      const detailsParts = [];
      if (sp.reference_no) {
        detailsParts.push(
          sp.method === 'CHEQUE' ? `Cheque #: ${sp.reference_no}` : `Ref #: ${sp.reference_no}`
        );
      }
      if (sp.bank_name) detailsParts.push(`Bank: ${sp.bank_name}`);
      if (sp.cheque_date) detailsParts.push(`Chq Date: ${d.fmtDate(sp.cheque_date)}`);
      if (sp.method === 'INSURANCE_PAY') {
        if (sp.insurance_company) detailsParts.push(sp.insurance_company);
        if (sp.policy_member_no) detailsParts.push(`Policy: ${sp.policy_member_no}`);
        if (sp.preauth_code) detailsParts.push(`Approval: ${sp.preauth_code}`);
      }

      let statusBadge = '<span class="st-settled">Settled</span>';
      if (sp.method === 'INSURANCE_PAY') {
        if (sp.insurance_status === 'RECONCILED') {
          statusBadge = '<span class="st-settled">Reconciled</span>';
        } else if (sp.insurance_status === 'VERIFIED_CONFIRMED') {
          statusBadge = '<span class="st-ins">Confirmed • Not Recv</span>';
        } else {
          statusBadge = '<span class="st-pend">Pending Verification</span>';
        }
      }

      return `
        <tr>
          <td class="c-num">${idx + 1}</td>
          <td>
            <div class="m-title">${escapeHtml(meta.label)}</div>
            ${detailsParts.length > 0 ? `<div class="m-sub">${escapeHtml(detailsParts.join(' • '))}</div>` : ''}
          </td>
          <td class="c-center">${statusBadge}</td>
          <td class="c-amt">${escapeHtml(d.fmtCurr(sp.amount))}</td>
        </tr>
      `;
    })
    .join('');

  const planSummaryHtml = d.planFin
    ? `
      <div class="plan-strip">
        <div class="plan-cell">
          <span class="lbl">Approved Plan</span>
          <strong>${escapeHtml(d.fmtCurr(d.planFin.approvedAmount))}</strong>
        </div>
        <div class="plan-cell">
          <span class="lbl">Settled Paid to Date</span>
          <strong class="txt-green">${escapeHtml(d.fmtCurr(d.planFin.realizedPaidAmount))}</strong>
        </div>
        <div class="plan-cell">
          <span class="lbl">Ins. Not Received</span>
          <strong class="txt-purple">${escapeHtml(d.fmtCurr(d.planFin.insuranceNotReceivedTillDate))}</strong>
        </div>
        <div class="plan-cell">
          <span class="lbl">Customer Outstanding</span>
          <strong class="${d.planFin.customerOutstanding > 0 ? 'txt-red' : 'txt-green'}">${escapeHtml(
            d.fmtCurr(d.planFin.customerOutstanding)
          )}</strong>
        </div>
      </div>
    `
    : '';

  const insuranceNoticeHtml =
    d.insuranceUnreconciled > 0
      ? `
      <div class="ins-notice">
        <strong>Insurance Notice:</strong> ${escapeHtml(
          d.fmtCurr(d.insuranceUnreconciled)
        )} is recorded as <em>Insurance Amount Not Received Till Date</em>. Customer Outstanding clears upon insurance settlement reconciliation.
      </div>
    `
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Receipt ${escapeHtml(receipt.receipt_number)} — A5</title>
  <style>
    @page {
      size: ${pageCssSize};
      margin: 6mm 7mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      width: 100%;
      background: #ffffff;
      color: #0f172a;
      font-family: 'Segoe UI', Inter, Arial, sans-serif;
      font-size: 10.5px;
      line-height: 1.35;
    }
    .a5-sheet {
      width: 100%;
      max-width: ${containerMaxWidth};
      margin: 0 auto;
      border: 1.5px solid #0a2540;
      border-radius: 8px;
      padding: ${isLandscape ? '8px 12px' : '11px 13px'};
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 8px;
      border-bottom: 2px solid #0a2540;
    }
    .hdr-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo {
      height: 40px;
      max-width: 115px;
      object-fit: contain;
    }
    .clinic-en {
      font-size: 13px;
      font-weight: 900;
      color: #0a2540;
      letter-spacing: 0.2px;
      text-transform: uppercase;
    }
    .clinic-ar {
      font-size: 11.5px;
      font-weight: 800;
      color: #1c8dcd;
    }
    .branch-meta {
      font-size: 9px;
      color: #475569;
      margin-top: 1px;
    }
    .voucher-box {
      text-align: right;
      shrink: 0;
    }
    .voucher-tag {
      display: inline-block;
      background: #0a2540;
      color: #ffffff;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.6px;
      padding: 3px 8px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .rcp-no {
      font-family: Consolas, 'Courier New', monospace;
      font-size: 12px;
      font-weight: 900;
      color: #ea580c;
      margin-top: 3px;
    }
    .rcp-date {
      font-size: 9.5px;
      color: #334155;
      font-weight: 600;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 12px;
      margin-top: 8px;
      padding: 7px 9px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      font-size: 9.8px;
    }
    .info-row span.k {
      color: #64748b;
      font-weight: 600;
      white-space: nowrap;
    }
    .info-row span.v {
      color: #0f172a;
      font-weight: 700;
      text-align: right;
    }
    table.pay-tbl {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 9.8px;
    }
    table.pay-tbl th {
      background: #0a2540;
      color: #ffffff;
      font-size: 8.8px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 5px 7px;
      text-align: left;
    }
    table.pay-tbl th.c-center, table.pay-tbl td.c-center {
      text-align: center;
    }
    table.pay-tbl th.c-amt, table.pay-tbl td.c-amt {
      text-align: right;
    }
    table.pay-tbl td {
      padding: 5px 7px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    table.pay-tbl td.c-num {
      width: 24px;
      color: #64748b;
      font-weight: 700;
    }
    table.pay-tbl td.c-amt {
      font-family: Consolas, 'Courier New', monospace;
      font-weight: 800;
      font-size: 10.5px;
      white-space: nowrap;
    }
    .m-title {
      font-weight: 800;
      color: #0f172a;
    }
    .m-sub {
      font-size: 8.6px;
      color: #475569;
      margin-top: 1px;
    }
    .st-settled {
      display: inline-block;
      padding: 1.5px 6px;
      border-radius: 99px;
      background: #dcfce7;
      color: #166534;
      font-size: 8px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .st-ins {
      display: inline-block;
      padding: 1.5px 6px;
      border-radius: 99px;
      background: #f3e8ff;
      color: #6b21a8;
      font-size: 8px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .st-pend {
      display: inline-block;
      padding: 1.5px 6px;
      border-radius: 99px;
      background: #fef3c7;
      color: #92400e;
      font-size: 8px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .tot-bar {
      margin-top: 7px;
      padding: 6px 9px;
      background: #ecfdf5;
      border: 1.2px solid #6ee7b7;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .words {
      font-size: 9px;
      color: #065f46;
      font-weight: 700;
    }
    .tot-val {
      font-family: Consolas, 'Courier New', monospace;
      font-size: 13.5px;
      font-weight: 900;
      color: #047857;
      white-space: nowrap;
    }
    .plan-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 5px;
      margin-top: 7px;
    }
    .plan-cell {
      padding: 4.5px 6px;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      background: #ffffff;
      text-align: center;
    }
    .plan-cell .lbl {
      display: block;
      font-size: 7.8px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
    }
    .plan-cell strong {
      font-family: Consolas, 'Courier New', monospace;
      font-size: 9.8px;
      font-weight: 900;
      color: #0f172a;
    }
    .txt-green { color: #047857 !important; }
    .txt-purple { color: #6b21a8 !important; }
    .txt-red { color: #be123c !important; }
    .ins-notice {
      margin-top: 6px;
      padding: 5px 8px;
      border-radius: 5px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      color: #92400e;
      font-size: 8.6px;
    }
    .remarks {
      margin-top: 6px;
      font-size: 9px;
      color: #334155;
    }
    .sig-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: ${isLandscape ? '12px' : '18px'};
      padding-top: 6px;
    }
    .sig-box {
      border-top: 1px dashed #64748b;
      padding-top: 4px;
      text-align: center;
      font-size: 8.8px;
      font-weight: 700;
      color: #475569;
    }
    .ftr {
      margin-top: 7px;
      padding-top: 4px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 8px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="a5-sheet">
    <div class="hdr">
      <div class="hdr-left">
        <img src="${escapeHtml(d.logoUrl)}" alt="Logo" class="logo" onerror="this.style.display='none'" />
        <div>
          <div class="clinic-ar">مجموعة الربيع الطبية</div>
          <div class="clinic-en">${escapeHtml(d.clinicName)}</div>
          <div class="branch-meta">
            ${escapeHtml(d.branchName)}${d.branchPhone ? ` • Tel: ${escapeHtml(d.branchPhone)}` : ''}
          </div>
          <div class="branch-meta">${escapeHtml(d.branchAddress)}</div>
        </div>
      </div>
      <div class="voucher-box">
        <div class="voucher-tag">Official Receipt • سند قبض</div>
        <div class="rcp-no">${escapeHtml(receipt.receipt_number)}</div>
        <div class="rcp-date">Date: ${escapeHtml(d.paymentDateFormatted)}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-row">
        <span class="k">Patient Name:</span>
        <span class="v">${escapeHtml(d.patientName)}</span>
      </div>
      <div class="info-row">
        <span class="k">File No / CPR:</span>
        <span class="v">${escapeHtml(d.fileNumber)}${d.cprNumber && d.cprNumber !== '-' ? ` / ${escapeHtml(d.cprNumber)}` : ''}</span>
      </div>
      <div class="info-row">
        <span class="k">Mobile No:</span>
        <span class="v">${escapeHtml(d.phone)}</span>
      </div>
      <div class="info-row">
        <span class="k">Treatment Plan:</span>
        <span class="v">${escapeHtml(d.planNumber !== '-' ? `${d.planNumber} • ${d.planTitle}` : d.planTitle)}</span>
      </div>
      <div class="info-row">
        <span class="k">Treating Doctor:</span>
        <span class="v">${escapeHtml(d.doctorName)}</span>
      </div>
      <div class="info-row">
        <span class="k">Collected By:</span>
        <span class="v">${escapeHtml(d.collectedBy)}</span>
      </div>
    </div>

    <table class="pay-tbl">
      <thead>
        <tr>
          <th>#</th>
          <th>Payment Method & Reference Breakup</th>
          <th class="c-center">Status</th>
          <th class="c-amt">Amount (BHD)</th>
        </tr>
      </thead>
      <tbody>
        ${splitRowsHtml}
      </tbody>
    </table>

    <div class="tot-bar">
      <div>
        <div style="font-size:8.2px;font-weight:800;text-transform:uppercase;color:#047857;">Total Receipt Entry (In Words)</div>
        <div class="words">${escapeHtml(d.amountWords)}</div>
      </div>
      <div class="tot-val">${escapeHtml(d.fmtCurr(receipt.amount))}</div>
    </div>

    ${planSummaryHtml}
    ${insuranceNoticeHtml}

    ${receipt.notes ? `<div class="remarks"><strong>Remarks:</strong> ${escapeHtml(receipt.notes)}</div>` : ''}

    <div class="sig-row">
      <div class="sig-box">Patient / Payer Signature</div>
      <div class="sig-box">Authorized Cashier (${escapeHtml(d.collectedBy)})</div>
    </div>

    <div class="ftr">
      <span>Thank you for choosing Al Rabeeh Dental &amp; Ortho Center</span>
      <span>A5 Official Receipt • Printed ${escapeHtml(new Date().toLocaleString('en-GB'))}</span>
    </div>
  </div>
</body>
</html>`;

  // Remove any stale print iframe
  const existingFrame = document.getElementById('al-rabeeh-a5-print-iframe');
  if (existingFrame && existingFrame.parentNode) {
    existingFrame.parentNode.removeChild(existingFrame);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'al-rabeeh-a5-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document || iframe.contentDocument;
  if (!doc || !win) return;

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      win.focus();
      win.print();
    } catch (err) {
      console.error('A5 Receipt print error:', err);
    }
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 3000);
  };

  // Wait briefly for logo image inside iframe to finish loading before opening Print dialog
  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.onload = () => setTimeout(triggerPrint, 80);
    img.onerror = () => setTimeout(triggerPrint, 80);
    setTimeout(triggerPrint, 600);
  } else {
    setTimeout(triggerPrint, 120);
  }
}
