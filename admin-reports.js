if (!window.GANPATI_CONFIG) {
  throw new Error('Site configuration failed to load.');
}

const { labProfile, utils } = window.GANPATI_CONFIG;
const { escapeHtml, formatDate, getReportFileUrl, getReportShareUrl, normalizePhone, normalizeTestKey } = utils;

const REPORT_DATA_NODE_ID = 'ganpatiGeneratedReportData';

const reportsBody = document.getElementById('reportsBody');
const uploadBtn = document.getElementById('uploadBtn');
const reportBuilderModal = document.getElementById('reportBuilderModal');
const reportBuilderForm = document.getElementById('reportBuilderForm');
const reportBuilderTitle = document.getElementById('reportBuilderTitle');
const reportBuilderReference = document.getElementById('reportBuilderReference');
const reportBuilderCloseBtn = document.getElementById('reportBuilderCloseBtn');
const cancelReportBuilderBtn = document.getElementById('cancelReportBuilderBtn');
const publishReportBtn = document.getElementById('publishReportBtn');
const reportBuilderStatus = document.getElementById('reportBuilderStatus');
const reportTestSearch = document.getElementById('reportTestSearch');
const availableTestsList = document.getElementById('availableTestsList');
const addCustomTestBtn = document.getElementById('addCustomTestBtn');
const selectedTestsBody = document.getElementById('selectedTestsBody');
const reportPreviewFrame = document.getElementById('reportPreviewFrame');
const fileUploadBtn = document.getElementById('fileUploadBtn');
const uploadReportModal = document.getElementById('uploadReportModal');
const uploadReportForm = document.getElementById('uploadReportForm');
const uploadReportCloseBtn = document.getElementById('uploadReportCloseBtn');
const cancelUploadReportBtn = document.getElementById('cancelUploadReportBtn');
const uploadReportStatus = document.getElementById('uploadReportStatus');
const uploadReportSubmitBtn = document.getElementById('uploadReportSubmitBtn');

const uploadFields = {
  patientName: document.getElementById('uploadReportPatientName'),
  patientPhone: document.getElementById('uploadReportPatientPhone'),
  summary: document.getElementById('uploadReportSummary'),
  file: document.getElementById('uploadReportFile'),
};

const formFields = {
  labName: document.getElementById('labName'),
  labAddress: document.getElementById('labAddress'),
  labPhone: document.getElementById('labPhone'),
  labWebsite: document.getElementById('labWebsite'),
  labEmail: document.getElementById('labEmail'),
  patientName: document.getElementById('patientName'),
  patientPhone: document.getElementById('patientPhone'),
  patientAge: document.getElementById('patientAge'),
  patientGender: document.getElementById('patientGender'),
  patientId: document.getElementById('patientId'),
  referredBy: document.getElementById('referredBy'),
  sampleCollectedAt: document.getElementById('sampleCollectedAt'),
  reportPublishedAt: document.getElementById('reportPublishedAt'),
  patientEmail: document.getElementById('patientEmail'),
  patientAddress: document.getElementById('patientAddress'),
  reportTitle: document.getElementById('reportTitle'),
  reportSubtitle: document.getElementById('reportSubtitle'),
  doctorComment: document.getElementById('doctorComment'),
};

let allReports = [];
let allTests = [];
let selectedTests = [];
let editingReportId = '';
let editingFilePath = '';
let editingReportReference = '';
let availableSearchTerm = '';

function getTodayInputValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function createReportReference() {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `RPT-${datePart}-${randomPart}`;
}

function createSelectedTest(test) {
  const itemKey = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const displayName = String(test?.test_name || test?.testName || 'New Test').trim();

  return {
    itemKey,
    sourceTestId: String(test?.id || '').trim(),
    testName: displayName,
    result: '',
    unit: '',
    range: '',
  };
}

function formatReportSummary(report) {
  const summary = String(report?.test_type || '').trim();
  if (!summary) {
    return 'Untitled Report';
  }

  return summary.length > 48 ? `${summary.slice(0, 45)}...` : summary;
}

function setBuilderStatus(message, state) {
  if (!reportBuilderStatus) {
    return;
  }

  reportBuilderStatus.textContent = message || '';
  reportBuilderStatus.dataset.state = state || '';
}

function setUploadStatus(message, state) {
  if (!uploadReportStatus) {
    return;
  }

  uploadReportStatus.textContent = message || '';
  uploadReportStatus.dataset.state = state || '';
}

function setPublishButtonState(isLoading) {
  if (!publishReportBtn) {
    return;
  }

  if (!publishReportBtn.dataset.originalLabel) {
    publishReportBtn.dataset.originalLabel = publishReportBtn.textContent;
  }

  publishReportBtn.disabled = isLoading;
  publishReportBtn.textContent = isLoading
    ? 'Publishing...'
    : editingReportId
      ? 'Update Report'
      : publishReportBtn.dataset.originalLabel;
}

function setUploadSubmitButtonState(isLoading) {
  if (!uploadReportSubmitBtn) {
    return;
  }

  if (!uploadReportSubmitBtn.dataset.originalLabel) {
    uploadReportSubmitBtn.dataset.originalLabel = uploadReportSubmitBtn.textContent;
  }

  uploadReportSubmitBtn.disabled = isLoading;
  uploadReportSubmitBtn.textContent = isLoading ? 'Uploading...' : uploadReportSubmitBtn.dataset.originalLabel;
}

