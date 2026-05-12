// js/theme.js — Dark mode management

const Theme = {
  KEY: 'dsa_theme',

  get() {
    return localStorage.getItem(this.KEY) || 'light';
  },

  set(theme) {
    localStorage.setItem(this.KEY, theme);
    document.documentElement.setAttribute('data-theme', theme);
    this._updateToggleBtn(theme);
  },

  toggle() {
    this.set(this.get() === 'light' ? 'dark' : 'light');
  },

  init() {
    // Apply saved theme immediately (before page renders)
    const saved = this.get();
    document.documentElement.setAttribute('data-theme', saved);

    // Wait for DOM
    document.addEventListener('DOMContentLoaded', () => {
      this._injectToggleBtn();
      this._updateToggleBtn(saved);
    });
  },

  _injectToggleBtn() {
    const navbar = document.querySelector('.navbar-user');
    if (!navbar || document.getElementById('themeToggleBtn')) return;

    const btn = document.createElement('button');
    btn.id        = 'themeToggleBtn';
    btn.className = 'theme-toggle-btn';
    btn.title     = 'Toggle dark mode';
    btn.setAttribute('aria-label', 'Toggle dark/light mode');
    btn.addEventListener('click', () => Theme.toggle());

    // Insert before logout button
    const logoutBtn = document.getElementById('logoutBtn');
    navbar.insertBefore(btn, logoutBtn);
  },

  _updateToggleBtn(theme) {
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
  },
};

// Init immediately — before DOMContentLoaded to prevent flash
Theme.init();
window.Theme = Theme;
