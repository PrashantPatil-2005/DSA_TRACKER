// js/analytics.js
// ============================================================
// Complete analytics page logic with pure Canvas charts
// ============================================================

// ============================================================
// CHART UTILITIES — shared by all chart functions
// ============================================================

const ChartUtils = {

  // Clear and resize a canvas
  setup(canvas) {
    const ctx   = canvas.getContext('2d');
    const dpr   = window.devicePixelRatio || 1;
    const rect  = canvas.getBoundingClientRect();
    const w     = rect.width  || canvas.offsetWidth  || 600;
    const h     = canvas.height || 200;

    canvas.width  = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    return { ctx, w, h };
  },

  // Draw a horizontal grid line with label
  drawGridLine(ctx, y, w, label, color = '#e2e8f0') {
    ctx.strokeStyle = color;
    ctx.lineWidth   = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(w - 10, y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (label !== undefined) {
      ctx.fillStyle  = '#94a3b8';
      ctx.font       = '10px Inter, sans-serif';
      ctx.textAlign  = 'right';
      ctx.fillText(label, 36, y + 4);
    }
  },

  // Draw rounded rectangle
  roundRect(ctx, x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  // Get a nice Y scale
  niceScale(max, steps = 5) {
    const rough = max / steps;
    const pow   = Math.pow(10, Math.floor(Math.log10(rough)));
    const nice  = [1, 2, 5, 10].find(f => f * pow >= rough) * pow;
    return nice;
  },

  // Interpolate color between two hex values
  lerpColor(a, b, t) {
    const ah = parseInt(a.slice(1), 16);
    const bh = parseInt(b.slice(1), 16);
    const ar = (ah >> 16) & 0xff, ag = (ah >> 8) & 0xff, ab = ah & 0xff;
    const br = (bh >> 16) & 0xff, bg = (bh >> 8) & 0xff, bb = bh & 0xff;
    const rr = Math.round(ar + (br - ar) * t);
    const rg = Math.round(ag + (bg - ag) * t);
    const rb = Math.round(ab + (bb - ab) * t);
    return `rgb(${rr},${rg},${rb})`;
  },
};

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem('dsa_tracker_token');
  if (!token) { window.location.href = './index.html'; return; }

  setupTimeRangeSelector();

  await loadAllAnalytics(12);
});

let currentMonths = 12;

const loadAllAnalytics = async (months) => {
  currentMonths = months;

  document.getElementById('analyticsSubtext').textContent =
    'Loading analytics...';

  const [ovRes, hmRes, topRes, tlRes, platRes, timeRes] =
    await Promise.allSettled([
      api.get('/analytics/overview'),
      api.get('/analytics/heatmap'),
      api.get('/analytics/topics'),
      api.get(`/analytics/timeline?months=${months}`),
      api.get('/analytics/platforms'),
      api.get('/analytics/time-stats'),
    ]);

  const get = (r) => r.status === 'fulfilled' ? r.value.data : null;

  const ov   = get(ovRes);
  const hm   = get(hmRes);
  const top  = get(topRes);
  const tl   = get(tlRes);
  const plat = get(platRes);
  const time = get(timeRes);

  if (ov)   renderOverview(ov);
  if (hm)   renderHeatmap(hm);
  if (top)  renderTopicAnalysis(top);
  if (tl)   renderTimeline(tl);
  if (plat) renderPlatforms(plat);
  if (time) renderTimeStats(time);

  document.getElementById('analyticsSubtext').textContent =
    ov ? `${ov.totalSolved} problems solved · ${ov.uniqueTopics} topics covered` : '';
};

// ============================================================
// TIME RANGE SELECTOR
// ============================================================
const setupTimeRangeSelector = () => {
  document.querySelectorAll('.range-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.range-btn')
        .forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadAllAnalytics(parseInt(btn.dataset.months));
    });
  });
};

