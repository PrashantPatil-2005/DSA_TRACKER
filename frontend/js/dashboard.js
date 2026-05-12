const DASHBOARD_SECTION_LIMIT = 10;

document.addEventListener('DOMContentLoaded', async () => {
  Shortcuts.register('n', 'Add new problem', () => window.location.href = './tracker.html');
  Shortcuts.register('r', 'Go to revision',  () => window.location.href = './revision.html');
  Shortcuts.register('a', 'Go to analytics', () => window.location.href = './analytics.html');
  Shortcuts.init();

  if (!window.Auth || !Auth.getToken()) {
    return;
  }

  await loadDashboard();
});

const loadDashboard = async () => {
  const tasks = await Promise.allSettled([
    loadStats(),
    loadStreak(),
    loadTopics(),
    loadPlatforms(),
    loadRecent(),
    loadRevisionDue(),
    loadWeeklyTrend(),
    loadCalendar(),
  ]);

  tasks.forEach((task, index) => {
    if (task.status === 'rejected') {
      console.error(`Dashboard section ${index} failed`, task.reason);
    }
  });
};

const loadStats = async () => {
  const response = await api.get('/dashboard/stats');
  const stats = response.data || {};

  setText('statTotalSolved', stats.totalSolved || 0);
  setText('statTotalQuestions', `of ${stats.totalQuestions || 0} tracked`);
  setText('statEasy', stats.easySolved || 0);
  setText('statEasySub', `of ${stats.easyTotal || 0} easy`);
  setText('statMedium', stats.mediumSolved || 0);
  setText('statMediumSub', `of ${stats.mediumTotal || 0} medium`);
  setText('statHard', stats.hardSolved || 0);
  setText('statHardSub', `of ${stats.hardTotal || 0} hard`);
  setText('statStreak', stats.currentStreak || 0);
  setText('statWeek', stats.solvedThisWeek || 0);
  setText('totalSolvedLabel', `${stats.totalSolved || 0} solved`);

  renderProgressBar('easyBar', 'easyCount', 'easyPct', stats.easySolved || 0, stats.easyTotal || 0);
  renderProgressBar('mediumBar', 'mediumCount', 'mediumPct', stats.mediumSolved || 0, stats.mediumTotal || 0);
  renderProgressBar('hardBar', 'hardCount', 'hardPct', stats.hardSolved || 0, stats.hardTotal || 0);

  setText('avgTime', stats.avgTimeMinutes ? `${stats.avgTimeMinutes}m` : '0');
  setText('fastestSolve', stats.fastestSolve ? `${stats.fastestSolve}m` : '0');
  setText('uniqueTopics', stats.uniqueTopics || 0);
  setText('revisionDueStat', stats.revisionDue || 0);
  setText('longestStreak', stats.longestStreak || 0);
  setText('solvedThisMonth', stats.solvedThisMonth || 0);
  setText('totalStarred', stats.totalStarred || 0);
  renderStatusDonut({
    solved: stats.totalSolved || 0,
    attempted: stats.totalAttempted || 0,
    revising: stats.totalRevising || 0,
    todo: stats.totalTodo || 0,
  });

  const status = document.getElementById('streakStatus');
  if (status) {
    if (stats.streakIsActive) {
      status.textContent = 'Solved today. Streak active.';
      status.classList.add('active');
    } else if (stats.currentStreak > 0) {
      status.textContent = `Solve today to keep your ${stats.currentStreak}-day streak.`;
      status.classList.remove('active');
    } else {
      status.textContent = 'Start your streak by solving today.';
      status.classList.remove('active');
    }
  }

  return stats;
};

const loadStreak = async () => {
  const response = await api.get('/dashboard/streak');
  const streak = response.data || {};

  setText('statStreak', streak.currentStreak || 0);
  setText('statStreakSub', streak.streakIsActive ? 'active today' : 'days');
  setText('longestStreak', streak.longestStreak || 0);
};

const loadTopics = async () => {
  const container = document.getElementById('topicList');
  if (!container) return;

  const response = await api.get('/dashboard/topics');
  const topics = (response.data && response.data.topics) || [];

  if (!topics.length) {
    container.innerHTML = emptyInline('No topic data yet.');
    return;
  }

  const maxTotal = Math.max(...topics.map((topic) => topic.total), 1);

  container.innerHTML = topics.slice(0, DASHBOARD_SECTION_LIMIT).map((topic) => {
    const width = Math.max(6, Math.round((topic.total / maxTotal) * 100));
    return `
      <div class="topic-item">
        <span class="topic-name" title="${escapeHtml(topic.topic)}">${escapeHtml(topic.topic)}</span>
        <div class="topic-bar-wrap"><div class="topic-bar" style="width:${width}%"></div></div>
        <span class="topic-solved text-muted">${topic.solved}/${topic.total}</span>
        <span class="topic-pct">${topic.solvePercentage}%</span>
      </div>
    `;
  }).join('');
};

