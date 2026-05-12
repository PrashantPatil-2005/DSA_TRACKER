// js/revision.js
// ============================================================
// Complete revision page logic
// ============================================================

// ============================================================
// STATE
// ============================================================
const revState = {
  dueToday:    [],
  overdue:     [],
  doneToday:   [],
  upcoming:    [],
  stats:       {},
  calendar:    { done: {}, scheduled: {} },

  // Session mode
  sessionActive:  false,
  sessionQueue:   [],   // Problems in current session
  sessionIdx:     0,    // Current index
  sessionDone:    [],   // Completed in this session
  selectedConf:   null, // Confidence for current problem

  // Timer
  timerInterval: null,
  timerSeconds:  0,

  // Review modal
  reviewingId: null,
  reviewConf:  null,
};

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem('dsa_tracker_token');
  if (!token) { window.location.href = './index.html'; return; }

  setupModalListeners();
  setupSessionListeners();

  // Load all data in parallel
  const [dueRes, upRes, statsRes, calRes] = await Promise.allSettled([
    loadDueData(),
    loadUpcoming(),
    loadStats(),
    loadCalendar(),
  ]);

  // Log any failures
  [dueRes, upRes, statsRes, calRes].forEach((r, i) => {
    if (r.status === 'rejected')
      console.error(`Revision section ${i} failed:`, r.reason);
  });
});

// ============================================================
// LOAD DUE DATA (due today + overdue + done today)
// ============================================================
const loadDueData = async () => {
  try {
    const res = await api.get('/revision/due');
    const d   = res.data;

    revState.dueToday  = d.dueToday  || [];
    revState.overdue   = d.overdue   || [];
    revState.doneToday = d.doneToday || [];

    // Update header subtext
    const total = d.counts.total;
    const done  = d.counts.doneToday;
    document.getElementById('revisionSubtext').textContent =
      total === 0
        ? done > 0
          ? `You've completed ${done} revision${done > 1 ? 's' : ''} today! 🎉`
          : 'No revisions due — great job! 🎉'
        : `${total} revision${total > 1 ? 's' : ''} pending today`;

    // Stats row
    setText('dueTodayCount', d.counts.dueToday);
    setText('overdueCount',  d.counts.overdue);
    setText('todayDoneCount', d.counts.doneToday);

    // Show start session button if there's anything to revise
    const startSessionBtn = document.getElementById('startSessionBtn');
    if (startSessionBtn && total > 0) {
      startSessionBtn.style.display = 'inline-flex';
    }

    // Render sections
    renderOverdue(revState.overdue);
    renderDueToday(revState.dueToday);
    renderDoneToday(revState.doneToday);

  } catch (e) {
    console.error('Load due data error:', e);
    document.getElementById('dueTodayList').innerHTML =
      emptyMsg('Failed to load revision data');
  }
};