// ============================================================
// SECTION 1: OVERVIEW CARDS
// ============================================================
const renderOverview = (d) => {
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  const solveRate = d.totalTracked > 0
    ? Math.round((d.totalSolved / d.totalTracked) * 100) : 0;

  set('ov-totalSolved',    d.totalSolved);
  set('ov-totalSolvedSub', `of ${d.totalTracked} tracked`);

  const solveBar = document.getElementById('ov-solveBar');
  if (solveBar) setTimeout(() => solveBar.style.width = `${solveRate}%`, 100);

  set('ov-consistency',    `${d.consistencyScore}%`);
  set('ov-consistencySub', `${d.activeDaysLast30} active / 30 days`);
  const cBar = document.getElementById('ov-consistencyBar');
  if (cBar) setTimeout(() => cBar.style.width = `${d.consistencyScore}%`, 100);

  set('ov-avgTime',   d.avgTime    ? `${d.avgTime} min`  : '— min');
  set('ov-timeSub',   d.minTime    ? `fastest: ${d.minTime} min` : 'no time data');
  set('ov-avgConf',   d.avgConfidence ? `${d.avgConfidence.toFixed(1)}/5` : '—/5');
  const confPct = d.avgConfidence ? (d.avgConfidence / 5) * 100 : 0;
  const confBar = document.getElementById('ov-confBar');
  if (confBar) setTimeout(() => confBar.style.width = `${confPct}%`, 100);

  set('ov-thisYear',       d.thisYear);
  set('ov-longestStreak',  d.longestStreak);
  set('ov-currentStreak',  `current: ${d.currentStreak} days`);
};

// ============================================================
// SECTION 2: HEATMAP (GitHub-style)
// ============================================================
const renderHeatmap = (d) => {
  const grid       = document.getElementById('heatmapGrid');
  const monthsEl   = document.getElementById('heatmapMonths');
  const dayLabels  = document.getElementById('heatmapDayLabels');
  const statsEl    = document.getElementById('heatmapStats');
  if (!grid) return;

  const today     = new Date();
  const todayStr  = today.toISOString().split('T')[0];
  const maxCount  = d.stats.maxPerDay || 1;
  const heatmap   = d.heatmap;

  // Build 53 weeks (371 days) going back from today
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 364);
  // Align to Sunday
  while (startDate.getDay() !== 0) startDate.setDate(startDate.getDate() - 1);

  // Day labels (Mon, Wed, Fri)
  const dayNames = ['', 'Mon', '', 'Wed', '', 'Fri', ''];
  dayLabels.innerHTML = dayNames.map(d =>
    `<div class="heatmap-day-label">${d}</div>`
  ).join('');

  // Build cells column by column (week by week)
  const totalWeeks = 53;
  let monthLabels  = [];
  let prevMonth    = -1;
  let cellHTML     = '';

  for (let week = 0; week < totalWeeks; week++) {
    for (let day = 0; day < 7; day++) {
      const d    = new Date(startDate);
      d.setDate(startDate.getDate() + week * 7 + day);

      if (d > today) {
        cellHTML += `<div class="hm-cell hm-0" style="opacity:0.3"></div>`;
        continue;
      }

      const dateStr = d.toISOString().split('T')[0];
      const count   = heatmap[dateStr] || 0;

      // Determine intensity level
      let level = 0;
      if (count > 0) {
        const ratio = count / maxCount;
        if (ratio <= 0.25)      level = 1;
        else if (ratio <= 0.50) level = 2;
        else if (ratio <= 0.75) level = 3;
        else                    level = 4;
      }

      const isToday = dateStr === todayStr;

      cellHTML += `
        <div class="hm-cell hm-${level} ${isToday ? 'hm-today' : ''}"
             title="${dateStr}: ${count} solved"
             data-date="${dateStr}"
             data-count="${count}">
        </div>
      `;

      // Track month labels
      const month = d.getMonth();
      if (month !== prevMonth && day === 0) {
        monthLabels.push({
          week,
          label: d.toLocaleDateString('en-US', { month: 'short' }),
        });
        prevMonth = month;
      }
    }
  }

  grid.innerHTML = cellHTML;

  // Month labels
  const cellSize = 16; // cell width + gap
  monthsEl.innerHTML = monthLabels.map(m =>
    `<div class="heatmap-month-label"
          style="width:${cellSize * 4.3}px;">
       ${m.label}
     </div>`
  ).join('');

  // Stats below heatmap
  statsEl.innerHTML = `
    <div class="hm-stat">
      <span class="hm-stat-val">${d.stats.totalSolves}</span>
      <span class="hm-stat-label">Total solves in last year</span>
    </div>
    <div class="hm-stat">
      <span class="hm-stat-val">${d.stats.totalDays}</span>
      <span class="hm-stat-label">Active days</span>
    </div>
    <div class="hm-stat">
      <span class="hm-stat-val">${d.stats.maxPerDay}</span>
      <span class="hm-stat-label">Best day</span>
    </div>
    <div class="hm-stat">
      <span class="hm-stat-val">${d.stats.longestStreak}</span>
      <span class="hm-stat-label">Longest streak (days)</span>
    </div>
  `;
};