function normalizeWebsite(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return '';
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

function getSafeWebsiteLabel(value) {
  const trimmed = String(value || '').trim();
  return trimmed.replace(/^https?:\/\//i, '');
}

function sanitizeFileName(value) {
  return String(value || 'report')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/_+/g, '_');
}

function getReportPayloadFromForm() {
  const reportReference = editingReportReference || createReportReference();

  return {
    kind: 'generated-lab-report',
    version: 1,
    reportReference,
    generatedAt: new Date().toISOString(),
    lab: {
      name: String(formFields.labName?.value || '').trim(),
      address: String(formFields.labAddress?.value || '').trim(),
      phone: String(formFields.labPhone?.value || '').trim(),
      website: normalizeWebsite(formFields.labWebsite?.value || ''),
      email: String(formFields.labEmail?.value || '').trim(),
    },
    patient: {
      name: String(formFields.patientName?.value || '').trim(),
      phone: String(formFields.patientPhone?.value || '').trim(),
      age: String(formFields.patientAge?.value || '').trim(),
      gender: String(formFields.patientGender?.value || '').trim(),
      patientId: String(formFields.patientId?.value || '').trim(),
      referredBy: String(formFields.referredBy?.value || '').trim(),
      sampleCollectedAt: String(formFields.sampleCollectedAt?.value || '').trim(),
      reportPublishedAt: String(formFields.reportPublishedAt?.value || '').trim(),
      email: String(formFields.patientEmail?.value || '').trim(),
      address: String(formFields.patientAddress?.value || '').trim(),
    },
    report: {
      title: String(formFields.reportTitle?.value || '').trim(),
      subtitle: String(formFields.reportSubtitle?.value || '').trim(),
      doctorComment: String(formFields.doctorComment?.value || '').trim(),
    },
    tests: selectedTests.map((item) => ({
      sourceTestId: item.sourceTestId,
      testName: String(item.testName || '').trim(),
      result: String(item.result || '').trim(),
      unit: String(item.unit || '').trim(),
      range: String(item.range || '').trim(),
    })),
  };
}

function validateReportPayload(payload) {
  if (!payload.patient.name) {
    return 'Enter the patient name before publishing.';
  }

  if (normalizePhone(payload.patient.phone).length < 10) {
    return 'Enter a valid patient phone number before publishing.';
  }

  if (!payload.lab.name || !payload.lab.address || !payload.lab.phone) {
    return 'Complete the lab details before publishing the report.';
  }

  if (!payload.report.title) {
    return 'Enter a report title before publishing.';
  }

  if (!payload.tests.length) {
    return 'Add at least one test row to the report.';
  }

  const incompleteRow = payload.tests.find((item) => !item.testName || !item.result);
  if (incompleteRow) {
    return 'Every selected test row needs at least a test name and result.';
  }

  return '';
}

function getReportFilePath(payload) {
  if (editingFilePath) {
    return editingFilePath;
  }

  const phoneFolder = normalizePhone(payload.patient.phone) || 'reports';
  const slugBase = normalizeTestKey(payload.patient.name || payload.report.title || payload.reportReference) || 'report';
  return `${phoneFolder}/${payload.reportReference}_${slugBase}.html`;
}

function buildGeneratedReportHtml(payload) {
  const printDate = formatDate(payload.patient.reportPublishedAt || payload.generatedAt);
  const sampleDate = formatDate(payload.patient.sampleCollectedAt);
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');

  const reportRows = payload.tests
    .map(
      (item, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(item.testName)}</td>
          <td><strong>${escapeHtml(item.result)}</strong></td>
          <td>${escapeHtml(item.unit || '-')}</td>
          <td>${escapeHtml(item.range || '-')}</td>
        </tr>
      `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(payload.report.title)} - ${escapeHtml(payload.patient.name)}</title>
  <style>
    :root {
      --text: #1f2937;
      --muted: #6b7280;
      --border: #d1d5db;
      --surface: #ffffff;
      --surface-2: #f9fafb;
      --accent: #e8621c;
      --accent-2: #f59e0b;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Arial, Helvetica, sans-serif;
      color: var(--text);
      background: #f3f4f6;
      line-height: 1.5;
    }
    .page {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px;
    }
    .report-shell {
      background: var(--surface);
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.12);
    }
    .screen-actions {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: center;
      padding: 16px 24px;
      background: linear-gradient(135deg, rgba(232, 98, 28, 0.08), rgba(245, 158, 11, 0.08));
      border-bottom: 1px solid rgba(209, 213, 219, 0.8);
    }
    .screen-actions strong { font-size: 14px; }
    .screen-actions button {
      border: none;
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      color: #fff;
      border-radius: 999px;
      padding: 10px 16px;
      font-weight: 700;
      cursor: pointer;
    }
    .report-body {
      padding: 28px;
    }
    .report-header {
      display: flex;
      justify-content: space-between;
      gap: 24px;
      align-items: flex-start;
      padding-bottom: 20px;
      border-bottom: 2px solid rgba(232, 98, 28, 0.16);
      margin-bottom: 20px;
    }
    .report-brand h1 {
      margin: 0 0 8px;
      font-size: 28px;
      line-height: 1.1;
    }
    .report-brand p,
    .report-meta span,
    .info-card span,
    .doctor-note p,
    .footer-note {
      color: var(--muted);
    }
    .report-meta {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 220px;
      padding: 16px;
      border-radius: 16px;
      background: var(--surface-2);
      border: 1px solid var(--border);
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 20px;
    }
    .info-card {
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      background: var(--surface-2);
    }
    .info-card h2 {
      margin: 0 0 12px;
      font-size: 18px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 0;
      border-bottom: 1px solid rgba(209, 213, 219, 0.7);
    }
    .info-row:last-child { border-bottom: none; padding-bottom: 0; }
    .info-row strong { text-align: right; }
    .results-section {
      margin-bottom: 20px;
    }
    .results-section h2 {
      margin: 0 0 12px;
      font-size: 20px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid var(--border);
      overflow: hidden;
      border-radius: 16px;
    }
    th, td {
      padding: 12px 14px;
      border-bottom: 1px solid var(--border);
      text-align: left;
      vertical-align: middle;
      font-size: 14px;
    }
    th {
      background: #fff4ea;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-size: 12px;
      color: var(--muted);
    }
    tr:last-child td { border-bottom: none; }
    .doctor-note {
      padding: 16px;
      border-radius: 16px;
      background: #fff8f1;
      border: 1px solid rgba(232, 98, 28, 0.18);
      margin-bottom: 20px;
    }
    .doctor-note h2 {
      margin: 0 0 8px;
      font-size: 18px;
    }
    .footer-note {
      font-size: 12px;
      border-top: 1px solid var(--border);
      padding-top: 14px;
    }
    @media print {
      body { background: #fff; }
      .page { padding: 0; max-width: none; }
      .report-shell { box-shadow: none; border-radius: 0; }
      .screen-actions { display: none; }
      .report-body { padding: 24px; }
    }
    @media (max-width: 768px) {
      .report-header,
      .info-grid {
        grid-template-columns: 1fr;
        display: grid;
      }
      .report-header { gap: 16px; }
      .info-row {
        flex-direction: column;
        align-items: flex-start;
      }
      .info-row strong { text-align: left; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="report-shell">
      <div class="screen-actions">
        <strong>${escapeHtml(payload.report.title)}</strong>
        <button type="button" onclick="window.print()">Print / Save PDF</button>
      </div>
      <div class="report-body">
        <div class="report-header">
          <div class="report-brand">
            <h1>${escapeHtml(payload.lab.name)}</h1>
            <p>${escapeHtml(payload.lab.address)}</p>
            <p>Phone: ${escapeHtml(payload.lab.phone)}${payload.lab.email ? ` | Email: ${escapeHtml(payload.lab.email)}` : ''}</p>
            <p>${payload.lab.website ? `<a href="${escapeHtml(payload.lab.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(getSafeWebsiteLabel(payload.lab.website))}</a>` : ''}</p>
          </div>
          <div class="report-meta">
            <strong>${escapeHtml(payload.report.title)}</strong>
            <span>Reference: ${escapeHtml(payload.reportReference)}</span>
            <span>Published: ${escapeHtml(printDate || '-')}</span>
            <span>Sample Date: ${escapeHtml(sampleDate || '-')}</span>
          </div>
        </div>

        <div class="info-grid">
          <section class="info-card">
            <h2>Patient Details</h2>
            <div class="info-row"><span>Name</span><strong>${escapeHtml(payload.patient.name)}</strong></div>
            <div class="info-row"><span>Phone</span><strong>${escapeHtml(payload.patient.phone || '-')}</strong></div>
            <div class="info-row"><span>Age / Gender</span><strong>${escapeHtml([payload.patient.age, payload.patient.gender].filter(Boolean).join(' / ') || '-')}</strong></div>
            <div class="info-row"><span>Patient ID</span><strong>${escapeHtml(payload.patient.patientId || '-')}</strong></div>
            <div class="info-row"><span>Patient Email</span><strong>${escapeHtml(payload.patient.email || '-')}</strong></div>
            <div class="info-row"><span>Address</span><strong>${escapeHtml(payload.patient.address || '-')}</strong></div>
          </section>

          <section class="info-card">
            <h2>Report Overview</h2>
            <div class="info-row"><span>Referred By</span><strong>${escapeHtml(payload.patient.referredBy || '-')}</strong></div>
            <div class="info-row"><span>Subtitle</span><strong>${escapeHtml(payload.report.subtitle || '-')}</strong></div>
            <div class="info-row"><span>Total Tests</span><strong>${escapeHtml(String(payload.tests.length))}</strong></div>
            <div class="info-row"><span>Generated From</span><strong>Ganpati Admin Web Panel</strong></div>
          </section>
        </div>

        <section class="results-section">
          <h2>Observed Values</h2>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Test Name</th>
                <th>Result</th>
                <th>Unit</th>
                <th>Reference Range</th>
              </tr>
            </thead>
            <tbody>
              ${reportRows}
            </tbody>
          </table>
        </section>

        ${payload.report.doctorComment
          ? `
            <section class="doctor-note">
              <h2>Doctor Comment / Notes</h2>
              <p>${escapeHtml(payload.report.doctorComment).replace(/\n/g, '<br />')}</p>
            </section>
          `
          : ''}

        <p class="footer-note">This report was generated electronically and published through the Ganpati Laboratory admin panel. Please consult your doctor for medical interpretation.</p>
      </div>
    </div>
  </div>
  <script id="${REPORT_DATA_NODE_ID}" type="application/json">${safeJson}</script>
</body>
</html>`;
}

function extractGeneratedReportPayload(html) {
  if (!html) {
    return null;
  }

  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  const node = doc.getElementById(REPORT_DATA_NODE_ID);
  if (!node?.textContent) {
    return null;
  }

  try {
    return JSON.parse(node.textContent);
  } catch (error) {
    return null;
  }
}

function renderPreview() {
  if (!reportPreviewFrame) {
    return;
  }

  const payload = getReportPayloadFromForm();
  reportBuilderReference.textContent = payload.reportReference || 'Draft';
  reportPreviewFrame.srcdoc = buildGeneratedReportHtml(payload);
}

function renderAvailableTests() {
  if (!availableTestsList) {
    return;
  }

  const filteredTests = allTests.filter((item) => {
    if (!availableSearchTerm) {
      return true;
    }

    const haystack = [item.test_name, item.test_code, item.category].map((value) => String(value || '').toLowerCase()).join(' ');
    return haystack.includes(availableSearchTerm);
  });

  if (!filteredTests.length) {
    availableTestsList.innerHTML = '<div class="loading-row">No matching tests found in Supabase.</div>';
    return;
  }

  availableTestsList.innerHTML = filteredTests
    .slice(0, 18)
    .map(
      (item) => `
        <button type="button" class="report-catalog-item" data-add-report-test="${escapeHtml(String(item.id || ''))}">
          <strong>${escapeHtml(item.test_name || 'Untitled Test')}</strong>
          <span>${escapeHtml(item.category || 'General Test')}</span>
        </button>
      `
    )
    .join('');
}

function renderSelectedTests() {
  if (!selectedTestsBody) {
    return;
  }

  if (!selectedTests.length) {
    selectedTestsBody.innerHTML = '<tr><td colspan="5" class="loading-row">No tests added yet</td></tr>';
    renderPreview();
    return;
  }

  selectedTestsBody.innerHTML = selectedTests
    .map(
      (item) => `
        <tr data-selected-test-row="${escapeHtml(item.itemKey)}">
          <td><input type="text" value="${escapeHtml(item.testName)}" data-test-field="testName" data-test-row="${escapeHtml(item.itemKey)}" /></td>
          <td><input type="text" value="${escapeHtml(item.result)}" data-test-field="result" data-test-row="${escapeHtml(item.itemKey)}" /></td>
          <td><input type="text" value="${escapeHtml(item.unit)}" data-test-field="unit" data-test-row="${escapeHtml(item.itemKey)}" /></td>
          <td><input type="text" value="${escapeHtml(item.range)}" data-test-field="range" data-test-row="${escapeHtml(item.itemKey)}" /></td>
          <td>
            <button type="button" class="btn-action danger" data-remove-selected-test="${escapeHtml(item.itemKey)}">Remove</button>
          </td>
        </tr>
      `
    )
    .join('');

  renderPreview();
}

function applyDefaultReportValues() {
  if (formFields.labName) formFields.labName.value = labProfile?.name || 'Ganpati Laboratory';
  if (formFields.labAddress) formFields.labAddress.value = labProfile?.address || '';
  if (formFields.labPhone) formFields.labPhone.value = labProfile?.phone || '';
  if (formFields.labWebsite) formFields.labWebsite.value = labProfile?.website || '';
  if (formFields.labEmail) formFields.labEmail.value = labProfile?.email || '';
  if (formFields.patientName) formFields.patientName.value = '';
  if (formFields.patientPhone) formFields.patientPhone.value = '';
  if (formFields.patientAge) formFields.patientAge.value = '';
  if (formFields.patientGender) formFields.patientGender.value = '';
  if (formFields.patientId) formFields.patientId.value = '';
  if (formFields.referredBy) formFields.referredBy.value = '';
  if (formFields.patientEmail) formFields.patientEmail.value = '';
  if (formFields.patientAddress) formFields.patientAddress.value = '';
  if (formFields.reportTitle) formFields.reportTitle.value = '';
  if (formFields.reportSubtitle) formFields.reportSubtitle.value = '';
  if (formFields.doctorComment) formFields.doctorComment.value = '';
  if (formFields.sampleCollectedAt) formFields.sampleCollectedAt.value = getTodayInputValue();
  if (formFields.reportPublishedAt) formFields.reportPublishedAt.value = getTodayInputValue();
}

function openReportBuilder(mode, payload) {
  editingReportId = mode === 'edit' ? String(payload?.reportId || '') : '';
  editingFilePath = mode === 'edit' ? String(payload?.filePath || '') : '';
  editingReportReference = mode === 'edit' ? String(payload?.reportReference || '') : '';
  selectedTests = Array.isArray(payload?.tests)
    ? payload.tests.map((item) => ({
      itemKey: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sourceTestId: String(item.sourceTestId || '').trim(),
      testName: String(item.testName || '').trim(),
      result: String(item.result || '').trim(),
      unit: String(item.unit || '').trim(),
      range: String(item.range || '').trim(),
    }))
    : [];

  applyDefaultReportValues();

  if (mode === 'edit' && payload) {
    if (formFields.labName) formFields.labName.value = payload.lab?.name;
    if (formFields.labAddress) formFields.labAddress.value = payload.lab?.address;
    if (formFields.labPhone) formFields.labPhone.value = payload.lab?.phone;
    if (formFields.labWebsite) formFields.labWebsite.value = payload.lab?.website;
    if (formFields.labEmail) formFields.labEmail.value = payload.lab?.email;

    if (formFields.patientName) formFields.patientName.value = payload.patient?.name || '';
    if (formFields.patientPhone) formFields.patientPhone.value = payload.patient?.phone || '';
    if (formFields.patientAge) formFields.patientAge.value = payload.patient?.age || '';
    if (formFields.patientGender) formFields.patientGender.value = payload.patient?.gender || '';
    if (formFields.patientId) formFields.patientId.value = payload.patient?.patientId || '';
    if (formFields.referredBy) formFields.referredBy.value = payload.patient?.referredBy || '';
    if (formFields.sampleCollectedAt) formFields.sampleCollectedAt.value = payload.patient?.sampleCollectedAt || getTodayInputValue();
    if (formFields.reportPublishedAt) formFields.reportPublishedAt.value = payload.patient?.reportPublishedAt || getTodayInputValue();
    if (formFields.patientEmail) formFields.patientEmail.value = payload.patient?.email || '';
    if (formFields.patientAddress) formFields.patientAddress.value = payload.patient?.address || '';

    if (formFields.reportTitle) formFields.reportTitle.value = payload.report?.title || '';
    if (formFields.reportSubtitle) formFields.reportSubtitle.value = payload.report?.subtitle || '';
    if (formFields.doctorComment) formFields.doctorComment.value = payload.report?.doctorComment || '';
  }

  reportBuilderTitle.textContent = mode === 'edit' ? 'Edit Generated Report' : 'Generate Web Report';
  reportBuilderReference.textContent = editingReportReference || 'Draft';
  publishReportBtn.textContent = mode === 'edit' ? 'Update Report' : 'Publish Report';
  availableSearchTerm = '';
  reportTestSearch.value = '';
  setBuilderStatus('', '');
  renderAvailableTests();
  renderSelectedTests();
  reportBuilderModal.style.display = 'flex';
}

function closeReportBuilder() {
  reportBuilderModal.style.display = 'none';
  editingReportId = '';
  editingFilePath = '';
  editingReportReference = '';
  selectedTests = [];
  availableSearchTerm = '';
  reportBuilderForm.reset();
  applyDefaultReportValues();
  renderAvailableTests();
  renderSelectedTests();
  setBuilderStatus('', '');
}

function openUploadModal() {
  if (!uploadReportModal || !uploadReportForm) {
    return;
  }

  uploadReportForm.reset();
  setUploadStatus('', '');
  uploadReportModal.style.display = 'flex';
}

function closeUploadModal() {
  if (!uploadReportModal || !uploadReportForm) {
    return;
  }

  uploadReportModal.style.display = 'none';
  uploadReportForm.reset();
  setUploadStatus('', '');
}

function getUploadedReportFilePath(file, patientPhone, summary) {
  const phoneFolder = normalizePhone(patientPhone) || 'reports';
  const timeStamp = Date.now();
  const extensionMatch = String(file?.name || '').match(/(\.[a-zA-Z0-9]+)$/);
  const extension = extensionMatch ? extensionMatch[1].toLowerCase() : '.pdf';
  const slugBase = sanitizeFileName(summary || file?.name || 'report');
  return `${phoneFolder}/${timeStamp}_${slugBase}${extension}`;
}

async function copyText(button, value, successLabel) {
  if (!value) {
    return;
  }

  const originalText = button.textContent;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
    } else {
      const helperInput = document.createElement('textarea');
      helperInput.value = value;
      document.body.appendChild(helperInput);
      helperInput.select();
      document.execCommand('copy');
      helperInput.remove();
    }

    button.textContent = successLabel;
  } catch (error) {
    console.error('Copy failed:', error);
    button.textContent = 'Copy failed';
  }

  window.setTimeout(() => {
    button.textContent = originalText;
  }, 1800);
}

async function loadTests() {
  const { data, error } = await window.sb.from('test_prices').select('*').order('sort_order');
  if (error) {
    console.error('Failed to load test catalogue:', error);
    if (availableTestsList) {
      availableTestsList.innerHTML = '<div class="loading-row">Could not load test catalogue.</div>';
    }
    return;
  }

  allTests = Array.isArray(data) ? data : [];
  renderAvailableTests();
}

async function loadReports() {
  const { data, error } = await window.sb
    .from('reports')
    .select('*')
    .order('uploaded_at', { ascending: false });

  if (error) {
    console.error('Error loading reports:', error);
    if (reportsBody) {
      reportsBody.innerHTML = '<tr><td colspan="6" class="loading-row">Could not load reports</td></tr>';
    }
    return;
  }

  allReports = Array.isArray(data) ? data : [];
  renderReports();
}

function renderReports() {
  if (!reportsBody) {
    return;
  }

  if (!allReports.length) {
    reportsBody.innerHTML = '<tr><td colspan="6" class="loading-row">No reports uploaded yet</td></tr>';
    return;
  }

  reportsBody.innerHTML = allReports
    .map((report) => {
      const fileUrl = getReportFileUrl(report.file_path);
      const shareUrl = getReportShareUrl(report.id);
      const isGeneratedReport = /\.html?$/i.test(String(report.file_path || ''));

      return `
        <tr>
          <td><strong>${escapeHtml(report.patient_name || 'Unknown')}</strong></td>
          <td>${escapeHtml(report.patient_phone || '-')}</td>
          <td>${escapeHtml(formatReportSummary(report))}</td>
          <td>
            <span class="status-badge ${isGeneratedReport ? 'status-confirmed' : 'status-pending'}">
              ${isGeneratedReport ? 'Web Report' : 'Uploaded File'}
            </span>
          </td>
          <td>${formatDate(report.uploaded_at)}</td>
          <td>
            <div class="table-actions">
              <a class="btn-action" href="${fileUrl}" target="_blank" rel="noopener noreferrer">Open Report</a>
              <button class="btn-action" type="button" data-copy-report-link="${escapeHtml(shareUrl)}">Copy Direct Link</button>
              ${isGeneratedReport
                ? `<button class="btn-action" type="button" data-edit-report="${escapeHtml(String(report.id || ''))}">Edit</button>`
                : ''}
              <button class="btn-action danger" type="button" data-delete-report="${escapeHtml(String(report.id || ''))}" data-delete-file="${escapeHtml(report.file_path || '')}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function loadGeneratedReportForEditing(reportId) {
  const report = allReports.find((item) => String(item.id) === String(reportId));
  if (!report) {
    throw new Error('Report not found.');
  }

  const { data, error } = await window.sb.storage.from('reports').download(report.file_path);
  if (error) {
    throw error;
  }

  const html = await data.text();
  const payload = extractGeneratedReportPayload(html);
  if (!payload) {
    throw new Error('Only generated web reports can be edited.');
  }

  return {
    ...payload,
    reportId: report.id,
    filePath: report.file_path,
  };
}

async function publishReport(event) {
  event.preventDefault();
  const payload = getReportPayloadFromForm();
  const validationMessage = validateReportPayload(payload);

  if (validationMessage) {
    setBuilderStatus(validationMessage, 'error');
    return;
  }

  setPublishButtonState(true);
  setBuilderStatus('', '');

  const filePath = getReportFilePath(payload);
  const fileName = `${payload.reportReference}.html`;
  const reportHtml = buildGeneratedReportHtml(payload);
  const reportBlob = new Blob([reportHtml], { type: 'text/html;charset=utf-8' });
  const reportSummary = payload.tests.map((item) => item.testName).join(', ');

  try {
    const { error: uploadError } = await window.sb.storage.from('reports').upload(filePath, reportBlob, {
      contentType: 'text/html;charset=utf-8',
      upsert: true,
    });

    if (uploadError) {
      throw uploadError;
    }

    const dbPayload = {
      patient_name: payload.patient.name,
      patient_phone: payload.patient.phone,
      test_type: reportSummary,
      file_path: filePath,
      file_name: fileName,
    };

    let dbError = null;

    if (editingReportId) {
      ({ error: dbError } = await window.sb.from('reports').update(dbPayload).eq('id', editingReportId));
    } else {
      ({ error: dbError } = await window.sb.from('reports').insert(dbPayload));
    }

    if (dbError) {
      throw dbError;
    }

    setBuilderStatus(
      editingReportId
        ? 'Report updated and re-published to the website successfully.'
        : 'Report published successfully. It is now available on the website.',
      'success'
    );

    await loadReports();
    window.setTimeout(() => {
      closeReportBuilder();
    }, 700);
  } catch (error) {
    console.error('Failed to publish report:', error);
    setBuilderStatus(`Could not publish the report: ${error.message}`, 'error');
  } finally {
    setPublishButtonState(false);
  }
}

async function uploadManualReport(event) {
  event.preventDefault();

  const patientName = String(uploadFields.patientName?.value || '').trim();
  const patientPhone = String(uploadFields.patientPhone?.value || '').trim();
  const reportSummary = String(uploadFields.summary?.value || '').trim();
  const file = uploadFields.file?.files?.[0] || null;
  const cleanPhone = normalizePhone(patientPhone);

  if (!patientName) {
    setUploadStatus('Enter the patient name before uploading.', 'error');
    return;
  }

  if (cleanPhone.length < 10) {
    setUploadStatus('Enter a valid patient phone number before uploading.', 'error');
    return;
  }

  if (!reportSummary) {
    setUploadStatus('Enter a report summary before uploading.', 'error');
    return;
  }

  if (!file) {
    setUploadStatus('Choose a report file before uploading.', 'error');
    return;
  }

  setUploadSubmitButtonState(true);
  setUploadStatus('', '');

  const filePath = getUploadedReportFilePath(file, patientPhone, reportSummary);

  try {
    const { error: uploadError } = await window.sb.storage.from('reports').upload(filePath, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: true,
    });

    if (uploadError) {
      throw uploadError;
    }

    const { error: dbError } = await window.sb.from('reports').insert({
      patient_name: patientName,
      patient_phone: patientPhone,
      test_type: reportSummary,
      file_path: filePath,
      file_name: file.name,
    });

    if (dbError) {
      throw dbError;
    }

    setUploadStatus('Report uploaded successfully. It is now available on the website.', 'success');
    await loadReports();
    window.setTimeout(() => {
      closeUploadModal();
    }, 700);
  } catch (error) {
    console.error('Report upload failed:', error);
    setUploadStatus(`Could not upload the report: ${error.message}`, 'error');
  } finally {
    setUploadSubmitButtonState(false);
  }
}

async function deleteReport(id, filePath) {
  if (!window.confirm('Delete this report? This cannot be undone.')) {
    return;
  }

  try {
    if (filePath) {
      await window.sb.storage.from('reports').remove([filePath]);
    }

    const { error } = await window.sb.from('reports').delete().eq('id', id);
    if (error) {
      throw error;
    }

    await loadReports();
  } catch (error) {
    console.error('Delete failed:', error);
    alert(`Failed to delete: ${error.message}`);
  }
}

uploadBtn?.addEventListener('click', () => {
  openReportBuilder('create');
});

fileUploadBtn?.addEventListener('click', openUploadModal);

reportBuilderCloseBtn?.addEventListener('click', closeReportBuilder);
cancelReportBuilderBtn?.addEventListener('click', closeReportBuilder);
reportBuilderForm?.addEventListener('submit', publishReport);
uploadReportCloseBtn?.addEventListener('click', closeUploadModal);
cancelUploadReportBtn?.addEventListener('click', closeUploadModal);
uploadReportForm?.addEventListener('submit', uploadManualReport);

reportBuilderForm?.addEventListener('input', (event) => {
  const target = event.target;
  if (target?.matches('[data-test-field][data-test-row]')) {
    const rowId = target.dataset.testRow;
    const field = target.dataset.testField;
    selectedTests = selectedTests.map((item) =>
      item.itemKey === rowId
        ? {
          ...item,
          [field]: target.value,
        }
        : item
    );
  }

  renderPreview();
});

reportBuilderForm?.addEventListener('change', renderPreview);

reportTestSearch?.addEventListener('input', (event) => {
  availableSearchTerm = String(event.target.value || '').trim().toLowerCase();
  renderAvailableTests();
});

availableTestsList?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-add-report-test]');
  if (!button) {
    return;
  }

  const selectedTest = allTests.find((item) => String(item.id) === String(button.dataset.addReportTest || ''));
  if (!selectedTest) {
    return;
  }

  selectedTests = [...selectedTests, createSelectedTest(selectedTest)];
  renderSelectedTests();
});

