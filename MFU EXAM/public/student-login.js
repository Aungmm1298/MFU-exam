// Student Login JavaScript

const loginForm = document.getElementById('login-form');
const studentIdInput = document.getElementById('student-id');
const emailInput = document.getElementById('email');
const firstNameInput = document.getElementById('first-name');
const lastNameInput = document.getElementById('last-name');
const googleButtonContainer = document.getElementById('google-signin-button');
const clearGoogleSelectionBtn = document.getElementById('clear-google-selection');
const displayNameValue = document.getElementById('display-name-value');
const emailStatusIndicator = document.getElementById('email-status-indicator');
const loginSubmitBtn = document.getElementById('login-submit-btn');
const lookupCache = new Map();
const emailDomain = '@lamduan.mfu.ac.th';

const googleClientId = (document.body.dataset.googleClientId || '').trim();
const googleSignInConfigured = Boolean(googleClientId && !googleClientId.includes('YOUR_GOOGLE_CLIENT_ID'));
let googleProfile = null;
let emailLookupState = 'idle';

function setNameFields({ firstName = '', lastName = '', status = '', statusClass = '', source = '' }) {
    firstNameInput.value = firstName;
    lastNameInput.value = lastName;
    firstNameInput.dataset.source = source;
    lastNameInput.dataset.source = source;
    updateDisplayName();
    
    // Status is now handled by setEmailStatus tooltip
}

setNameFields({ firstName: '', lastName: '', status: '', source: '' });
updateDisplayName();
updateSubmitAvailability();
setEmailStatus('idle');

function setStudentIdField({ value = '', readOnly = false }) {
    const studentId = value.includes('@') ? value.split('@')[0] : value;
    studentIdInput.value = studentId;
    emailInput.value = studentId ? studentId + emailDomain : '';
    studentIdInput.readOnly = readOnly;
    studentIdInput.classList.toggle('bg-slate-100', readOnly);
}

function getFullEmail() {
    const studentId = studentIdInput.value.trim();
    return studentId ? studentId + emailDomain : '';
}

function updateDisplayName() {
    const firstName = firstNameInput.value.trim();
    const lastName = lastNameInput.value.trim();
    const combined = [firstName, lastName].filter(Boolean).join(' ');

    if (combined) {
        displayNameValue.textContent = combined;
        displayNameValue.classList.remove('text-slate-400');
    } else {
        displayNameValue.textContent = '—';
        displayNameValue.classList.add('text-slate-400');
    }
    updateSubmitAvailability();
}

function setEmailStatus(status, tooltip = '') {
    emailLookupState = status;

    if (!emailStatusIndicator) {
        updateSubmitAvailability();
        return;
    }

    let iconClass = 'ti ti-mail text-slate-400';
    if (status === 'loading') {
        iconClass = 'ti ti-loader-2 animate-spin text-slate-500';
    } else if (status === 'success') {
        iconClass = 'ti ti-circle-check text-emerald-500';
    } else if (status === 'error') {
        iconClass = 'ti ti-alert-triangle text-rose-500';
    } else if (status === 'google') {
        iconClass = 'ti ti-brand-google text-emerald-500';
    }

    emailStatusIndicator.innerHTML = `<i class="${iconClass}"></i>`;
    if (tooltip) {
        emailStatusIndicator.setAttribute('title', tooltip);
    } else {
        emailStatusIndicator.removeAttribute('title');
    }

    updateSubmitAvailability();
}

function updateSubmitAvailability() {
    if (!loginSubmitBtn) return;

    const hasNames = Boolean(firstNameInput.value.trim() && lastNameInput.value.trim());
    const emailValid = emailLookupState === 'success' || emailLookupState === 'google';

    loginSubmitBtn.disabled = !(hasNames && emailValid);
}