// ============================================================
// RENDER OVERDUE
// ============================================================
const renderOverdue = (items) => {
  const section = document.getElementById('overdueSection');
  const list    = document.getElementById('overdueList');
  const badge   = document.getElementById('overdueBadge');

  if (items.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';
  badge.textContent = items.length;

  list.innerHTML = items.map(q => buildRevItem(q, true)).join('');
  attachRevItemListeners(list);
};

// ============================================================
// RENDER DUE TODAY
// ============================================================
const renderDueToday = (items) => {
  const list    = document.getElementById('dueTodayList');
  const badge   = document.getElementById('dueTodayBadge');
  const startBtn = document.getElementById('startAllBtn');

  badge.textContent = items.length;

  if (items.length === 0) {
    list.innerHTML = emptyMsg('No problems due today 🎉');
    startBtn.style.display = 'none';
    return;
  }

  startBtn.style.display = 'inline-flex';
  list.innerHTML = items.map(q => buildRevItem(q, false)).join('');
  attachRevItemListeners(list);
};

// ============================================================
// RENDER DONE TODAY
// ============================================================
const renderDoneToday = (items) => {
  const section = document.getElementById('doneTodaySection');
  const list    = document.getElementById('doneTodayList');
  const badge   = document.getElementById('doneTodayBadge');

  if (items.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';
  badge.textContent = items.length;

  list.innerHTML = items.map(q => `
    <div class="rev-item rev-item-done" id="done-item-${q.question_id}">
      <div class="activity-diff-dot ${q.difficulty?.toLowerCase() || ''}"></div>
      <div class="rev-item-left">
        <span class="rev-item-title">${esc(q.title)}</span>
        <div class="rev-item-meta">
          <span>${esc(q.platform)}</span>
          <span>·</span>
          ${q.confidence_after
            ? `<span>${['','😰','😕','😐','😊','😎'][q.confidence_after]}
                      Conf: ${q.confidence_after}/5</span>`
            : ''}
          <span>·</span>
          <span>${fmtTime(q.revised_at)}</span>
        </div>
      </div>
      <span style="color:var(--color-success);font-size:1.2rem;">✅</span>
    </div>
  `).join('');
};

// ============================================================
// BUILD REVISION ITEM HTML
// ============================================================
const buildRevItem = (q, isOverdue) => {
  const diffClass = q.difficulty?.toLowerCase() || '';
  const revNum    = (q.revisionCount || 0) + 1;
  const confEmoji = q.confidenceLevel
    ? ['','😰','😕','😐','😊','😎'][q.confidenceLevel]
    : '—';

  const overdueText = isOverdue
    ? `<span class="rev-overdue-badge">
         ${q.daysOverdue}d overdue
       </span>`
    : `<span class="rev-schedule-badge">Due today</span>`;

  return `
    <div class="rev-item" id="rev-item-${q.id}">
      <div class="activity-diff-dot ${diffClass}"></div>
      <div class="rev-item-left">
        ${q.problemUrl
          ? `<a href="${esc(q.problemUrl)}" target="_blank"
                rel="noopener" class="rev-item-title">
               ${esc(q.title)}
             </a>`
          : `<span class="rev-item-title">${esc(q.title)}</span>`
        }
        <div class="rev-item-meta">
          <span class="platform-badge">${esc(q.platform)}</span>
          <span class="badge badge-${diffClass}">${q.difficulty}</span>
          <span>${esc(q.topic)}</span>
          <span>· Rev #${revNum}</span>
          ${q.confidenceLevel
            ? `<span>· ${confEmoji} Conf: ${q.confidenceLevel}/5</span>`
            : ''}
        </div>
      </div>
      <div class="rev-item-right">
        ${overdueText}
        <button class="review-btn"
                data-action="review"
                data-id="${q.id}">
          Review
        </button>
        <button class="snooze-btn"
                data-action="snooze"
                data-id="${q.id}"
                title="Snooze 1 day">
          💤 +1d
        </button>
      </div>
    </div>
  `;
};

// Attach event listeners to review / snooze buttons inside a container
const attachRevItemListeners = (container) => {
  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id     = parseInt(btn.dataset.id);
    const action = btn.dataset.action;
    if (action === 'review') openReviewModal(id);
    if (action === 'snooze') handleSnooze(id, btn);
  });
};