addCustomTestBtn?.addEventListener('click', () => {
  selectedTests = [
    ...selectedTests,
    createSelectedTest({
      test_name: `Custom Test ${selectedTests.length + 1}`,
    }),
  ];
  renderSelectedTests();
});

selectedTestsBody?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-selected-test]');
  if (!button) {
    return;
  }

  selectedTests = selectedTests.filter((item) => item.itemKey !== button.dataset.removeSelectedTest);
  renderSelectedTests();
});

reportsBody?.addEventListener('click', async (event) => {
  const copyButton = event.target.closest('[data-copy-report-link]');
  if (copyButton) {
    await copyText(copyButton, copyButton.dataset.copyReportLink || '', 'Link copied');
    return;
  }

  const editButton = event.target.closest('[data-edit-report]');
  if (editButton) {
    try {
      const payload = await loadGeneratedReportForEditing(editButton.dataset.editReport || '');
      openReportBuilder('edit', payload);
    } catch (error) {
      console.error('Edit load failed:', error);
      alert(error.message || 'Could not load this generated report for editing.');
    }
    return;
  }

  const deleteButton = event.target.closest('[data-delete-report]');
  if (deleteButton) {
    await deleteReport(deleteButton.dataset.deleteReport || '', deleteButton.dataset.deleteFile || '');
  }
});

