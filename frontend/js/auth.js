const TOKEN_KEY = 'dsa_tracker_token';
const USER_KEY = 'dsa_tracker_user';

// Save token and user to localStorage
const saveAuthData = (token, user) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

// Clear auth data on logout
const clearAuthData = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

// Get saved user
const getSavedUser = () => {
  try {
    const userStr = localStorage.getItem(USER_KEY);
    return userStr ? JSON.parse(userStr) : null;
  } catch {
    return null;
  }
};

// Check if already logged in
const checkAlreadyLoggedIn = () => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    window.location.href = './dashboard.html';
  }
};

// UI Helpers
const showError = (containerId, message) => {
  const container = document.getElementById(containerId);
  const textEl = document.getElementById(containerId + 'Text');
  if (container && textEl) {
    textEl.textContent = message;
    container.style.display = 'block';
    container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
};

const hideAlert = (containerId) => {
  const container = document.getElementById(containerId);
  if (container) container.style.display = 'none';
};

const showSuccess = (containerId, message) => {
  const container = document.getElementById(containerId);
  const textEl = document.getElementById(containerId + 'Text');
  if (container && textEl) {
    textEl.textContent = message;
    container.style.display = 'block';
  }
};

const setFieldError = (fieldId, message) => {
  const errorEl = document.getElementById(fieldId + 'Error');
  const inputEl = document.getElementById(fieldId);
  if (errorEl) errorEl.textContent = message;
  if (inputEl) {
    if (message) {
      inputEl.classList.add('is-error');
    } else {
      inputEl.classList.remove('is-error');
    }
  }
};

const clearFieldError = (fieldId) => {
  setFieldError(fieldId, '');
};

const setButtonLoading = (btnId, isLoading) => {
  const btn = document.getElementById(btnId);
  if (!btn) return;

  const textEl = btn.querySelector('.btn-text');
  const loaderEl = btn.querySelector('.btn-loader');

  btn.disabled = isLoading;

  if (isLoading) {
    if (textEl) textEl.style.display = 'none';
    if (loaderEl) loaderEl.style.display = 'inline';
  } else {
    if (textEl) textEl.style.display = 'inline';
    if (loaderEl) loaderEl.style.display = 'none';
  }
};

// Password strength checker
const checkPasswordStrength = (password) => {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++;

  const levels = [
    { label: '', color: '#e2e8f0', width: '0%' },
    { label: 'Very Weak', color: '#ef4444', width: '20%' },
    { label: 'Weak', color: '#f97316', width: '40%' },
    { label: 'Fair', color: '#f59e0b', width: '60%' },
    { label: 'Strong', color: '#22c55e', width: '80%' },
    { label: 'Very Strong', color: '#16a34a', width: '100%' },
  ];

  return levels[score] || levels[0];
};

// Password visibility toggle
const setupPasswordToggle = (toggleBtnId, inputId) => {
  const toggleBtn = document.getElementById(toggleBtnId);
  const input = document.getElementById(inputId);

  if (!toggleBtn || !input) return;

  toggleBtn.addEventListener('click', () => {
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    toggleBtn.textContent = isHidden ? '🙈' : '👁️';
  });
};

// Setup real-time validation
const setupRealtimeValidation = () => {
  const fields = document.querySelectorAll('.form-input');
  fields.forEach((input) => {
    input.addEventListener('input', () => {
      if (input.classList.contains('is-error')) {
        input.classList.remove('is-error');
        const errorEl = document.getElementById(input.id + 'Error');
        if (errorEl) errorEl.textContent = '';
      }
    });
  });
};

// Validate login form
const validateLoginForm = (email, password) => {
  let isValid = true;

  clearFieldError('email');
  clearFieldError('password');

  if (!email) {
    setFieldError('email', 'Email address is required');
    isValid = false;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError('email', 'Please enter a valid email address');
    isValid = false;
  }

  if (!password) {
    setFieldError('password', 'Password is required');
    isValid = false;
  }

  return isValid;
};

// Validate register form
const validateRegisterForm = (data) => {
  let isValid = true;

  ['fullName', 'email', 'username', 'password', 'confirmPassword'].forEach(
    clearFieldError
  );

  if (!data.fullName || data.fullName.length < 2) {
    setFieldError('fullName', 'Full name must be at least 2 characters');
    isValid = false;
  }

  if (!data.email) {
    setFieldError('email', 'Email address is required');
    isValid = false;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    setFieldError('email', 'Please enter a valid email address');
    isValid = false;
  }

  if (data.username && !/^[a-zA-Z0-9_]{3,50}$/.test(data.username)) {
    setFieldError(
      'username',
      'Username: 3-50 chars, letters/numbers/underscores only'
    );
    isValid = false;
  }

  if (!data.password) {
    setFieldError('password', 'Password is required');
    isValid = false;
  } else if (data.password.length < 8) {
    setFieldError('password', 'Password must be at least 8 characters');
    isValid = false;
  } else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(data.password)) {
    setFieldError(
      'password',
      'Need at least one uppercase, lowercase, and number'
    );
    isValid = false;
  }

  if (!data.confirmPassword) {
    setFieldError('confirmPassword', 'Please confirm your password');
    isValid = false;
  } else if (data.password !== data.confirmPassword) {
    setFieldError('confirmPassword', 'Passwords do not match');
    isValid = false;
  }

  if (!data.agreeTerms) {
    const termsError = document.getElementById('termsError');
    if (termsError) {
      termsError.textContent = 'You must agree to the terms';
    }
    isValid = false;
  } else {
    const termsError = document.getElementById('termsError');
    if (termsError) termsError.textContent = '';
  }

  return isValid;
};