// ============================================================
// SECTION 3: TOPIC ANALYSIS
// ============================================================
const renderTopicAnalysis = (d) => {
  renderWeakTopics(d.weakTopics || []);
  renderTopicCoverage(d.topics  || []);
};

const renderWeakTopics = (weakTopics) => {
  const container = document.getElementById('weakTopicsTable');
  if (!container) return;

  if (weakTopics.length === 0) {
    container.innerHTML = emptyMsg('No topic data yet');
    return;
  }

  container.innerHTML = weakTopics.map(t => {
    const weaknessColor =
      t.weaknessScore >= 60 ? 'weakness-high'   :
      t.weaknessScore >= 30 ? 'weakness-medium' :
                              'weakness-low';

    const weaknessLabel =
      t.weaknessScore >= 60 ? '🔴 Needs Work' :
      t.weaknessScore >= 30 ? '🟡 Improve'    :
                              '🟢 Good';

    return `
      <div class="weak-topic-row">
        <span class="weak-topic-name" title="${esc(t.topic)}">
          ${esc(t.topic)}
        </span>
        <div class="weakness-bar-wrap">
          <div class="weakness-bar ${weaknessColor}"
               style="width:${t.weaknessScore}%"></div>
        </div>
        <span class="weak-topic-score"
              style="color:${t.weaknessScore >= 60
                ? 'var(--color-danger)'
                : t.weaknessScore >= 30
                  ? 'var(--color-warning)'
                  : 'var(--color-success)'}">
          ${t.weaknessScore}
        </span>
        <span class="weak-topic-solved text-muted">
          ${t.solved}/${t.total}
        </span>
        <span class="weak-topic-conf">
          ${t.avgConfidence ? `⭐${t.avgConfidence.toFixed(1)}` : '—'}
        </span>
      </div>
    `;
  }).join('');
};

const renderTopicCoverage = (topics) => {
  const container = document.getElementById('topicCoverageChart');
  const countEl   = document.getElementById('topicCoverageCount');

  if (!topics.length || !container) return;
  if (countEl) {
    countEl.textContent = `${topics.length} topic${topics.length !== 1 ? 's' : ''}`;
  }

  // Replace canvas with scrollable list for better readability
  const parent = container.parentElement;
  parent.innerHTML = '';

  const topTopics = topics.slice(0, 12);
  const maxTotal  = Math.max(...topTopics.map(t => t.total), 1);

  const listEl = document.createElement('div');
  listEl.style.overflowY = 'auto';
  listEl.style.maxHeight = '300px';

  listEl.innerHTML = topTopics.map(t => `
    <div class="topic-coverage-item">
      <span class="topic-cov-name" title="${esc(t.topic)}">
        ${esc(t.topic)}
      </span>
      <div class="topic-cov-bar-wrap">
        <div class="topic-cov-bar"
             style="width:${Math.round((t.total / maxTotal) * 100)}%">
        </div>
      </div>
      <span class="topic-cov-pct">${t.solveRate}%</span>
      <span class="topic-cov-count text-muted">${t.solved}/${t.total}</span>
    </div>
  `).join('');

  parent.appendChild(listEl);
};

// ============================================================
// SECTION 4: TIMELINE CHARTS
// ============================================================
const renderTimeline = (d) => {
  renderMonthlyChart(d.monthly || []);
  renderDifficultyChart(d.monthly || []);
};