const loadPlatforms = async () => {
  const container = document.getElementById('platformList');
  if (!container) return;

  const response = await api.get('/dashboard/platforms');
  const platforms = (response.data && response.data.platforms) || [];

  if (!platforms.length) {
    container.innerHTML = emptyInline('No platform data yet.');
    return;
  }

  const maxTotal = Math.max(...platforms.map((platform) => platform.total), 1);

  container.innerHTML = platforms.map((platform) => {
    const width = Math.max(6, Math.round((platform.total / maxTotal) * 100));
    return `
      <div class="platform-item">
        <span class="platform-name">${escapeHtml(platform.platform)}</span>
        <div class="platform-right">
          <div class="platform-bar-wrap"><div class="platform-bar" style="width:${width}%"></div></div>
          <span class="platform-count text-muted">${platform.total}</span>
        </div>
      </div>
    `;
  }).join('');
};

const loadRecent = async () => {
  const container = document.getElementById('recentList');
  if (!container) return;

  const response = await api.get('/dashboard/recent?limit=8');
  const recent = (response.data && response.data.recent) || [];

  if (!recent.length) {
    container.innerHTML = emptyInline('No solved problems yet.');
    return;
  }

  container.innerHTML = recent.map((question) => {
    const dateLabel = question.dateSolved ? formatRelativeDate(question.dateSolved) : formatRelativeDate(question.createdAt);
    const title = question.problemUrl
      ? `<a class="activity-title" href="${question.problemUrl}" target="_blank" rel="noopener">${escapeHtml(question.title)}</a>`
      : `<span class="activity-title">${escapeHtml(question.title)}</span>`;

    return `
      <div class="activity-item">
        <div class="activity-diff-dot ${question.difficulty.toLowerCase()}"></div>
        <div class="activity-info">
          ${title}
          <div class="activity-meta">${escapeHtml(question.platform)} · ${escapeHtml(question.topic)}${question.timeTakenMinutes ? ` · ${question.timeTakenMinutes} min` : ''}</div>
        </div>
        <span class="activity-date">${dateLabel}</span>
      </div>
    `;
  }).join('');
};

const loadRevisionDue = async () => {
  const container = document.getElementById('revisionList');
  if (!container) return;

  const response = await api.get('/dashboard/revision-due');
  const due = (response.data && response.data.due) || [];

  const badge = document.getElementById('revisionBadge');
  if (badge) {
    badge.textContent = due.length;
    badge.style.display = due.length > 0 ? 'inline-flex' : 'none';
  }

  if (!due.length) {
    container.innerHTML = emptyInline('No revisions due today.');
    return;
  }

  container.innerHTML = due.map((question) => {
    const overdueText = question.daysOverdue > 0 ? `${question.daysOverdue}d overdue` : 'Due today';

    return `
      <div class="revision-item" id="rev-item-${question.id}">
        <div class="activity-diff-dot ${question.difficulty.toLowerCase()}"></div>
        <div class="revision-info">
          <div class="revision-title">${escapeHtml(question.title)}</div>
          <div class="revision-meta">${escapeHtml(question.platform)} · Rev #${(question.revisionCount || 0) + 1}</div>
        </div>
        <span class="revision-overdue">${overdueText}</span>
        <button class="revision-btn" data-id="${question.id}" onclick="markRevisionDone(${question.id}, this)">Done ✓</button>
      </div>
    `;
  }).join('');
};

const loadWeeklyTrend = async () => {
  const response = await api.get('/dashboard/weekly-trend');
  const trend = (response.data && response.data.trend) || [];
  const totalSolves = trend.reduce((sum, day) => sum + (day.count || 0), 0);
  setText('activityTotal', `${totalSolves} solves`);

  const canvas = document.getElementById('activityChart');
  if (canvas) {
    renderBarChart(canvas, trend);
  }
};

const loadCalendar = async () => {
  const response = await api.get('/dashboard/calendar');
  const calendar = (response.data && response.data.calendar) || [];
  const summary = document.getElementById('calendarSummary');

  if (summary) {
    const activeDays = response.data?.activeDays || 0;
    const maxCount = response.data?.maxCount || 0;
    summary.textContent = `${activeDays} active days, max ${maxCount} solves in a day`;
  }

  renderCalendar(calendar);
  renderWeekDots(calendar.slice(-7));
};

window.markRevisionDone = async (questionId, button) => {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = '⏳';

  try {
    await api.put(`/revision/${questionId}/complete`, {});

    const item = document.getElementById(`rev-item-${questionId}`);
    if (item) {
      item.style.transition = 'all 0.3s ease';
      item.style.opacity = '0';
      item.style.transform = 'translateX(20px)';
      setTimeout(() => item.remove(), 300);
    }

    showToast('Revision marked complete!', 'success');
    await Promise.allSettled([loadStats(), loadRevisionDue(), loadCalendar()]);
  } catch (error) {
    button.disabled = false;
    button.textContent = original;
    showToast(error.message || 'Failed to complete revision.', 'error');
  }
};

