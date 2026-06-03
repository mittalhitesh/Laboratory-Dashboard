if (!window.sb) {
    throw new Error('Admin auth client failed to initialize.');
}

const loginForm = document.getElementById('loginForm');
const recoveryForm = document.getElementById('recoveryForm');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const loginBtn = document.getElementById('loginBtn');
const forgotPasswordBtn = document.getElementById('forgotPasswordBtn');
const loginHelper = document.getElementById('loginHelper');
const recoveryPassword = document.getElementById('recoveryPassword');
const recoveryConfirmPassword = document.getElementById('recoveryConfirmPassword');
const recoveryBtn = document.getElementById('recoveryBtn');
const authTitle = document.getElementById('authTitle');
const authSubtitle = document.getElementById('authSubtitle');
const authFeedback = document.getElementById('authFeedback');

function getResetRedirectUrl() {
    return new URL('admin-login.html?reset=1', window.location.href).toString();
}

function setFeedback(message, state) {
    authFeedback.textContent = message || '';
    authFeedback.dataset.state = state || '';
}

function setButtonLoading(button, label, loading) {
    if (!button.dataset.defaultLabel) {
        button.dataset.defaultLabel = button.textContent;
    }

    button.disabled = loading;
    button.textContent = loading ? label : button.dataset.defaultLabel;
}

function isRecoveryVisit() {
    const searchParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash || '';
    return searchParams.get('reset') === '1' || hash.includes('type=recovery') || hash.includes('access_token=');
}

function cleanRecoveryUrl() {
    const url = new URL(window.location.href);
    const nextUrl = `${url.pathname}?reset=1`;
    window.history.replaceState({}, document.title, nextUrl);
}

function showLoginMode(message, state) {
    authTitle.textContent = 'Admin Panel';
    authSubtitle.textContent = 'Sign in to manage bookings, reports, and prices.';
    loginForm.hidden = false;
    loginHelper.hidden = false;
    recoveryForm.hidden = true;
    recoveryPassword.value = '';
    recoveryConfirmPassword.value = '';
    setFeedback(message || '', state || '');
}

function showRecoveryMode(message, state) {
    authTitle.textContent = 'Reset Password';
    authSubtitle.textContent = 'Create a new password for the admin account and then sign in again.';
    loginForm.hidden = true;
    loginHelper.hidden = true;
    recoveryForm.hidden = false;
    setFeedback(message || 'Enter a new password to finish resetting the account.', state || 'info');
}

window.sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
        cleanRecoveryUrl();
        showRecoveryMode();
    }
});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('', '');
    setButtonLoading(loginBtn, 'Signing in...', true);

    const email = loginEmail.value.trim();
    const password = loginPassword.value;
    const { error } = await window.sb.auth.signInWithPassword({ email, password });

    if (error) {
        setFeedback(error.message, 'error');
        setButtonLoading(loginBtn, '', false);
        return;
    }

    window.location.href = 'admin-bookings.html';
});

forgotPasswordBtn.addEventListener('click', async () => {
    if (!loginEmail.reportValidity()) {
        return;
    }

    setFeedback('', '');
    setButtonLoading(forgotPasswordBtn, 'Sending link...', true);

    try {
        const email = loginEmail.value.trim();
        const { error } = await window.sb.auth.resetPasswordForEmail(email, {
            redirectTo: getResetRedirectUrl(),
        });

        if (error) {
            throw error;
        }

        setFeedback(`Password reset link sent to ${email}. Check your inbox and open the link on this page.`, 'success');
    } catch (error) {
        setFeedback(error.message || 'Unable to send reset link right now.', 'error');
    } finally {
        setButtonLoading(forgotPasswordBtn, '', false);
    }
});

recoveryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('', '');

    const nextPassword = recoveryPassword.value;
    const confirmPassword = recoveryConfirmPassword.value;

    if (nextPassword.length < 8) {
        setFeedback('Use at least 8 characters for the new password.', 'error');
        return;
    }

    if (nextPassword !== confirmPassword) {
        setFeedback('The new passwords do not match.', 'error');
        return;
    }

    setButtonLoading(recoveryBtn, 'Updating password...', true);

    try {
        const { error } = await window.sb.auth.updateUser({ password: nextPassword });
        if (error) {
            throw error;
        }

        await window.sb.auth.signOut();
        window.location.href = 'admin-login.html?passwordReset=success';
    } catch (error) {
        setFeedback(error.message || 'Unable to update the password right now.', 'error');
        setButtonLoading(recoveryBtn, '', false);
    }
});

(async function initAdminLoginPage() {
    const searchParams = new URLSearchParams(window.location.search);

    if (searchParams.get('passwordReset') === 'success') {
        window.history.replaceState({}, document.title, window.location.pathname);
        showLoginMode('Password updated. Sign in with your new password.', 'success');
        return;
    }

    if (!isRecoveryVisit()) {
        showLoginMode();
        return;
    }

    const {
        data: { session },
    } = await window.sb.auth.getSession();

    if (session) {
        cleanRecoveryUrl();
        showRecoveryMode();
        return;
    }

    showLoginMode('Open the password reset link from your email to continue.', 'info');
})();