// Monthly line chart
const renderMonthlyChart = (monthly) => {
  const canvas = document.getElementById('monthlyChart');
  if (!canvas || !monthly.length) return;

  // Set explicit height
  canvas.style.height = '200px';
  const { ctx, w, h } = ChartUtils.setup(canvas);
  const pad = { top: 20, right: 20, bottom: 40, left: 45 };

  const maxVal = Math.max(...monthly.map(m => m.solved), 1);
  const step   = ChartUtils.niceScale(maxVal);
  const yMax   = Math.ceil(maxVal / step) * step;

  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top  - pad.bottom;

  // Grid lines
  for (let v = 0; v <= yMax; v += step) {
    const y = pad.top + chartH - (v / yMax) * chartH;
    ChartUtils.drawGridLine(ctx, y, w, v);
  }

  if (monthly.length < 2) {
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.font = '13px Inter, sans-serif';
    ctx.fillText('Need more data', w / 2, h / 2);
    return;
  }

  const xStep = chartW / (monthly.length - 1);

  // Draw filled area
  ctx.beginPath();
  monthly.forEach((m, i) => {
    const x = pad.left + i * xStep;
    const y = pad.top + chartH - (m.solved / yMax) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else         ctx.lineTo(x, y);
  });

  // Close path for fill
  const lastX  = pad.left + (monthly.length - 1) * xStep;
  const baseY  = pad.top + chartH;
  ctx.lineTo(lastX, baseY);
  ctx.lineTo(pad.left, baseY);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, pad.top, 0, baseY);
  grad.addColorStop(0, 'rgba(99,102,241,0.3)');
  grad.addColorStop(1, 'rgba(99,102,241,0)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Draw line
  ctx.beginPath();
  monthly.forEach((m, i) => {
    const x = pad.left + i * xStep;
    const y = pad.top + chartH - (m.solved / yMax) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else         ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth   = 2.5;
  ctx.stroke();

  // Draw dots + labels
  monthly.forEach((m, i) => {
    const x = pad.left + i * xStep;
    const y = pad.top + chartH - (m.solved / yMax) * chartH;

    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle   = '#6366f1';
    ctx.fill();
    ctx.strokeStyle = 'white';
    ctx.lineWidth   = 2;
    ctx.stroke();

    // X label
    if (i % Math.ceil(monthly.length / 8) === 0 || i === monthly.length - 1) {
      ctx.fillStyle  = '#94a3b8';
      ctx.font       = '9px Inter, sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText(m.label, x, h - 8);
    }
  });
};

// Stacked difficulty bar chart
const renderDifficultyChart = (monthly) => {
  const canvas = document.getElementById('difficultyChart');
  if (!canvas || !monthly.length) return;

  canvas.style.height = '200px';
  const { ctx, w, h } = ChartUtils.setup(canvas);
  const pad = { top: 20, right: 20, bottom: 40, left: 45 };

  const maxVal = Math.max(...monthly.map(m => m.solved), 1);
  const step   = ChartUtils.niceScale(maxVal);
  const yMax   = Math.ceil(maxVal / step) * step;
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top  - pad.bottom;

  // Grid lines
  for (let v = 0; v <= yMax; v += step) {
    const y = pad.top + chartH - (v / yMax) * chartH;
    ChartUtils.drawGridLine(ctx, y, w, v);
  }

  const barW  = Math.max((chartW / monthly.length) * 0.7, 6);
  const xStep = chartW / monthly.length;

  monthly.forEach((m, i) => {
    const x       = pad.left + i * xStep + (xStep - barW) / 2;
    const total   = m.solved;
    if (total === 0) return;

    let baseY = pad.top + chartH;

    const segs = [
      { val: m.easy,   color: '#22c55e' },
      { val: m.medium, color: '#f59e0b' },
      { val: m.hard,   color: '#ef4444' },
    ];

    segs.forEach(seg => {
      if (!seg.val) return;
      const barH = (seg.val / yMax) * chartH;
      baseY -= barH;
      ChartUtils.roundRect(ctx, x, baseY, barW, barH, 2);
      ctx.fillStyle = seg.color;
      ctx.fill();
    });

    // X label
    if (i % Math.ceil(monthly.length / 8) === 0 || i === monthly.length - 1) {
      ctx.fillStyle  = '#94a3b8';
      ctx.font       = '9px Inter, sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText(m.label, x + barW / 2, h - 8);
    }
  });

  // Legend
  const legendEl = document.getElementById('monthlyLegend');
  if (legendEl) {
    legendEl.innerHTML = [
      { label: 'Easy',   color: '#22c55e' },
      { label: 'Medium', color: '#f59e0b' },
      { label: 'Hard',   color: '#ef4444' },
    ].map(l => `
      <div class="legend-dot-item">
        <div class="legend-dot-circle" style="background:${l.color}"></div>
        ${l.label}
      </div>
    `).join('');
  }
};

// ============================================================
// SECTION 5: TIME STATS
// ============================================================
const renderTimeStats = (d) => {
  renderTimeByDifficulty(d.byDifficulty || []);
  renderTimeDistribution(d.buckets      || []);
  renderImprovementChart(d.improvement  || []);
};

const renderTimeByDifficulty = (data) => {
  const container = document.getElementById('timeByDifficulty');
  if (!container || !data.length) {
    container && (container.innerHTML = emptyMsg('No time data yet'));
    return;
  }

  const maxTime = Math.max(...data.map(d => d.avgTime), 1);

  container.innerHTML = data.map(d => {
    const barW = Math.round((d.avgTime / maxTime) * 100);
    const cls  = `time-diff-bar--${d.difficulty.toLowerCase()}`;
    return `
      <div class="time-diff-row">
        <span class="badge badge-${d.difficulty.toLowerCase()}">${d.difficulty}</span>
        <div class="time-diff-bar-wrap">
          <div class="time-diff-bar ${cls}" style="width:${barW}%"></div>
        </div>
        <span class="time-diff-stat">
          <strong>${d.avgTime}m</strong> avg
        </span>
        <span class="time-diff-stat">${d.minTime}m min</span>
        <span class="time-diff-stat">${d.maxTime}m max</span>
      </div>
    `;
  }).join('');
};

const renderTimeDistribution = (buckets) => {
  const canvas = document.getElementById('timeDistChart');
  if (!canvas || !buckets.length) return;

  canvas.style.height = '200px';
  const { ctx, w, h } = ChartUtils.setup(canvas);
  const pad    = { top: 20, right: 20, bottom: 50, left: 30 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top  - pad.bottom;

  const maxCount = Math.max(...buckets.map(b => b.count), 1);
  const barW     = (chartW / buckets.length) * 0.7;
  const xStep    = chartW / buckets.length;

  const colors = ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444'];

  buckets.forEach((b, i) => {
    const x    = pad.left + i * xStep + (xStep - barW) / 2;
    const barH = Math.max((b.count / maxCount) * chartH, 4);
    const y    = pad.top + chartH - barH;

    ChartUtils.roundRect(ctx, x, y, barW, barH, 4);
    ctx.fillStyle = colors[i] || '#6366f1';
    ctx.fill();

    // Count above bar
    ctx.fillStyle  = '#64748b';
    ctx.font       = 'bold 11px Inter, sans-serif';
    ctx.textAlign  = 'center';
    ctx.fillText(b.count, x + barW / 2, y - 4);

    // Label below
    ctx.fillStyle = '#94a3b8';
    ctx.font      = '9px Inter, sans-serif';

    // Wrap long labels
    const words = b.bucket.split(' ');
    words.forEach((word, wi) => {
      ctx.fillText(word, x + barW / 2, h - 28 + wi * 12);
    });
  });
};

const renderImprovementChart = (improvement) => {
  const canvas = document.getElementById('improvementChart');
  if (!canvas || improvement.length < 2) {
    if (canvas) {
      const { ctx, w, h } = ChartUtils.setup(canvas);
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      ctx.font = '13px Inter, sans-serif';
      ctx.fillText('Need more data', w / 2, h / 2);
    }
    return;
  }

  canvas.style.height = '200px';
  const { ctx, w, h } = ChartUtils.setup(canvas);
  const pad    = { top: 20, right: 20, bottom: 35, left: 45 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top  - pad.bottom;

  const maxTime = Math.max(...improvement.map(d => d.avgTime), 1);
  const step    = ChartUtils.niceScale(maxTime);
  const yMax    = Math.ceil(maxTime / step) * step;

  // Grid lines
  for (let v = 0; v <= yMax; v += step) {
    const y = pad.top + chartH - (v / yMax) * chartH;
    ChartUtils.drawGridLine(ctx, y, w, `${v}m`);
  }

  const xStep = chartW / (improvement.length - 1);

  // Draw line (color changes based on direction — lower is better)
  ctx.beginPath();
  improvement.forEach((d, i) => {
    const x = pad.left + i * xStep;
    const y = pad.top + chartH - (d.avgTime / yMax) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else         ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth   = 2.5;
  ctx.stroke();

  // Trend indicator
  const first = improvement[0].avgTime;
  const last  = improvement[improvement.length - 1].avgTime;
  const improved = last < first;

  // Dots
  improvement.forEach((d, i) => {
    const x = pad.left + i * xStep;
    const y = pad.top + chartH - (d.avgTime / yMax) * chartH;

    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle   = improved ? '#22c55e' : '#f59e0b';
    ctx.fill();
    ctx.strokeStyle = 'white';
    ctx.lineWidth   = 2;
    ctx.stroke();

    // Label
    if (i % Math.ceil(improvement.length / 6) === 0
        || i === improvement.length - 1) {
      ctx.fillStyle  = '#94a3b8';
      ctx.font       = '9px Inter, sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText(d.label, x, h - 5);
    }
  });

  // Trend text
  if (first && last) {
    const pctChange = Math.abs(Math.round(((last - first) / first) * 100));
    const trendText = improved
      ? `↓ ${pctChange}% faster`
      : `↑ ${pctChange}% slower`;
    const trendColor = improved ? '#22c55e' : '#ef4444';

    ctx.fillStyle  = trendColor;
    ctx.font       = 'bold 11px Inter, sans-serif';
    ctx.textAlign  = 'right';
    ctx.fillText(trendText, w - pad.right, pad.top - 5);
  }
};

// ============================================================
// SECTION 6: PLATFORMS
// ============================================================
const renderPlatforms = (d) => {
  const container = document.getElementById('platformTable');
  if (!container) return;

  const platforms = d.platforms || [];
  if (!platforms.length) {
    container.innerHTML = emptyMsg('No platform data yet');
    return;
  }

  const maxTotal = Math.max(...platforms.map(p => p.total), 1);

  container.innerHTML = `
    <div class="platform-table-row platform-table-header">
      <span>Platform</span>
      <span>Total</span>
      <span>Solved</span>
      <span>E / M / H</span>
      <span>Rate</span>
      <span>Avg Time</span>
      <span>Avg Conf</span>
    </div>
    ${platforms.map(p => {
      const eW = p.total ? Math.round((p.easy   / p.total) * 100) : 0;
      const mW = p.total ? Math.round((p.medium / p.total) * 100) : 0;
      const hW = p.total ? Math.round((p.hard   / p.total) * 100) : 0;

      const rateColor =
        p.solveRate >= 70 ? 'var(--color-success)' :
        p.solveRate >= 40 ? 'var(--color-warning)' :
                            'var(--color-danger)';

      return `
        <div class="platform-table-row">
          <span class="platform-name-cell">${esc(p.platform)}</span>
          <span class="platform-total-cell">${p.total}</span>
          <span class="platform-solved-cell">${p.solved}</span>
          <div class="platform-mini-bars">
            <div class="platform-mini-bar-easy"   style="width:${eW}%"></div>
            <div class="platform-mini-bar-medium"  style="width:${mW}%"></div>
            <div class="platform-mini-bar-hard"    style="width:${hW}%"></div>
          </div>
          <span class="platform-rate-cell" style="color:${rateColor}">
            ${p.solveRate}%
          </span>
          <span class="platform-time-cell">
            ${p.avgTime ? `${p.avgTime}m` : '—'}
          </span>
          <span class="platform-conf-cell">
            ${p.avgConfidence ? `${p.avgConfidence.toFixed(1)}/5` : '—'}
          </span>
        </div>
      `;
    }).join('')}
  `;
};

// ============================================================
// UTILITIES
// ============================================================
const esc = (str) => {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
};

const emptyMsg = (msg) => `
  <div style="text-align:center;padding:var(--space-8);
              color:var(--color-text-muted);">
    <div style="font-size:2rem;margin-bottom:var(--space-2);">📊</div>
    <p>${msg}</p>
  </div>
`;

// Redraw charts on window resize
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => loadAllAnalytics(currentMonths), 300);
});