function parseJwt(token) {
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map((c) => {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    } catch (error) {
        console.error('Failed to parse Google credential', error);
        return null;
    }
}

function extractNamesFromPayload(payload) {
    const primaryFirst = (payload.given_name || '').trim();
    const primaryLast = (payload.family_name || '').trim();

    if (primaryFirst && primaryLast) {
        return { firstName: primaryFirst, lastName: primaryLast };
    }

    const fullName = (payload.name || '').trim();
    if (fullName) {
        const parts = fullName.split(/\s+/);
        const firstName = parts.shift() || '';
        const lastName = parts.join(' ');
        return { firstName: firstName.trim(), lastName: lastName.trim() };
    }

    return { firstName: '', lastName: '' };
}

function ensureGoogleLibrary(timeoutMs = 5000) {
    if (window.google?.accounts?.id) {
        return Promise.resolve(window.google.accounts.id);
    }

    return new Promise((resolve, reject) => {
        const start = Date.now();
        const intervalId = setInterval(() => {
            if (window.google?.accounts?.id) {
                clearInterval(intervalId);
                resolve(window.google.accounts.id);
            } else if (Date.now() - start > timeoutMs) {
                clearInterval(intervalId);
                reject(new Error('Google Identity Services SDK failed to load'));
            }
        }, 50);
    });
}

async function initGoogleSignIn() {
    if (!googleButtonContainer) {
        return;
    }

    if (!googleSignInConfigured) {
        if (googleButtonContainer) {
            googleButtonContainer.innerHTML = '';
        }
        await Swal.fire({
            icon: 'info',
            title: 'Google Sign-In Unavailable',
            text: 'Google sign-in has not been configured yet. Please contact your administrator.',
            confirmButtonColor: '#9B4030'
        });
        setEmailStatus('error', 'Google sign-in not configured');
        return;
    }

    try {
        const accountsId = await ensureGoogleLibrary();
        accountsId.initialize({
            client_id: googleClientId,
            callback: handleGoogleCredential,
            auto_select: false,
            context: 'signin'
        });

        accountsId.renderButton(googleButtonContainer, {
            theme: 'filled',
            size: 'large',
            shape: 'pill',
            width: 320,
            text: 'signin_with'
        });
    } catch (error) {
        console.error('Google sign-in initialization failed:', error);
        if (googleButtonContainer) {
            googleButtonContainer.innerHTML = '';
        }
        await Swal.fire({
            icon: 'error',
            title: 'Google Sign-In Unavailable',
            text: 'Google sign-in could not be initialized. Please refresh the page or try again later.',
            confirmButtonColor: '#9B4030'
        });
        setEmailStatus('error', 'Google sign-in unavailable');
    }
}

async function handleGoogleCredential(response) {
    const payload = parseJwt(response.credential);
    if (!payload) {
        await Swal.fire({
            icon: 'error',
            title: 'Sign-in Failed',
            text: 'Could not read Google account information. Please try again.',
            confirmButtonColor: '#9B4030'
        });
        setEmailStatus('error', 'Google profile unreadable');
        return;
    }

    const email = (payload.email || '').trim();
    if (!email.endsWith('@lamduan.mfu.ac.th')) {
        await Swal.fire({
            icon: 'error',
            title: 'Invalid Account',
            text: 'Please choose your @lamduan.mfu.ac.th Google account.',
            confirmButtonColor: '#9B4030'
        });
        clearGoogleSelection();
        setEmailStatus('error', 'Use your MFU Google account');
        return;
    }

    const { firstName, lastName } = extractNamesFromPayload(payload);
    if (!firstName || !lastName) {
        await Swal.fire({
            icon: 'warning',
            title: 'Incomplete Google Profile',
            text: 'Your Google profile does not include both first and last name. Please update it or contact your lecturer.',
            confirmButtonColor: '#9B4030'
        });
    }

    googleProfile = {
        email,
        firstName: firstName || '',
        lastName: lastName || ''
    };

    setStudentIdField({ value: email, readOnly: true });
    clearGoogleSelectionBtn.classList.remove('hidden');

    lookupCache.set(email, {
        email,
        studentId: email.split('@')[0],
        firstName: googleProfile.firstName,
        lastName: googleProfile.lastName
    });

    const hasCompleteName = Boolean(googleProfile.firstName && googleProfile.lastName);
    setNameFields({
        firstName: googleProfile.firstName,
        lastName: googleProfile.lastName,
        status: hasCompleteName ? 'Loaded from Google account' : 'Google account missing name details',
        statusClass: hasCompleteName ? 'text-emerald-600' : 'text-rose-600',
        source: 'google'
    });
    setEmailStatus(hasCompleteName ? 'google' : 'error', hasCompleteName ? 'Loaded from Google account' : 'Google account missing name details');
}

function clearGoogleSelection() {
    googleProfile = null;
    setStudentIdField({ value: '', readOnly: false });
    clearGoogleSelectionBtn.classList.add('hidden');
    setNameFields({ firstName: '', lastName: '', status: '', source: '' });
    setEmailStatus('idle');
}

if (clearGoogleSelectionBtn) {
    clearGoogleSelectionBtn.addEventListener('click', () => {
        clearGoogleSelection();
        if (googleSignInConfigured) {
            try {
                window.google?.accounts?.id?.cancel();
                window.google?.accounts?.id?.prompt();
            } catch (error) {
                console.warn('Unable to re-prompt Google sign-in', error);
            }
        }
    });
}

initGoogleSignIn();

async function fetchStudentProfile(email) {
    if (lookupCache.has(email)) {
        return lookupCache.get(email);
    }

    const response = await fetch(`/api/student/lookup?email=${encodeURIComponent(email)}`);

    if (response.status === 404) {
        lookupCache.set(email, null);
        return null;
    }

    if (!response.ok) {
        throw new Error('Lookup failed');
    }

    const data = await response.json();
    lookupCache.set(email, data);
    return data;
}

async function prefillNamesFromEmail({ silent = false } = {}) {
    const email = getFullEmail();

    if (googleProfile && googleProfile.email === email) {
        const hasCompleteName = Boolean(googleProfile.firstName && googleProfile.lastName);
        setNameFields({
            firstName: googleProfile.firstName,
            lastName: googleProfile.lastName,
            status: hasCompleteName ? 'Loaded from Google account' : 'Google account missing name details',
            statusClass: hasCompleteName ? 'text-emerald-600' : 'text-rose-600',
            source: 'google'
        });
        setEmailStatus(hasCompleteName ? 'google' : 'error', hasCompleteName ? 'Loaded from Google account' : 'Google account missing name details');
        return hasCompleteName;
    }

    if (!email) {
        setNameFields({ firstName: '', lastName: '', status: '', source: '' });
        setEmailStatus('idle');
        return false;
    }

    if (!email.endsWith('@lamduan.mfu.ac.th')) {
        setNameFields({ firstName: '', lastName: '', status: 'Please use your @lamduan.mfu.ac.th email', statusClass: 'text-rose-600', source: '' });
        setEmailStatus('error', 'Email must be @lamduan.mfu.ac.th');
        if (!silent) {
            await Swal.fire({
                icon: 'error',
                title: 'Invalid Email',
                text: 'Please use your @lamduan.mfu.ac.th email address',
                confirmButtonColor: '#9B4030'
            });
        }
        return false;
    }

    setEmailStatus('loading', 'Looking up student record...');
    setNameFields({ firstName: '', lastName: '', status: 'Looking up student record...', statusClass: 'text-slate-500', source: '' });

    try {
        const profile = await fetchStudentProfile(email);

        if (!profile) {
            setNameFields({ firstName: '', lastName: '', status: 'No matching student record found', statusClass: 'text-rose-600', source: '' });
            setEmailStatus('error', 'No student record found for this email');
            if (!silent) {
                await Swal.fire({
                    icon: 'error',
                    title: 'Student Not Found',
                    text: 'No student record matches this email. Please contact your lecturer.',
                    confirmButtonColor: '#9B4030'
                });
            }
            return false;
        }

        const firstName = profile.firstName?.trim() || '';
        const lastName = profile.lastName?.trim() || '';

        setNameFields({ firstName, lastName, status: `Matched record for ${profile.studentId}`, statusClass: 'text-emerald-600', source: 'database' });
        setEmailStatus(firstName && lastName ? 'success' : 'error', firstName && lastName ? 'Student record found' : 'Student record missing name details');

        if (!firstName || !lastName) {
            if (!silent) {
                await Swal.fire({
                    icon: 'warning',
                    title: 'Incomplete Record',
                    text: 'Name details are missing for this student. Please contact your lecturer.',
                    confirmButtonColor: '#9B4030'
                });
            }
            return false;
        }
        return true;
    } catch (error) {
        console.error('Student lookup error:', error);
        setNameFields({ firstName: '', lastName: '', status: 'Unable to contact server', statusClass: 'text-rose-600', source: '' });
        setEmailStatus('error', 'Unable to contact server');
        if (!silent) {
            await Swal.fire({
                icon: 'error',
                title: 'Lookup Failed',
                text: 'Unable to reach the server. Please try again.',
                confirmButtonColor: '#9B4030'
            });
        }
        return false;
    }
}

studentIdInput.addEventListener('blur', () => {
    prefillNamesFromEmail({ silent: true });
});

studentIdInput.addEventListener('input', () => {
    const studentId = studentIdInput.value.trim();
    emailInput.value = studentId ? studentId + emailDomain : '';
    setEmailStatus('idle');
    setNameFields({ firstName: '', lastName: '', status: '', source: '' });
});

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = getFullEmail();

    let namesAvailable = await prefillNamesFromEmail({ silent: false });

    if (!namesAvailable && googleProfile && googleProfile.email === email) {
        setNameFields({
            firstName: googleProfile.firstName,
            lastName: googleProfile.lastName,
            status: 'Loaded from Google account',
            statusClass: 'text-emerald-600',
            source: 'google'
        });
        namesAvailable = Boolean(googleProfile.firstName && googleProfile.lastName);
        setEmailStatus(namesAvailable ? 'google' : 'error', namesAvailable ? 'Loaded from Google account' : 'Google account missing name details');
    }

    if (!namesAvailable) {
        return;
    }

    const firstName = firstNameInput.value.trim();
    const lastName = lastNameInput.value.trim();

    const studentId = email.split('@')[0];

    try {
        const response = await fetch('/api/student/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, firstName, lastName, studentId })
        });

        if (response.ok) {
            const result = await response.json();

            const studentData = {
                studentId,
                firstName,
                lastName,
                email,
                timestamp: Date.now(),
                enrolledCourses: result.student?.courses ?? []
            };
            try {
                sessionStorage.setItem('student', JSON.stringify(studentData));
            } catch (storageError) {
                console.warn('Unable to cache student sessionStorage', storageError);
            }

            await Swal.fire({
                icon: 'success',
                title: 'Login Successful!',
                text: `Welcome, ${firstName} ${lastName}`,
                confirmButtonColor: '#9B4030'
            });

            window.location.href = '/student-id-scan.html';
        } else {
            const error = await response.json();
            await Swal.fire({
                icon: 'error',
                title: 'Login Failed',
                text: error.error || 'Unable to login. Please try again.',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Login error:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Connection error. Please try again.',
            confirmButtonColor: '#9B4030'
        });
    }
});