document.querySelectorAll('.modal-overlay').forEach((overlay) => {
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      if (overlay === reportBuilderModal) {
        closeReportBuilder();
      }

      if (overlay === uploadReportModal) {
        closeUploadModal();
      }
    }
  });
});

document.addEventListener('DOMContentLoaded', async () => {
  applyDefaultReportValues();
  renderSelectedTests();
  await Promise.all([loadTests(), loadReports()]);
});

/* ═══ PDF Export ═══ */
const exportPdfBtn = document.getElementById('exportPdfBtn');

function buildPdfReport() {
  const payload = getReportPayloadFromForm();
  const validationMsg = validateReportPayload(payload);
  if (validationMsg) {
    setBuilderStatus(validationMsg, 'error');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 0;

  const blue = [0, 84, 166];     // #0054A6
  const yellow = [255, 222, 0];  // #FFDE00
  const darkText = [26, 35, 50];
  const muted = [90, 106, 126];
  const white = [255, 255, 255];
  const lightBg = [244, 247, 249];
  const borderColor = [200, 210, 220];

  function addNewPage() {
    doc.addPage();
    y = 12;
  }

  function checkPageBreak(needed) {
    if (y + needed > pageH - 20) {
      addNewPage();
    }
  }

  // ─── Header Bar (Blue) ───
  doc.setFillColor(...blue);
  doc.rect(0, 0, pageW, 28, 'F');

  // Yellow accent stripe
  doc.setFillColor(...yellow);
  doc.rect(0, 28, pageW, 3, 'F');

  // Lab name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...white);
  doc.text(payload.lab.name || 'Ganpati Laboratory', margin, 12);

  // Lab address line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(220, 230, 245);
  const addressLine = [payload.lab.address, payload.lab.phone].filter(Boolean).join('  |  ');
  doc.text(addressLine, margin, 18);

  // Lab email/website
  const contactLine = [payload.lab.email, payload.lab.website ? getSafeWebsiteLabel(payload.lab.website) : ''].filter(Boolean).join('  |  ');
  if (contactLine) {
    doc.text(contactLine, margin, 23);
  }

  // Report title on the right side of header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...yellow);
  doc.text(payload.report.title || 'Lab Report', pageW - margin, 12, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(220, 230, 245);
  doc.text(`Ref: ${payload.reportReference}`, pageW - margin, 18, { align: 'right' });
  const reportDate = payload.patient.reportPublishedAt ? formatDate(payload.patient.reportPublishedAt) : formatDate(new Date().toISOString());
  doc.text(`Date: ${reportDate}`, pageW - margin, 23, { align: 'right' });

  y = 36;

  // ─── Patient Details Box ───
  doc.setFillColor(...lightBg);
  doc.roundedRect(margin, y, contentW, 30, 3, 3, 'F');
  doc.setDrawColor(...borderColor);
  doc.roundedRect(margin, y, contentW, 30, 3, 3, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...blue);
  doc.text('PATIENT DETAILS', margin + 5, y + 6);

  const leftCol = margin + 5;
  const rightCol = margin + contentW / 2 + 5;
  let py = y + 13;

  const patientFields = [
    [['Name', payload.patient.name], ['Patient ID', payload.patient.patientId || '-']],
    [['Phone', payload.patient.phone], ['Age / Gender', [payload.patient.age, payload.patient.gender].filter(Boolean).join(' / ') || '-']],
    [['Referred By', payload.patient.referredBy || '-'], ['Sample Date', payload.patient.sampleCollectedAt ? formatDate(payload.patient.sampleCollectedAt) : '-']],
  ];

  doc.setFontSize(8);
  patientFields.forEach(row => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...muted);
    doc.text(row[0][0] + ':', leftCol, py);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkText);
    doc.text(String(row[0][1] || '-'), leftCol + 25, py);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...muted);
    doc.text(row[1][0] + ':', rightCol, py);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkText);
    doc.text(String(row[1][1] || '-'), rightCol + 25, py);
    py += 5;
  });

  y += 36;

  // ─── Test Results Table ───
  checkPageBreak(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...darkText);
  doc.text('TEST RESULTS', margin, y);
  y += 5;

  // Table header
  const colWidths = [10, contentW * 0.35, contentW * 0.18, contentW * 0.15, contentW * 0.32 - 10];
  const colX = [margin];
  for (let i = 1; i < colWidths.length; i++) {
    colX.push(colX[i - 1] + colWidths[i - 1]);
  }
  const headerH = 8;
  const rowH = 7;

  // Header row
  doc.setFillColor(...blue);
  doc.rect(margin, y, contentW, headerH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...white);
  const headers = ['#', 'TEST NAME', 'RESULT', 'UNIT', 'REFERENCE RANGE'];
  headers.forEach((h, i) => {
    doc.text(h, colX[i] + 2, y + 5.5);
  });
  y += headerH;

  // Table rows
  payload.tests.forEach((test, index) => {
    checkPageBreak(rowH + 2);

    // Alternating row bg
    if (index % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, rowH, 'F');
    }

    // Row border
    doc.setDrawColor(230, 235, 240);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);

    doc.setFontSize(7.5);

    // # column
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...muted);
    doc.text(String(index + 1), colX[0] + 2, y + 5);

    // Test name
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkText);
    const testName = String(test.testName || '');
    const maxNameW = colWidths[1] - 4;
    const truncatedName = doc.getStringUnitWidth(testName) * 7.5 / doc.internal.scaleFactor > maxNameW
      ? testName.substring(0, 30) + '...'
      : testName;
    doc.text(truncatedName, colX[1] + 2, y + 5);

    // Result (bold, blue for emphasis)
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...blue);
    doc.text(String(test.result || '-'), colX[2] + 2, y + 5);

    // Unit
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...muted);
    doc.text(String(test.unit || '-'), colX[3] + 2, y + 5);

    // Range
    doc.setTextColor(...muted);
    doc.text(String(test.range || '-'), colX[4] + 2, y + 5);

    y += rowH;
  });

  // Bottom border of table
  doc.setDrawColor(...blue);
  doc.setLineWidth(0.5);
  doc.line(margin, y, margin + contentW, y);
  y += 4;

  // Total tests count
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...muted);
  doc.text(`Total Tests: ${payload.tests.length}`, margin, y + 3);
  y += 8;

  // ─── Doctor Notes (if any) ───
  if (payload.report.doctorComment) {
    checkPageBreak(20);
    doc.setFillColor(255, 248, 240);
    const noteLines = doc.splitTextToSize(payload.report.doctorComment, contentW - 10);
    const noteH = Math.max(16, noteLines.length * 4 + 12);
    doc.roundedRect(margin, y, contentW, noteH, 2, 2, 'F');
    doc.setDrawColor(232, 180, 100);
    doc.roundedRect(margin, y, contentW, noteH, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...darkText);
    doc.text('DOCTOR NOTES', margin + 5, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...muted);
    doc.text(noteLines, margin + 5, y + 12);
    y += noteH + 5;
  }

  // ─── Footer ───
  const footerY = pageH - 18;
  doc.setDrawColor(...borderColor);
  doc.line(margin, footerY, pageW - margin, footerY);

  doc.setFillColor(...blue);
  doc.rect(0, pageH - 5, pageW, 5, 'F');

  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...muted);
  doc.text(
    'This report was generated electronically through the Ganpati Laboratory admin panel. Please consult your doctor for medical interpretation.',
    pageW / 2,
    footerY + 4,
    { align: 'center' }
  );

  doc.setFontSize(6);
  doc.setTextColor(...blue);
  const footerContact = [payload.lab.phone, payload.lab.email, getSafeWebsiteLabel(payload.lab.website)].filter(Boolean).join('  |  ');
  if (footerContact) {
    doc.text(footerContact, pageW / 2, footerY + 8, { align: 'center' });
  }

  // ─── Save ───
  const safeName = (payload.patient.name || 'report').replace(/[^a-zA-Z0-9]/g, '_');
  const fileName = `${payload.reportReference}_${safeName}.pdf`;
  doc.save(fileName);
  setBuilderStatus('PDF exported successfully!', 'success');
}

exportPdfBtn?.addEventListener('click', () => {
  try {
    buildPdfReport();
  } catch (err) {
    console.error('PDF export failed:', err);
    setBuilderStatus('PDF export failed: ' + err.message, 'error');
  }
});
