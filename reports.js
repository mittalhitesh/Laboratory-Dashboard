if (!window.GANPATI_CONFIG) {
  throw new Error('Site configuration failed to load.');
}

const { createSupabaseClient, utils } = window.GANPATI_CONFIG;
const { escapeHtml, formatDate, getReportFileUrl, getReportShareUrl, normalizePhone } = utils;
const sb = createSupabaseClient();

const searchForm = document.getElementById('searchForm');
const phoneInput = document.getElementById('phoneInput');
const searchBtn = document.getElementById('searchBtn');
const searchStatus = document.getElementById('searchStatus');
const resultsArea = document.getElementById('resultsArea');
const reportsList = document.getElementById('reportsList');
const resultsCount = document.getElementById('resultsCount');
const resultsTitle = document.getElementById('resultsTitle');
const emptyState = document.getElementById('emptyState');
const shareBanner = document.getElementById('shareBanner');
const shareBannerTitle = document.getElementById('shareBannerTitle');
const shareBannerText = document.getElementById('shareBannerText');

const searchParams = new URLSearchParams(window.location.search);
const sharedReportId = String(searchParams.get('report') || '').trim();

function setSearchStatus(message, state) {
  if (!searchStatus) {
    return;
  }

  searchStatus.textContent = message || '';
  searchStatus.dataset.state = state || '';
}

function setShareBanner(options) {
  if (!shareBanner || !shareBannerTitle || !shareBannerText) {
    return;
  }

  shareBanner.style.display = options?.visible ? 'block' : 'none';
  shareBannerTitle.textContent = options?.title || 'Shared report opened';
  shareBannerText.textContent = options?.text || '';
}

function setSearchButtonLoading(isLoading) {
  if (!searchBtn) {
    return;
  }

  if (!searchBtn.dataset.originalLabel) {
    searchBtn.dataset.originalLabel = searchBtn.innerHTML;
  }

  searchBtn.disabled = isLoading;
  searchBtn.setAttribute('aria-busy', String(isLoading));
  searchBtn.innerHTML = isLoading
    ? `
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" class="spinner">
        <circle cx="9" cy="9" r="7" stroke="currentColor" stroke-width="2" stroke-dasharray="35" stroke-linecap="round"></circle>
      </svg>
      <span>Searching...</span>
    `
    : searchBtn.dataset.originalLabel;
}

function showEmptyState(options) {
  resultsArea.style.display = 'none';
  emptyState.style.display = 'block';

  const title = emptyState.querySelector('h3');
  const message = emptyState.querySelector('p');
  if (title && options?.title) {
    title.textContent = options.title;
  }
  if (message && options?.message) {
    message.textContent = options.message;
  }
}

function showResults(reports, options) {
  emptyState.style.display = 'none';
  resultsArea.style.display = 'block';
  resultsTitle.textContent = options?.title || 'Your Reports';
  resultsCount.textContent =
    options?.countLabel || `${reports.length} report${reports.length === 1 ? '' : 's'} found`;
  renderReports(reports);
}

function matchesPhone(reportPhone, searchDigits) {
  const reportDigits = normalizePhone(reportPhone);
  if (!reportDigits || !searchDigits) {
    return false;
  }

  if (searchDigits.length >= 10) {
    const lastTenDigits = searchDigits.slice(-10);
    return reportDigits === searchDigits || reportDigits.endsWith(lastTenDigits);
  }

  return reportDigits.includes(searchDigits);
}

