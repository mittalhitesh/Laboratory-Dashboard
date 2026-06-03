if (!window.GANPATI_CONFIG) {
    throw new Error('Site configuration failed to load.');
}

const redirectMessage = document.getElementById('adminRedirectMessage');
const sb = window.GANPATI_CONFIG.createSupabaseClient();

function setRedirectMessage(message) {
    if (redirectMessage) {
        redirectMessage.textContent = message;
    }
}

function isPasswordRecoveryFlow() {
    const searchParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash || '';
    return searchParams.get('reset') === '1' || hash.includes('type=recovery') || hash.includes('access_token=');
}

async function redirectToCanonicalAdmin() {
    setRedirectMessage('Checking your admin session...');

    try {
        const {
            data: { session },
        } = await sb.auth.getSession();

        if (isPasswordRecoveryFlow()) {
            setRedirectMessage('Redirecting to the password reset screen...');
            window.location.replace(`admin-login.html${window.location.search}${window.location.hash}`);
            return;
        }

        if (session) {
            setRedirectMessage('Redirecting to the latest dashboard...');
            window.location.replace('admin-bookings.html');
            return;
        }

        setRedirectMessage('Redirecting to admin login...');
        window.location.replace('admin-login.html');
    } catch (error) {
        console.error('Admin redirect failed:', error);
        setRedirectMessage('Could not redirect automatically. Use the manual login link below.');
    }
}

document.addEventListener('DOMContentLoaded', redirectToCanonicalAdmin);