const renderProgressBar = (barId, countId, pctId, solved, total) => {
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
  const bar = document.getElementById(barId);
  const count = document.getElementById(countId);
  const pctEl = document.getElementById(pctId);

  if (bar) bar.style.width = `${pct}%`;
  if (count) count.textContent = `${solved} / ${total}`;
  if (pctEl) pctEl.textContent = `${pct}%`;
};

const renderCalendar = (calendar) => {
  const grid = document.getElementById('calendarGrid');
  if (!grid) return;

  if (!calendar.length) {
    grid.innerHTML = emptyInline('No calendar data yet.');
    return;
  }

  grid.innerHTML = calendar.map((day) => `
    <div class="calendar-cell level-${day.level}" title="${day.date}: ${day.count} solved"></div>
  `).join('');
};

const renderWeekDots = (days) => {
  const container = document.getElementById('weekDots');
  if (!container || !days.length) return;

  const today = new Date().toISOString().split('T')[0];
  container.innerHTML = days.map((day) => {
    const dayLabel = new Date(`${day.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' });
    return `
      <div class="week-dot">
        <div class="week-dot-circle ${day.count > 0 ? 'solved' : ''} ${day.date === today ? 'today' : ''}" title="${day.date}: ${day.count} solved">${day.count > 0 ? day.count : ''}</div>
        <span class="week-dot-label">${dayLabel}</span>
      </div>
    `;
  }).join('');
};

const renderStatusDonut = (counts) => {
  const canvas = document.getElementById('statusDonut');
  const legend = document.getElementById('statusLegend');
  if (!canvas || !legend) return;

  const ctx = canvas.getContext('2d');
  const total = counts.solved + counts.attempted + counts.revising + counts.todo;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (total === 0) {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(70, 70, 56, 0, Math.PI * 2);
    ctx.fill();
    legend.innerHTML = '<div class="legend-item"><span class="legend-dot"></span><span>No data yet</span></div>';
    return;
  }

  const segments = [
    { label: 'Solved', count: counts.solved, color: '#22c55e' },
    { label: 'Attempted', count: counts.attempted, color: '#f59e0b' },
    { label: 'Revising', count: counts.revising, color: '#3b82f6' },
    { label: 'Todo', count: counts.todo, color: '#e2e8f0' },
  ].filter((segment) => segment.count > 0);

  let start = -Math.PI / 2;
  segments.forEach((segment) => {
    const sweep = (segment.count / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(70, 70);
    ctx.arc(70, 70, 56, start, start + sweep);
    ctx.closePath();
    ctx.fillStyle = segment.color;
    ctx.fill();
    start += sweep;
  });

  ctx.beginPath();
  ctx.arc(70, 70, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.font = '800 16px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(total), 70, 70);

  legend.innerHTML = segments.map((segment) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${segment.color}"></span>
      <span>${segment.label}</span>
      <strong>${segment.count}</strong>
    </div>
  `).join('');
};

const renderBarChart = (canvas, data) => {
  const ctx = canvas.getContext('2d');
  const width = canvas.clientWidth || 800;
  const height = 160;
  canvas.width = width;
  canvas.height = height;

  ctx.clearRect(0, 0, width, height);

  const maxCount = Math.max(...data.map((day) => day.count || 0), 1);
  const barWidth = width / Math.max(data.length, 1);

  data.forEach((day, index) => {
    const count = day.count || 0;
    const barHeight = count === 0 ? 4 : Math.max((count / maxCount) * (height - 40), 8);
    const x = index * barWidth + 4;
    const y = height - barHeight - 20;
    const w = barWidth - 8;

    ctx.fillStyle = count > 0 ? '#6366f1' : '#e2e8f0';
    roundRect(ctx, x, y, w, barHeight, 4);
    ctx.fill();

    if (count > 0) {
      ctx.fillStyle = '#6366f1';
      ctx.font = '600 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(count), x + w / 2, y - 4);
    }
  });
};

const roundRect = (ctx, x, y, w, h, r) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

const setText = (id, value) => {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
};

const emptyInline = (message) => `
  <div class="empty-inline">
    <div class="empty-icon-sm">📭</div>
    <p>${escapeHtml(message)}</p>
  </div>
`;

const formatRelativeDate = (dateString) => {
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const escapeHtml = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/\"/g, '&quot;')
  .replace(/'/g, '&#039;');

const showToast = (message, type = 'success') => {
  const existing = document.getElementById('dashboard-toast');
  if (existing) existing.remove();

  const palette = {
    success: { bg: '#dcfce7', fg: '#166534', border: '#86efac' },
    error: { bg: '#fee2e2', fg: '#991b1b', border: '#fca5a5' },
  };

  const colors = palette[type] || palette.success;
  const toast = document.createElement('div');
  toast.id = 'dashboard-toast';
  toast.style.cssText = `
    position: fixed; bottom: 24px; right: 24px; z-index: 9999;
    padding: 12px 16px; border-radius: 12px; background: ${colors.bg};
    color: ${colors.fg}; border: 1px solid ${colors.border};
    box-shadow: var(--shadow-lg); font-size: 14px; font-weight: 600;
  `;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2600);
};
