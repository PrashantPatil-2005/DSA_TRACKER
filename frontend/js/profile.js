// js/profile.js

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.requireAuth()) return;
  initNavbar();
  await loadProfile();
  setupForms();
  setupExport();
});

// Load and populate profile form
const loadProfile = async () => {
  try {
    const res  = await api.get('/auth/me');
    const user = res.data.user;

    const f = (id, val) => {
      const el = DOM.get(id);
      if (el) el.value = val || '';
    };

    f('fullName',           user.fullName);
    f('username',           user.username);
    f('email',              user.email);
    f('bio',                user.bio);
    f('leetcodeUsername',   user.leetcodeUsername);
    f('codeforcesUsername', user.codeforcesUsername);
    f('codechefUsername',   user.codechefUsername);

  } catch (e) {
    Toast.error('Failed to load profile: ' + e.message);
  }
};

// Setup form submissions
const setupForms = () => {
  // Profile form
  DOM.get('profileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    BtnLoader.start('saveProfileBtn', '⏳ Saving...');
    hideAlerts();

    try {
      const payload = {
        fullName:           DOM.get('fullName')?.value.trim(),
        username:           DOM.get('username')?.value.trim() || undefined,
        bio:                DOM.get('bio')?.value.trim()      || undefined,
        leetcodeUsername:   DOM.get('leetcodeUsername')?.value.trim()   || undefined,
        codeforcesUsername: DOM.get('codeforcesUsername')?.value.trim() || undefined,
        codechefUsername:   DOM.get('codechefUsername')?.value.trim()   || undefined,
      };

      const res = await api.put('/auth/profile', payload);
      Auth.save(Auth.getToken(), res.data.user);
      showSuccess('Profile updated successfully!');
      initNavbar();

    } catch (e) {
      showError(e.message);
    } finally {
      BtnLoader.stop('saveProfileBtn');
    }
  });

  // Password form
  DOM.get('passwordForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    BtnLoader.start('changePasswordBtn', '⏳ Changing...');
    hideAlerts();

    const newPwd     = DOM.get('newPassword')?.value;
    const confirmPwd = DOM.get('confirmNewPassword')?.value;

    if (newPwd !== confirmPwd) {
      showError('New passwords do not match.');
      BtnLoader.stop('changePasswordBtn');
      return;
    }

    try {
      await api.put('/auth/change-password', {
        currentPassword: DOM.get('currentPassword')?.value,
        newPassword:     newPwd,
      });
      DOM.get('passwordForm').reset();
      showSuccess('Password changed successfully!');
    } catch (e) {
      showError(e.message);
    } finally {
      BtnLoader.stop('changePasswordBtn');
    }
  });

  // Delete account
  DOM.get('deleteAccountBtn')?.addEventListener('click', () => {
    const confirmed = prompt(
      'Type "DELETE" to confirm account deletion. This cannot be undone.'
    );
    if (confirmed === 'DELETE') {
      Toast.warning('Account deletion coming in a future update.');
    }
  });
};

// Export buttons
const setupExport = () => {
  DOM.get('exportJSONBtn')?.addEventListener('click', async () => {
    const btn = DOM.get('exportJSONBtn');
    btn.textContent = '⏳ Preparing...';
    btn.disabled    = true;

    try {
      const token = Auth.getToken();
      const res   = await fetch(
        'http://localhost:5000/api/export/json',
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!res.ok) throw new Error('Export failed');

      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href     = url;
      link.download = `dsa-tracker-${DateUtils.today()}.json`;
      link.click();
      URL.revokeObjectURL(url);

      Toast.success('JSON export downloaded!');
    } catch (e) {
      Toast.error('Export failed: ' + e.message);
    } finally {
      btn.textContent = '↓ Export as JSON';
      btn.disabled    = false;
    }
  });

  DOM.get('exportCSVBtn')?.addEventListener('click', async () => {
    const btn = DOM.get('exportCSVBtn');
    btn.textContent = '⏳ Preparing...';
    btn.disabled    = true;

    try {
      const token = Auth.getToken();
      const res   = await fetch(
        'http://localhost:5000/api/export/csv',
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!res.ok) throw new Error('Export failed');

      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href     = url;
      link.download = `dsa-tracker-${DateUtils.today()}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      Toast.success('CSV export downloaded!');
    } catch (e) {
      Toast.error('Export failed: ' + e.message);
    } finally {
      btn.textContent = '↓ Export as CSV';
      btn.disabled    = false;
    }
  });
};

const showSuccess = (msg) => {
  const el = DOM.get('successAlert');
  if (el) { DOM.get('successText').textContent = msg; el.style.display = 'block'; }
  setTimeout(() => el && (el.style.display = 'none'), 4000);
};

const showError = (msg) => {
  const el = DOM.get('errorAlert');
  if (el) { DOM.get('errorText').textContent = msg; el.style.display = 'block'; }
};

const hideAlerts = () => {
  DOM.toggle('successAlert', false);
  DOM.toggle('errorAlert', false);
};