// Initialize login page
const initLoginPage = () => {
  const loginForm = document.getElementById('loginForm');
  if (!loginForm) return;

  checkAlreadyLoggedIn();

  setupPasswordToggle('togglePassword', 'password');
  setupRealtimeValidation();

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    hideAlert('loginError');
    hideAlert('loginSuccess');

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!validateLoginForm(email, password)) return;

    setButtonLoading('loginBtn', true);

    try {
      const response = await api.post('/auth/login', { email, password });

      saveAuthData(response.data.token, response.data.user);

      showSuccess('loginSuccess', '✅ Login successful! Redirecting...');

      setTimeout(() => {
        window.location.href = './dashboard.html';
      }, 800);

    } catch (error) {
      showError('loginError', error.message);
      setButtonLoading('loginBtn', false);
    }
  });
};

// Initialize register page
const initRegisterPage = () => {
  const registerForm = document.getElementById('registerForm');
  if (!registerForm) return;

  checkAlreadyLoggedIn();

  setupPasswordToggle('togglePassword', 'password');
  setupPasswordToggle('toggleConfirmPassword', 'confirmPassword');

  setupRealtimeValidation();

  const passwordInput = document.getElementById('password');
  const strengthEl = document.getElementById('passwordStrength');
  const strengthFill = document.getElementById('strengthFill');
  const strengthText = document.getElementById('strengthText');

  if (passwordInput) {
    passwordInput.addEventListener('input', () => {
      const value = passwordInput.value;

      if (value.length === 0) {
        if (strengthEl) strengthEl.style.display = 'none';
        return;
      }

      if (strengthEl) strengthEl.style.display = 'block';

      const strength = checkPasswordStrength(value);
      if (strengthFill) {
        strengthFill.style.width = strength.width;
        strengthFill.style.backgroundColor = strength.color;
      }
      if (strengthText) {
        strengthText.textContent = strength.label;
        strengthText.style.color = strength.color;
      }
    });
  }

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    hideAlert('registerError');
    hideAlert('registerSuccess');

    const formData = {
      fullName: document.getElementById('fullName').value.trim(),
      email: document.getElementById('email').value.trim(),
      username: document.getElementById('username').value.trim(),
      password: document.getElementById('password').value,
      confirmPassword: document.getElementById('confirmPassword').value,
      agreeTerms: document.getElementById('agreeTerms').checked,
    };

    if (!validateRegisterForm(formData)) return;

    setButtonLoading('registerBtn', true);

    try {
      const payload = {
        fullName: formData.fullName,
        email: formData.email,
        password: formData.password,
      };

      if (formData.username) {
        payload.username = formData.username;
      }

      const response = await api.post('/auth/register', payload);

      saveAuthData(response.data.token, response.data.user);

      showSuccess(
        'registerSuccess',
        '🎉 Account created! Taking you to your dashboard...'
      );

      setTimeout(() => {
        window.location.href = './dashboard.html';
      }, 1200);

    } catch (error) {
      if (error.data && error.data.errors) {
        error.data.errors.forEach((err) => {
          setFieldError(err.field, err.message);
        });
      } else {
        showError('registerError', error.message);
      }
      setButtonLoading('registerBtn', false);
    }
  });
};

// Initialize dashboard auth
const initDashboardAuth = () => {
  if (!document.getElementById('navGreeting')) return;

  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    window.location.href = './index.html';
    return;
  }

  const user = getSavedUser();
  if (user) {
    const greeting = document.getElementById('navGreeting');
    const avatar = document.getElementById('navAvatar');
    const heading = document.getElementById('welcomeHeading');
    const subtext = document.getElementById('welcomeSubtext');

    if (greeting) {
      greeting.textContent = `Hi, ${user.fullName.split(' ')[0]}!`;
    }

    if (avatar) {
      avatar.textContent = user.fullName.charAt(0).toUpperCase();
    }

    if (heading) {
      const hour = new Date().getHours();
      const timeOfDay =
        hour < 12 ? 'Good morning' :
        hour < 17 ? 'Good afternoon' :
        'Good evening';
      heading.textContent = `${timeOfDay}, ${user.fullName.split(' ')[0]}! 👋`;
    }

    if (subtext) {
      const today = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      subtext.textContent = `${today} — Let's solve some problems!`;
    }
  }

  api.get('/auth/me')
    .then((response) => {
      if (response.data && response.data.user) {
        localStorage.setItem(USER_KEY, JSON.stringify(response.data.user));
      }
    })
    .catch(() => {
      clearAuthData();
      window.location.href = './index.html';
    });

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      logoutBtn.textContent = 'Logging out...';

      try {
        await api.post('/auth/logout', {});
      } catch {
        // Ignore errors
      } finally {
        clearAuthData();
        window.location.href = './index.html';
      }
    });
  }
};

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  initLoginPage();
  initRegisterPage();
  initDashboardAuth();
});