async function searchReportsByPhone(inputValue) {
  const cleanPhone = normalizePhone(inputValue);
  const broadTerms = Array.from(
    new Set(
      [
        cleanPhone,
        cleanPhone.length >= 10 ? cleanPhone.slice(-10) : '',
        cleanPhone.length >= 10 ? cleanPhone.slice(0, 5) : '',
        cleanPhone.length >= 10 ? cleanPhone.slice(-5) : '',
      ].filter((term) => term.length >= 4)
    )
  );

  let query = sb.from('reports').select('*').order('uploaded_at', { ascending: false });

  if (broadTerms.length) {
    query = query.or(broadTerms.map((term) => `patient_phone.ilike.%${term}%`).join(','));
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  return (data || []).filter((report) => matchesPhone(report.patient_phone, cleanPhone));
}

async function fetchReportById(reportId) {
  const { data, error } = await sb
    .from('reports')
    .select('*')
    .eq('id', reportId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data || null;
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

function renderReports(reports) {
  reportsList.innerHTML = reports
    .map((report) => {
      const fileUrl = getReportFileUrl(report.file_path);
      const shareUrl = getReportShareUrl(report.id);
      const uploadedDate = formatDate(report.uploaded_at);

      return `
        <article class="report-item">
          <div class="report-info">
            <h4>${escapeHtml(report.test_type || 'Lab Report')}</h4>
            <div class="report-meta">
              <span>Patient: ${escapeHtml(report.patient_name || 'Unknown')}</span>
              <span>Date: ${escapeHtml(uploadedDate)}</span>
            </div>
          </div>
          <div class="report-actions">
            <a href="${fileUrl}" target="_blank" rel="noopener noreferrer" class="btn-download">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 2v7M4 7l3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
                <path d="M2 10v1.5a.5.5 0 00.5.5h9a.5.5 0 00.5-.5V10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
              </svg>
              Open Report
            </a>
            <button type="button" class="btn-share" data-copy-report-link="${escapeHtml(shareUrl)}">Copy Direct Link</button>
          </div>
        </article>
      `;
    })
    .join('');
}

reportsList?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy-report-link]');
  if (!button) {
    return;
  }

  await copyText(button, button.dataset.copyReportLink || '', 'Link copied');
});

if (searchForm) {
  searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setSearchStatus('', '');
    setShareBanner({ visible: false });

    const rawPhone = String(phoneInput.value || '').trim();
    const cleanPhone = normalizePhone(rawPhone);

    if (cleanPhone.length < 10) {
      showEmptyState({
        title: 'Enter a valid number',
        message: 'Enter a valid 10-digit phone number to search reports.',
      });
      setSearchStatus('Enter a valid 10-digit phone number to search reports.', 'error');
      return;
    }

    setSearchButtonLoading(true);

    try {
      const reports = await searchReportsByPhone(rawPhone);

      if (!reports.length) {
        showEmptyState({
          title: 'No reports found',
          message: 'We could not find any reports for this phone number. Please check the number and try again.',
        });
        setSearchStatus('No reports were found for this phone number.', 'info');
      } else {
        showResults(reports, { title: 'Your Reports' });
        setSearchStatus(`Showing reports linked to ${cleanPhone.slice(-10)}.`, 'success');
      }
    } catch (error) {
      console.error('Report search failed:', error);
      showEmptyState({
        title: 'Search unavailable',
        message: 'We could not search reports right now. Please try again in a moment.',
      });
      setSearchStatus('We could not search reports right now. Please try again.', 'error');
    } finally {
      setSearchButtonLoading(false);
    }
  });
}

(async function init() {
  if (!sharedReportId) {
    return;
  }

  setSearchButtonLoading(true);

  try {
    const report = await fetchReportById(sharedReportId);

    if (!report) {
      setShareBanner({
        visible: true,
        title: 'Shared link not found',
        text: 'This direct report link is missing or no longer available.',
      });
      showEmptyState({
        title: 'Shared report unavailable',
        message: 'This direct report link is missing or no longer available. Please contact the lab for a fresh link.',
      });
      setSearchStatus('This direct report link is not available.', 'error');
      return;
    }

    phoneInput.value = report.patient_phone || '';
    setShareBanner({
      visible: true,
      title: 'Shared report opened',
      text: 'This page was opened from a direct report link. You can open the report or copy this same link again.',
    });
    showResults([report], { title: 'Shared Report', countLabel: '1 shared report' });
    setSearchStatus('Direct report link opened successfully.', 'success');
  } catch (error) {
    console.error('Failed to load shared report:', error);
    setShareBanner({
      visible: true,
      title: 'Shared link unavailable',
      text: 'We could not load the report from this direct link right now.',
    });
    showEmptyState({
      title: 'Shared report unavailable',
      message: 'We could not load the report from this direct link right now. Please try again or contact the lab.',
    });
    setSearchStatus('We could not load this direct report link right now.', 'error');
  } finally {
    setSearchButtonLoading(false);
  }
})();
