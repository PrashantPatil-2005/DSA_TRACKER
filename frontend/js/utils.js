// js/utils.js
// ============================================================
// Shared utility functions used across all pages
// Import this before any other JS file on every page
// ============================================================

// ============================================================
// AUTH UTILITIES
// ============================================================
const Auth = {
  TOKEN_KEY: 'dsa_tracker_token',
  USER_KEY:  'dsa_tracker_user',

  getToken() {
    return localStorage.getItem(this.TOKEN_KEY);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem(this.USER_KEY) || 'null');
    } catch {
      return null;
    }
  },

  save(token, user) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  },

  clear() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  isLoggedIn() {
    return !!this.getToken();
  },

  requireAuth() {
    if (!this.isLoggedIn()) {
      window.location.href = './index.html';
      return false;
    }
    return true;
  },

  redirectIfLoggedIn() {
    if (this.isLoggedIn()) {
      window.location.href = './dashboard.html';
    }
  },
};

// ============================================================
// DOM UTILITIES
// ============================================================
const DOM = {
  get: (id) => document.getElementById(id),

  setText(id, text) {
    const el = this.get(id);
    if (el) el.textContent = text ?? '—';
  },

  show(id) {
    const el = this.get(id);
    if (el) el.style.display = '';
  },

  hide(id) {
    const el = this.get(id);
    if (el) el.style.display = 'none';
  },

  toggle(id, show) {
    show ? this.show(id) : this.hide(id);
  },

  setHTML(id, html) {
    const el = this.get(id);
    if (el) el.innerHTML = html;
  },

  addClass(id, cls) {
    this.get(id)?.classList.add(cls);
  },

  removeClass(id, cls) {
    this.get(id)?.classList.remove(cls);
  },

  // Safely escape HTML — always use before rendering user content
  esc(str) {
    if (str == null) return '';
    const d = document.createElement('div');
    d.textContent = String(str);
    return d.innerHTML;
  },
};

// ============================================================
// DATE UTILITIES
// ============================================================
const DateUtils = {
  // Format as "Jan 15, 24"
  format(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr + 'T00:00:00')
      .toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: '2-digit',
      });
  },

  // "Today", "Yesterday", "Jan 15"
  relative(dateStr) {
    if (!dateStr) return '—';
    const date      = new Date(dateStr + 'T00:00:00');
    const today     = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString())     return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

    return date.toLocaleDateString('en-IN', {
      month: 'short', day: 'numeric',
    });
  },

  // YYYY-MM-DD of today
  today() {
    return new Date().toISOString().split('T')[0];
  },

  // Days between two YYYY-MM-DD strings
  daysBetween(a, b) {
    return Math.round(
      (new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00'))
      / (1000 * 60 * 60 * 24)
    );
  },
};

// ============================================================
// TOAST NOTIFICATION SYSTEM
// ============================================================
const Toast = {
  _timeout: null,

  show(message, type = 'success', duration = 3500) {
    const existing = document.getElementById('global-toast');
    if (existing) existing.remove();
    clearTimeout(this._timeout);

    const colors = {
      success: ['#dcfce7', '#15803d', '#86efac'],
      error:   ['#fee2e2', '#b91c1c', '#fca5a5'],
      warning: ['#fef3c7', '#92400e', '#fcd34d'],
      info:    ['#dbeafe', '#1d4ed8', '#93c5fd'],
    };
    const [bg, color, border] = colors[type] || colors.info;

    const toast = document.createElement('div');
    toast.id    = 'global-toast';
    Object.assign(toast.style, {
      position:   'fixed',
      bottom:     '24px',
      right:      '24px',
      background: bg,
      color,
      border:     `1px solid ${border}`,
      padding:    '12px 20px',
      borderRadius: '8px',
      fontSize:   '14px',
      fontWeight: '500',
      fontFamily: 'var(--font-family, Inter, sans-serif)',
      boxShadow:  '0 10px 25px rgba(0,0,0,0.15)',
      zIndex:     '9999',
      maxWidth:   '380px',
      transition: 'opacity 0.3s',
    });

    toast.textContent = message;
    document.body.appendChild(toast);

    this._timeout = setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success: (msg) => Toast.show(msg, 'success'),
  error:   (msg) => Toast.show(msg, 'error'),
  warning: (msg) => Toast.show(msg, 'warning'),
  info:    (msg) => Toast.show(msg, 'info'),
};

// ============================================================
// BUTTON LOADING STATE MANAGER
// ============================================================
const BtnLoader = {
  start(btnId, loadingText = null) {
    const btn    = DOM.get(btnId);
    if (!btn) return;
    const textEl = btn.querySelector('.btn-text');
    const loader = btn.querySelector('.btn-loader');
    btn.disabled = true;
    if (textEl) textEl.style.display = 'none';
    if (loader) {
      if (loadingText) loader.textContent = loadingText;
      loader.style.display = 'inline';
    }
  },

  stop(btnId) {
    const btn    = DOM.get(btnId);
    if (!btn) return;
    const textEl = btn.querySelector('.btn-text');
    const loader = btn.querySelector('.btn-loader');
    btn.disabled = false;
    if (textEl) textEl.style.display = 'inline';
    if (loader) loader.style.display = 'none';
  },
};

// ============================================================
// DEBOUNCE UTILITY
// ============================================================
const debounce = (fn, delay = 350) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
};

