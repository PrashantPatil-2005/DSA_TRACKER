// js/onboarding.js
// ============================================================
// Shows first-time user onboarding after registration
// ============================================================

const Onboarding = {
  KEY: 'dsa_onboarding_done',

  isDone() {
    return localStorage.getItem(this.KEY) === 'true';
  },

  markDone() {
    localStorage.setItem(this.KEY, 'true');
  },

  // Call this on dashboard.html for new users
  initIfNeeded() {
    if (this.isDone()) return;
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => this.show(), 1000);
    });
  },

  show() {
    const overlay = document.createElement('div');
    overlay.id    = 'onboarding-overlay';
    overlay.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,0.7);
      display:flex;align-items:center;justify-content:center;
      z-index:10000;padding:1rem;
    `;

    const steps = [
      {
        icon: '👋',
        title: 'Welcome to DSA Tracker!',
        body: 'Your personal competitive programming companion. Let\'s take a quick tour to get you started.',
        action: 'Get Started →',
      },
      {
        icon: '➕',
        title: 'Add Your First Problem',
        body: 'Click "+ Add Problem" or press <kbd>N</kbd> anywhere to log a solved problem. Track title, difficulty, topic, and your notes.',
        action: 'Next →',
      },
      {
        icon: '🔁',
        title: 'Never Forget with Revisions',
        body: 'Problems you solve are automatically scheduled for revision (1 day → 7 days → 30 days). Visit the Revision page daily.',
        action: 'Next →',
      },
      {
        icon: '📊',
        title: 'Track Your Progress',
        body: 'The Analytics page shows your heatmap, weak topics, and solving trends. Check it weekly to identify what to improve.',
        action: 'Next →',
      },
      {
        icon: '⌨️',
        title: 'Power User Tips',
        body: 'Press <kbd>/</kbd> to search, <kbd>N</kbd> to add a problem, <kbd>?</kbd> to see all shortcuts. You\'re all set!',
        action: 'Let\'s go! 🚀',
      },
    ];

    let current = 0;

    const render = () => {
      const step = steps[current];
      overlay.innerHTML = `
        <div style="background:var(--color-surface);border-radius:16px;
                    padding:2.5rem;max-width:480px;width:100%;
                    box-shadow:0 25px 50px rgba(0,0,0,0.3);
                    text-align:center;">
          <div style="font-size:4rem;margin-bottom:1rem;">${step.icon}</div>
          <h2 style="margin-bottom:1rem;font-size:1.5rem;">${step.title}</h2>
          <p style="color:var(--color-text-muted);line-height:1.7;
                    margin-bottom:2rem;font-size:0.9375rem;">
            ${step.body}
          </p>
          <div style="display:flex;align-items:center;justify-content:center;
                      gap:1rem;">
            <div style="display:flex;gap:0.5rem;">
              ${steps.map((_, i) => `
                <div style="width:8px;height:8px;border-radius:50%;
                     background:${i === current
                       ? 'var(--color-primary)'
                       : 'var(--color-border)'};">
                </div>
              `).join('')}
            </div>
          </div>
          <div style="display:flex;gap:1rem;justify-content:center;
                      margin-top:1.5rem;">
            ${current > 0 ? `
              <button id="onb-prev"
                      style="padding:10px 24px;border:1.5px solid var(--color-border);
                             border-radius:8px;background:none;cursor:pointer;
                             font-family:var(--font-family);font-weight:500;">
                ← Back
              </button>
            ` : ''}
            <button id="onb-next"
                    style="padding:10px 24px;background:var(--color-primary);
                           color:white;border:none;border-radius:8px;
                           cursor:pointer;font-weight:600;
                           font-family:var(--font-family);font-size:0.9rem;">
              ${step.action}
            </button>
            ${current === 0 ? `
              <button id="onb-skip"
                      style="padding:10px 20px;border:none;background:none;
                             color:var(--color-text-muted);cursor:pointer;
                             font-family:var(--font-family);font-size:0.875rem;">
                Skip tour
              </button>
            ` : ''}
          </div>
        </div>
      `;

      document.getElementById('onb-next')?.addEventListener('click', () => {
        if (current < steps.length - 1) {
          current++;
          render();
        } else {
          this.finish(overlay);
        }
      });

      document.getElementById('onb-prev')?.addEventListener('click', () => {
        if (current > 0) { current--; render(); }
      });

      document.getElementById('onb-skip')?.addEventListener('click', () => {
        this.finish(overlay);
      });
    };

    document.body.appendChild(overlay);
    render();
  },

  finish(overlay) {
    overlay.style.opacity    = '0';
    overlay.style.transition = 'opacity 0.4s';
    setTimeout(() => overlay.remove(), 400);
    this.markDone();
    Toast.success('You\'re all set! Press ? anytime for keyboard shortcuts.');
  },
};

window.Onboarding = Onboarding;