// ============================================================
// LOAD UPCOMING
// ============================================================
const loadUpcoming = async () => {
  const container = document.getElementById('upcomingList');
  try {
    const res = await api.get('/revision/upcoming?days=7');
    const { byDate, totalUpcoming } = res.data;

    revState.upcoming = res.data.upcoming;
    setText('upcomingCount', totalUpcoming);

    if (totalUpcoming === 0) {
      container.innerHTML = emptyMsg('Nothing scheduled for the next 7 days');
      return;
    }

    // Build grouped by date
    const today    = new Date();
    const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

    container.innerHTML = Object.entries(byDate).map(([date, problems]) => {
      const d       = new Date(date + 'T00:00:00');
      const diff    = Math.round((d - today) / (1000*60*60*24));
      const label   = diff === 1
        ? 'Tomorrow'
        : `${dayNames[d.getDay()]}, ${d.toLocaleDateString('en-IN',
            { month: 'short', day: 'numeric' })} (in ${diff}d)`;

      return `
        <div class="upcoming-date-group">
          <div class="upcoming-date-label">${label}</div>
          ${problems.map(p => `
            <div class="rev-item">
              <div class="activity-diff-dot ${p.difficulty.toLowerCase()}"></div>
              <div class="rev-item-left">
                <span class="rev-item-title">${esc(p.title)}</span>
                <div class="rev-item-meta">
                  <span>${esc(p.platform)}</span>
                  <span>· ${esc(p.topic)}</span>
                  <span>· Rev #${(p.revisionCount||0)+1}</span>
                </div>
              </div>
              <span class="rev-schedule-badge">In ${p.daysUntil}d</span>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');

  } catch (e) {
    container.innerHTML = emptyMsg('Failed to load upcoming');
    console.error('Upcoming error:', e);
  }
};

// ============================================================
// LOAD STATS
// ============================================================
const loadStats = async () => {
  try {
    const res = await api.get('/revision/stats');
    const s   = res.data;
    revState.stats = s;

    setText('revStreak',       s.revisionStreak);
    setText('masteredCount',   s.masteredCount);
    setText('totalRevisions',  s.totalRevisions);
    setText('uniqueRevised',   s.uniqueProblemsRevised);
    setText('avgConfidence',
      s.avgConfidence ? s.avgConfidence.toFixed(1) : '—');
    setText('completionRate',
      s.completionRate !== undefined ? `${s.completionRate}%` : '—');

    // Confidence distribution
    if (s.confidenceDistribution?.length > 0) {
      const confDist  = document.getElementById('confDist');
      const confBars  = document.getElementById('confDistBars');
      if (confDist) confDist.style.display = 'block';

      const labels = ['','😰 Forgot','😕 Struggled','😐 Okay','😊 Good','😎 Perfect'];
      const maxCount = Math.max(...s.confidenceDistribution.map(c => c.count), 1);

      if (confBars) {
        confBars.innerHTML = s.confidenceDistribution.map(c => {
          const pct = Math.round((c.count / maxCount) * 100);
          return `
            <div class="conf-dist-row">
              <span class="conf-dist-label">${labels[c.confidence_after] || c.confidence_after}</span>
              <div class="conf-dist-bar-wrap">
                <div class="conf-dist-bar" style="width:${pct}%"></div>
              </div>
              <span class="conf-dist-count">${c.count}</span>
            </div>
          `;
        }).join('');
      }
    }

  } catch (e) {
    console.error('Stats error:', e);
  }
};

// ============================================================
// LOAD CALENDAR
// ============================================================
const loadCalendar = async () => {
  const container = document.getElementById('revCalendar');
  if (!container) return;

  try {
    const res = await api.get('/revision/calendar');
    revState.calendar = res.data;

    renderCalendar(container, res.data.done, res.data.scheduled);
  } catch (e) {
    console.error('Calendar error:', e);
  }
};

// ============================================================
// RENDER MINI CALENDAR (30 days)
// ============================================================
const renderCalendar = (container, done, scheduled) => {
  const today    = new Date();
  const dayLabels = ['Su','Mo','Tu','We','Th','Fr','Sa'];

  // Day headers
  const headers = dayLabels
    .map(d => `<div class="cal-day-header">${d}</div>`)
    .join('');

  // Build 42 days (6 weeks) centered around today − 14 days
  const start = new Date(today);
  start.setDate(today.getDate() - 14);

  // Align to Sunday
  while (start.getDay() !== 0) {
    start.setDate(start.getDate() - 1);
  }

  const cells = [];
  for (let i = 0; i < 35; i++) {
    const d    = new Date(start);
    d.setDate(start.getDate() + i);
    const key  = d.toISOString().split('T')[0];
    const todayStr = today.toISOString().split('T')[0];

    const isDone      = !!done[key];
    const isScheduled = !!scheduled[key];
    const isToday     = key === todayStr;
    const isPast      = d < today && !isToday;
    const dayNum      = d.getDate();

    let cls = 'cal-day';
    let title = key;

    if (isToday)                  { cls += ' cal-day--today'; title = 'Today'; }
    else if (isDone && isScheduled){ cls += ' cal-day--both';
      title = `${done[key]} done, ${scheduled[key]} scheduled`; }
    else if (isDone)               { cls += ' cal-day--done';
      title = `${done[key]} revised`; }
    else if (isScheduled)          { cls += ' cal-day--scheduled';
      title = `${scheduled[key]} scheduled`; }
    else if (isPast)               { cls += ' cal-day--past'; }

    cells.push(`
      <div class="${cls}" title="${title}">
        <span class="day-num">${dayNum}</span>
      </div>
    `);
  }

  container.innerHTML = headers + cells.join('');
};

// ============================================================
// REVIEW MODAL
// ============================================================
const openReviewModal = (questionId) => {
  const q = [...revState.dueToday, ...revState.overdue]
    .find(q => q.id === questionId);
  if (!q) return;

  revState.reviewingId = questionId;
  revState.reviewConf  = null;

  const overlay = document.getElementById('reviewModalOverlay');
  document.getElementById('reviewModalTitle').textContent =
    `Review: ${q.title}`;

  // Meta
  document.getElementById('reviewProblemMeta').innerHTML = `
    <div style="display:flex;gap:var(--space-2);flex-wrap:wrap;
                margin-bottom:var(--space-2);">
      <span class="badge badge-${q.difficulty.toLowerCase()}">${q.difficulty}</span>
      <span class="platform-badge">${esc(q.platform)}</span>
      <span class="session-topic-badge">${esc(q.topic)}</span>
    </div>
    <div style="font-size:var(--font-size-xs);color:var(--color-text-muted);">
      Revision #${(q.revisionCount||0)+1}
      ${q.dateSolved ? ` · Solved on ${fmtDate(q.dateSolved)}` : ''}
      ${q.daysOverdue > 0
        ? ` · <span style="color:var(--color-danger)">${q.daysOverdue}d overdue</span>`
        : ''}
    </div>
  `;

  // Notes
  document.getElementById('reviewNotesText').textContent =
    q.notes || 'No notes saved for this problem.';

  // Reset inputs
  document.getElementById('reviewTimeInput').value = '';
  document.getElementById('reviewNotesInput').value = '';
  document.getElementById('reviewSubmitBtn').disabled = true;

  // Reset confidence buttons
  document.querySelectorAll('#reviewConfButtons .session-conf-btn')
    .forEach(b => b.classList.remove('selected'));

  overlay.style.display    = 'flex';
  document.body.style.overflow = 'hidden';
};

const closeReviewModal = () => {
  document.getElementById('reviewModalOverlay').style.display = 'none';
  document.body.style.overflow = '';
  revState.reviewingId = null;
  revState.reviewConf  = null;
};

const submitReview = async () => {
  if (!revState.reviewingId || !revState.reviewConf) return;

  const submitBtn = document.getElementById('reviewSubmitBtn');
  const textEl    = submitBtn.querySelector('.btn-text');
  const loader    = submitBtn.querySelector('.btn-loader');
  submitBtn.disabled = true;
  textEl.style.display = 'none';
  loader.style.display = 'inline';

  try {
    const time  = parseInt(document.getElementById('reviewTimeInput').value)  || null;
    const notes = document.getElementById('reviewNotesInput').value.trim()     || null;

    const res = await api.put(
      `/revision/${revState.reviewingId}/complete`,
      {
        confidenceLevel:  revState.reviewConf,
        timeSpentMinutes: time,
        notes,
      }
    );

    // Remove the item from due/overdue lists
    removeRevItem(revState.reviewingId);

    // Show feedback
    const msg = res.data.isMastered
      ? '🏆 Problem mastered! Amazing!'
      : res.message;
    showToast(msg, 'success');

    closeReviewModal();
    await loadDueData();  // Refresh lists

  } catch (e) {
    showToast('Failed: ' + e.message, 'error');
  } finally {
    submitBtn.disabled   = false;
    textEl.style.display = 'inline';
    loader.style.display = 'none';
  }
};

// ============================================================
// SNOOZE SINGLE ITEM
// ============================================================
const handleSnooze = async (id, btn) => {
  const original = btn.textContent;
  btn.disabled   = true;
  btn.textContent = '⏳';

  try {
    await api.post('/revision/snooze', {
      questionIds: [id],
      snoozeDays:  1,
    });
    removeRevItem(id);
    showToast('Snoozed for 1 day 💤', 'info');

    // Update counts
    revState.dueToday = revState.dueToday.filter(q => q.id !== id);
    revState.overdue  = revState.overdue.filter(q => q.id !== id);
    setText('dueTodayCount', revState.dueToday.length);
    setText('overdueCount',  revState.overdue.length);

  } catch (e) {
    btn.disabled   = false;
    btn.textContent = original;
    showToast('Snooze failed: ' + e.message, 'error');
  }
};

// Snooze ALL overdue
document.getElementById('snoozeAllBtn')?.addEventListener('click', async () => {
  if (revState.overdue.length === 0) return;
  const ids = revState.overdue.map(q => q.id);
  try {
    await api.post('/revision/snooze', { questionIds: ids, snoozeDays: 1 });
    showToast(`${ids.length} overdue items snoozed +1 day`, 'info');
    await loadDueData();
  } catch (e) {
    showToast('Snooze all failed', 'error');
  }
});

// Remove item from the DOM with animation
const removeRevItem = (id) => {
  const el = document.getElementById(`rev-item-${id}`);
  if (!el) return;
  el.style.transition = 'all 0.35s';
  el.style.opacity    = '0';
  el.style.transform  = 'translateX(30px)';
  setTimeout(() => el.remove(), 350);
};

// ============================================================
// SESSION MODE
// ============================================================
const startSession = () => {
  // Build queue: overdue first, then due today
  const queue = [...revState.overdue, ...revState.dueToday];
  if (queue.length === 0) return;

  revState.sessionActive = true;
  revState.sessionQueue  = queue;
  revState.sessionIdx    = 0;
  revState.sessionDone   = [];

  document.getElementById('sessionPanel').style.display = 'block';
  document.getElementById('revGrid').style.display      = 'none';

  showSessionProblem(0);
  startTimer();
};

const showSessionProblem = (idx) => {
  const q     = revState.sessionQueue[idx];
  const total = revState.sessionQueue.length;

  if (!q) {
    // Session complete
    endSessionComplete();
    return;
  }

  revState.selectedConf = null;

  // Update progress
  const pct = Math.round((idx / total) * 100);
  document.getElementById('sessionProgressBar').style.width = `${pct}%`;
  document.getElementById('sessionProgressText').textContent =
    `Problem ${idx + 1} of ${total}`;

  // Populate card
  const diffBadge = document.getElementById('sessionDifficulty');
  diffBadge.textContent = q.difficulty;
  diffBadge.className   = `badge badge-${q.difficulty.toLowerCase()}`;

  document.getElementById('sessionPlatform').textContent = q.platform;
  document.getElementById('sessionTopic').textContent    = q.topic;
  document.getElementById('sessionRevNum').textContent   =
    `Revision #${(q.revisionCount||0)+1}`;
  document.getElementById('sessionTitle').textContent    = q.title;

  // Problem link
  const linkEl = document.getElementById('sessionProblemLink');
  if (q.problemUrl) {
    linkEl.href            = q.problemUrl;
    linkEl.style.display   = 'inline-flex';
  } else {
    linkEl.style.display   = 'none';
  }

  // Notes
  document.getElementById('sessionNotes').textContent =
    q.notes || 'No notes saved for this problem.';
  document.getElementById('sessionNotesContent').style.display = 'none';
  document.getElementById('toggleNotesBtn').textContent = '📝 Show My Notes';

  // Reset confidence buttons
  document.querySelectorAll('#sessionConfButtons .session-conf-btn')
    .forEach(b => b.classList.remove('selected'));
  document.getElementById('sessionConfHint').textContent =
    'Select a rating to mark this revision complete';

  // Navigation
  document.getElementById('sessionPrevBtn').disabled = idx === 0;

  // Reset timer
  resetTimer();
};

const endSessionComplete = () => {
  const panel     = document.getElementById('sessionPanel');
  const done      = revState.sessionDone.length;
  const total     = revState.sessionQueue.length;

  panel.innerHTML = `
    <div style="text-align:center;padding:var(--space-12);">
      <div style="font-size:4rem;margin-bottom:var(--space-4);">🎉</div>
      <h2 style="margin-bottom:var(--space-3);">Session Complete!</h2>
      <p style="color:var(--color-text-muted);margin-bottom:var(--space-6);">
        You reviewed ${done} of ${total} problem${total !== 1 ? 's' : ''}.
      </p>
      <button class="btn btn-primary" onclick="exitSession()">
        Back to Dashboard
      </button>
    </div>
  `;

  stopTimer();
};

window.exitSession = () => {
  revState.sessionActive = false;
  document.getElementById('revGrid').style.display  = 'grid';
  loadDueData();
  window.location.reload();
};

// ============================================================
// SESSION EVENT LISTENERS
// ============================================================
const setupSessionListeners = () => {
  document.getElementById('startSessionBtn')
    ?.addEventListener('click', startSession);

  document.getElementById('startAllBtn')
    ?.addEventListener('click', startSession);

  document.getElementById('endSessionBtn')
    ?.addEventListener('click', () => {
      if (confirm('End session? Progress will be saved.')) {
        exitSession();
      }
    });

  document.getElementById('sessionPrevBtn')
    ?.addEventListener('click', () => {
      if (revState.sessionIdx > 0) {
        revState.sessionIdx--;
        showSessionProblem(revState.sessionIdx);
        resetTimer();
      }
    });

  document.getElementById('sessionSkipBtn')
    ?.addEventListener('click', () => {
      revState.sessionIdx++;
      showSessionProblem(revState.sessionIdx);
      resetTimer();
    });

  // Session confidence buttons
  document.querySelectorAll('#sessionConfButtons .session-conf-btn')
    .forEach(btn => {
      btn.addEventListener('click', async () => {
        const conf = parseInt(btn.dataset.conf);
        revState.selectedConf = conf;

        // Update UI
        document.querySelectorAll('#sessionConfButtons .session-conf-btn')
          .forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');

        document.getElementById('sessionConfHint').textContent =
          '✅ Marking complete...';

        // Auto-submit after selection
        await submitSessionRevision(conf);
      });
    });

  // Notes toggle
  document.getElementById('toggleNotesBtn')
    ?.addEventListener('click', () => {
      const content = document.getElementById('sessionNotesContent');
      const btn     = document.getElementById('toggleNotesBtn');
      const isHidden = content.style.display === 'none';
      content.style.display = isHidden ? 'block' : 'none';
      btn.textContent = isHidden ? '📝 Hide Notes' : '📝 Show My Notes';
    });

  // Timer reset
  document.getElementById('timerResetBtn')
    ?.addEventListener('click', resetTimer);
};

// Submit revision in session mode
const submitSessionRevision = async (conf) => {
  const q = revState.sessionQueue[revState.sessionIdx];
  if (!q) return;

  try {
    const timeSpent = revState.timerSeconds > 0
      ? Math.ceil(revState.timerSeconds / 60)
      : null;

    await api.put(`/revision/${q.id}/complete`, {
      confidenceLevel:  conf,
      timeSpentMinutes: timeSpent,
    });

    revState.sessionDone.push(q.id);

    // Short success flash then advance
    document.getElementById('sessionConfHint').textContent =
      conf >= 4 ? '⚡ Great! Moving on...' : '📚 Noted! Moving on...';

    await new Promise(r => setTimeout(r, 800));

    // Advance to next problem
    revState.sessionIdx++;
    showSessionProblem(revState.sessionIdx);
    resetTimer();

  } catch (e) {
    document.getElementById('sessionConfHint').textContent =
      '❌ Failed to save. Try again.';
    revState.selectedConf = null;
    document.querySelectorAll('#sessionConfButtons .session-conf-btn')
      .forEach(b => b.classList.remove('selected'));
  }
};

// ============================================================
// TIMER
// ============================================================
const startTimer = () => {
  revState.timerSeconds  = 0;
  revState.timerInterval = setInterval(() => {
    revState.timerSeconds++;
    updateTimerDisplay();
  }, 1000);
};

const stopTimer = () => {
  clearInterval(revState.timerInterval);
  revState.timerInterval = null;
};

const resetTimer = () => {
  stopTimer();
  revState.timerSeconds = 0;
  updateTimerDisplay();
  startTimer();
};

const updateTimerDisplay = () => {
  const m   = Math.floor(revState.timerSeconds / 60);
  const s   = revState.timerSeconds % 60;
  const el  = document.getElementById('sessionTimer');
  if (el) {
    el.textContent =
      `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }
};

// ============================================================
// REVIEW MODAL EVENT LISTENERS
// ============================================================
const setupModalListeners = () => {
  document.getElementById('reviewModalClose')
    ?.addEventListener('click', closeReviewModal);

  document.getElementById('reviewModalOverlay')
    ?.addEventListener('click', e => {
      if (e.target.id === 'reviewModalOverlay') closeReviewModal();
    });

  document.getElementById('reviewSubmitBtn')
    ?.addEventListener('click', submitReview);

  document.getElementById('reviewMasterBtn')
    ?.addEventListener('click', async () => {
      if (!revState.reviewingId) return;
      if (!confirm('Mark this problem as mastered? No more revisions will be scheduled.')) return;
      try {
        await api.patch(`/revision/${revState.reviewingId}/mastered`);
        removeRevItem(revState.reviewingId);
        closeReviewModal();
        showToast('🏆 Marked as mastered!', 'success');
        await loadDueData();
      } catch (e) {
        showToast('Failed: ' + e.message, 'error');
      }
    });

  // Review modal confidence buttons
  document.querySelectorAll('#reviewConfButtons .session-conf-btn')
    .forEach(btn => {
      btn.addEventListener('click', () => {
        revState.reviewConf = parseInt(btn.dataset.conf);
        document.querySelectorAll('#reviewConfButtons .session-conf-btn')
          .forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        document.getElementById('reviewSubmitBtn').disabled = false;
      });
    });
};

// ============================================================
// UTILITIES
// ============================================================
const setText = (id, val) => {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
};

const esc = (str) => {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
};

const fmtDate = (d) => {
  if (!d) return '';
  return new Date(d + 'T00:00:00')
    .toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: '2-digit',
    });
};

const fmtTime = (ts) => {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit',
  });
};

const emptyMsg = (msg) => `
  <div class="empty-inline">
    <div class="empty-icon-sm">✅</div>
    <p>${msg}</p>
  </div>
`;

const showToast = (msg, type = 'success') => {
  const cols = {
    success: ['#dcfce7','#15803d','#86efac'],
    error:   ['#fee2e2','#b91c1c','#fca5a5'],
    info:    ['#dbeafe','#1d4ed8','#93c5fd'],
  };
  const [bg, color, border] = cols[type] || cols.info;
  const old = document.getElementById('rev-toast');
  if (old) old.remove();
  const t = document.createElement('div');
  t.id = 'rev-toast';
  t.style.cssText = `
    position:fixed;bottom:24px;right:24px;
    background:${bg};color:${color};border:1px solid ${border};
    padding:12px 20px;border-radius:8px;font-size:14px;
    font-weight:500;font-family:var(--font-family);
    box-shadow:0 10px 25px rgba(0,0,0,.15);z-index:9999;max-width:380px;
  `;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0'; t.style.transition = 'opacity 0.3s';
    setTimeout(() => t.remove(), 300);
  }, 3500);
};