// ============================================================
// NAVBAR INITIALIZER
// Shared across all protected pages
// ============================================================
const initNavbar = () => {
  const user = Auth.getUser();
  if (!user) return;

  DOM.setText('navGreeting', `Hi, ${user.fullName?.split(' ')[0] || 'there'}!`);

  const avatar = DOM.get('navAvatar');
  if (avatar) {
    avatar.textContent = user.fullName?.charAt(0).toUpperCase() || '?';
  }

  // Logout button
  DOM.get('logoutBtn')?.addEventListener('click', async () => {
    DOM.get('logoutBtn').textContent = 'Logging out...';
    DOM.get('logoutBtn').disabled    = true;
    try { await window.api?.post('/auth/logout', {}); } catch {}
    Auth.clear();
    window.location.href = './index.html';
  });

  // Verify token is still valid
  window.api?.get('/auth/me')
    .then(res => {
      if (res.data?.user) {
        Auth.save(Auth.getToken(), res.data.user);
      }
    })
    .catch(() => {
      Auth.clear();
      window.location.href = './index.html';
    });
};

// ============================================================
// EMPTY STATE BUILDER
// ============================================================
const emptyState = (icon, title, message) => `
  <div style="text-align:center;padding:3rem 1rem;
              color:var(--color-text-muted);">
    <div style="font-size:3rem;margin-bottom:1rem;">${icon}</div>
    <h3 style="margin-bottom:0.5rem;color:var(--color-text);">${title}</h3>
    <p style="font-size:0.875rem;">${message}</p>
  </div>
`;

// ============================================================
// SKELETON LOADER
// ============================================================
const skeletonRows = (count = 3) => `
  <div class="skeleton-list">
    ${Array.from({ length: count }, (_, i) => `
      <div class="skeleton-row"
           style="width:${[100,85,70][i%3]}%"></div>
    `).join('')}
  </div>
`;

// ============================================================
// NUMBER FORMATTER
// ============================================================
const fmt = {
  number: (n) => (n ?? 0).toLocaleString(),
  minutes: (m) => m ? `${m}m` : '—',
  percent: (n) => `${Math.round(n ?? 0)}%`,
  rating: (n) => n ? `${parseFloat(n).toFixed(1)}/5` : '—',
};

// ============================================================
// KEYBOARD SHORTCUTS SYSTEM
// ============================================================
const Shortcuts = {
  _map: {},

  register(key, description, handler) {
    this._map[key] = { description, handler };
  },

  init() {
    document.addEventListener('keydown', (e) => {
      // Don't fire when typing in inputs
      if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;

      // ? = show help
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        this.showHelp();
        return;
      }

      const combo = [
        e.ctrlKey  ? 'ctrl+'  : '',
        e.metaKey  ? 'meta+'  : '',
        e.shiftKey ? 'shift+' : '',
        e.key.toLowerCase(),
      ].join('');

      const shortcut = this._map[combo] || this._map[e.key.toLowerCase()];
      if (shortcut) {
        e.preventDefault();
        shortcut.handler();
      }
    });
  },

  showHelp() {
    const existing = document.getElementById('shortcuts-modal');
    if (existing) { existing.remove(); return; }

    const items = Object.entries(this._map)
      .map(([key, { description }]) => `
        <div class="shortcut-item">
          <kbd class="shortcut-key">${key}</kbd>
          <span class="shortcut-desc">${description}</span>
        </div>
      `).join('');

    const modal = document.createElement('div');
    modal.id    = 'shortcuts-modal';
    modal.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,0.5);
      display:flex;align-items:center;justify-content:center;z-index:9999;
    `;
    modal.innerHTML = `
      <div style="background:var(--color-surface);border-radius:12px;
                  padding:2rem;max-width:420px;width:90%;
                  box-shadow:var(--shadow-xl);">
        <div style="display:flex;justify-content:space-between;
                    align-items:center;margin-bottom:1.5rem;">
          <h3 style="margin:0;">⌨️ Keyboard Shortcuts</h3>
          <button onclick="document.getElementById('shortcuts-modal').remove()"
                  style="background:none;border:none;font-size:1.2rem;
                         cursor:pointer;color:var(--color-text-muted);">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.75rem;">
          ${items}
          <div class="shortcut-item">
            <kbd class="shortcut-key">?</kbd>
            <span class="shortcut-desc">Show this help</span>
          </div>
        </div>
      </div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
    document.body.appendChild(modal);
  },
};

// Add shortcut styles to utils
const shortcutStyles = \`
  .shortcut-item {
    display:flex;align-items:center;gap:1rem;
  }
  .shortcut-key {
    background:var(--color-surface-2);
    border:1px solid var(--color-border);
    border-radius:6px;padding:3px 8px;
    font-family:monospace;font-size:12px;
    font-weight:700;white-space:nowrap;min-width:60px;
    text-align:center;color:var(--color-text);
  }
  .shortcut-desc {
    font-size:14px;color:var(--color-text-muted);
  }
\`;

const styleEl = document.createElement('style');
styleEl.textContent = shortcutStyles;
document.head.appendChild(styleEl);

window.Shortcuts = Shortcuts;

// ============================================================
// EXPORT to window (no module system in vanilla JS)
// ============================================================
window.Auth      = Auth;
window.DOM       = DOM;
window.DateUtils = DateUtils;
window.Toast     = Toast;
window.BtnLoader = BtnLoader;
window.debounce  = debounce;
window.initNavbar = initNavbar;
window.emptyState = emptyState;
window.skeletonRows = skeletonRows;
window.fmt = fmt;
