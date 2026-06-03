if (!window.GANPATI_CONFIG) {
    throw new Error('Site configuration failed to load.');
}

const { createSupabaseClient, utils } = window.GANPATI_CONFIG;

window.sb = createSupabaseClient();

function isAdminLoginPage() {
    const pathname = window.location.pathname;
    return pathname.endsWith('admin-login.html');
}

function isPasswordRecoveryFlow() {
    const searchParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash || '';
    return searchParams.get('reset') === '1' || hash.includes('type=recovery') || hash.includes('access_token=');
}

async function checkAuth() {
    const {
        data: { session },
    } = await window.sb.auth.getSession();

    if (!session) {
        if (!isAdminLoginPage()) {
            window.location.href = 'admin-login.html';
        }
        return;
    }

    if (isAdminLoginPage()) {
        if (!isPasswordRecoveryFlow()) {
            window.location.href = 'admin-bookings.html';
        }
        return;
    }

    const emailSpan = document.getElementById('adminEmail');
    if (emailSpan) {
        emailSpan.textContent = session.user.email;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await window.sb.auth.signOut();
            window.location.href = 'admin-login.html';
        });
    }

    checkAuth();
});

window.formatDate = utils.formatDate;
window.esc = utils.escapeHtml;
window.formatCurrency = utils.formatCurrency;
window.getReportFileUrl = utils.getReportFileUrl;
window.normalizePhone = utils.normalizePhone;
window.decodeOrderRemark = utils.decodeOrderRemark;
window.encodeOrderRemark = utils.encodeOrderRemark;
