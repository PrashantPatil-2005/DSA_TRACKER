(() => {
  const DEFAULT_TOPICS = ['Arrays', 'Strings', 'Linked List', 'Stack', 'Queue', 'Trees', 'Graphs', 'Dynamic Programming', 'Greedy', 'Hashing', 'Binary Search', 'Recursion'];
  const DEFAULT_PLATFORMS = ['LeetCode', 'Codeforces', 'CodeChef', 'HackerRank', 'AtCoder', 'Other'];
  const DEFAULT_DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
  const DEFAULT_STATUSES = ['Todo', 'Attempted', 'Solved', 'Revising'];
  const PAGE_SIZE = 20;
  const API_BASE_URL = 'http://localhost:5000/api';

  const state = {
    search: '',
    topic: [],
    difficulty: [],
    platform: [],
    status: [],
    dateFrom: '',
    dateTo: '',
    minConfidence: '',
    maxTime: '',
    isStarred: false,
    revisionDue: false,
    hasNotes: false,
    sortBy: 'created_at',
    sortOrder: 'DESC',
    page: 1,
    limit: PAGE_SIZE,
  };

  const ui = {
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    topicGroup: document.getElementById('topicFilterGroup'),
    difficultyGroup: document.getElementById('difficultyFilterGroup'),
    platformGroup: document.getElementById('platformFilterGroup'),
    statusGroup: document.getElementById('statusFilterGroup'),
    dateFrom: document.getElementById('dateFromFilter'),
    dateTo: document.getElementById('dateToFilter'),
    minConfidence: document.getElementById('minConfidenceFilter'),
    maxTime: document.getElementById('maxTimeFilter'),
    starredOnly: document.getElementById('starredOnlyToggle'),
    revisionDue: document.getElementById('revisionDueToggle'),
    hasNotes: document.getElementById('hasNotesToggle'),
    sortBy: document.getElementById('sortByFilter'),
    sortOrderBtn: document.getElementById('sortOrderBtn'),
    activeChips: document.getElementById('activeFilterChips'),
    activeCount: document.getElementById('activeFilterCount'),
    resultSummary: document.getElementById('resultSummary'),
    problemCount: document.getElementById('problemCount'),
    loadingIndicator: document.getElementById('loadingIndicator'),
    emptyState: document.getElementById('emptyState'),
    emptyMessage: document.getElementById('emptyMessage'),
    tableContainer: document.getElementById('tableContainer'),
    tbody: document.getElementById('problemsTableBody'),
    pagination: document.getElementById('pagination'),
    paginationInfo: document.getElementById('paginationInfo'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),
    clearFiltersBtn: document.getElementById('clearFiltersBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    addProblemBtn: document.getElementById('addProblemBtn'),
    emptyAddBtn: document.getElementById('emptyAddBtn'),
    modalOverlay: document.getElementById('modalOverlay'),
    modalTitle: document.getElementById('modalTitle'),
    modalClose: document.getElementById('modalClose'),
    modalCancelBtn: document.getElementById('modalCancelBtn'),
    problemForm: document.getElementById('problemForm'),
    problemId: document.getElementById('problemId'),
    problemTitle: document.getElementById('problemTitle'),
    problemPlatform: document.getElementById('problemPlatform'),
    problemDifficulty: document.getElementById('problemDifficulty'),
    problemTopic: document.getElementById('problemTopic'),
    problemStatus: document.getElementById('problemStatus'),
    problemConfidence: document.getElementById('problemConfidence'),
    problemNotes: document.getElementById('problemNotes'),
    confidenceSelector: document.getElementById('confidenceSelector'),
    deleteOverlay: document.getElementById('deleteOverlay'),
    deleteProblemTitle: document.getElementById('deleteProblemTitle'),
    deleteConfirmBtn: document.getElementById('deleteConfirmBtn'),
    deleteCancelBtn: document.getElementById('deleteCancelBtn'),
    sortHeaders: Array.from(document.querySelectorAll('[data-sort]')),
  };

  const activeDelete = { id: null, title: '' };
  let debounceTimer = null;
  let lastMeta = { topics: [], difficulties: [], platforms: [], statuses: [] };

  const buildHeaders = () => {
    const headers = { 'Content-Type': 'application/json' };
    const token = typeof getToken === 'function' ? getToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  const requestJson = async (endpoint, options = {}) => {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      headers: buildHeaders(),
      ...options,
    });

    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || 'Something went wrong');
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  };

  const decode = (value) => decodeURIComponent(String(value || '').replace(/\+/g, ' '));

  const normalizeList = (value) => {
    if (!value) return [];
    return Array.isArray(value) ? value.filter(Boolean) : String(value).split(',').map((item) => item.trim()).filter(Boolean);
  };

  const escapeHtml = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

  const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const highlightText = (value, term) => {
    const text = escapeHtml(value ?? '');
    const query = String(term || '').trim();
    if (!query) return text;
    const pattern = new RegExp(`(${escapeRegex(escapeHtml(query))})`, 'ig');
    return text.replace(pattern, '<span class="highlight">$1</span>');
  };

  const parseQueryState = () => {
    const params = new URLSearchParams(window.location.search);
    state.search = decode(params.get('search')).trim();
    state.topic = normalizeList(params.get('topic'));
    state.difficulty = normalizeList(params.get('difficulty'));
    state.platform = normalizeList(params.get('platform'));
    state.status = normalizeList(params.get('status'));
    state.dateFrom = params.get('dateFrom') || '';
    state.dateTo = params.get('dateTo') || '';
    state.minConfidence = params.get('minConfidence') || '';
    state.maxTime = params.get('maxTime') || '';
    state.isStarred = params.get('isStarred') === 'true';
    state.revisionDue = params.get('revisionDue') === 'true';
    state.hasNotes = params.get('hasNotes') === 'true';
    state.sortBy = params.get('sortBy') || 'created_at';
    state.sortOrder = (params.get('sortOrder') || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    state.page = Math.max(parseInt(params.get('page') || '1', 10) || 1, 1);
    state.limit = Math.min(Math.max(parseInt(params.get('limit') || String(PAGE_SIZE), 10) || PAGE_SIZE, 1), 100);
  };

  const syncControls = () => {
    ui.searchInput.value = state.search;
    ui.dateFrom.value = state.dateFrom;
    ui.dateTo.value = state.dateTo;
    ui.minConfidence.value = state.minConfidence;
    ui.maxTime.value = state.maxTime;
    ui.starredOnly.checked = state.isStarred;
    ui.revisionDue.checked = state.revisionDue;
    ui.hasNotes.checked = state.hasNotes;
    ui.sortBy.value = state.sortBy;
    ui.sortOrderBtn.textContent = state.sortOrder === 'ASC' ? 'Asc' : 'Desc';
  };

  const setParam = (params, key, value) => {
    if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
      params.delete(key);
      return;
    }
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  };

  const buildQueryParams = () => {
    const params = new URLSearchParams();
    setParam(params, 'search', state.search);
    setParam(params, 'topic', state.topic);
    setParam(params, 'difficulty', state.difficulty);
    setParam(params, 'platform', state.platform);
    setParam(params, 'status', state.status);
    setParam(params, 'dateFrom', state.dateFrom);
    setParam(params, 'dateTo', state.dateTo);
    setParam(params, 'minConfidence', state.minConfidence);
    setParam(params, 'maxTime', state.maxTime);
    if (state.isStarred) params.set('isStarred', 'true');
    if (state.revisionDue) params.set('revisionDue', 'true');
    if (state.hasNotes) params.set('hasNotes', 'true');
    setParam(params, 'sortBy', state.sortBy);
    setParam(params, 'sortOrder', state.sortOrder);
    setParam(params, 'page', state.page);
    setParam(params, 'limit', state.limit);
    return params;
  };

  const syncUrl = (replace = true) => {
    const query = buildQueryParams().toString();
    const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    if (replace) {
      window.history.replaceState({ ...state }, '', nextUrl);
    } else {
      window.history.pushState({ ...state }, '', nextUrl);
    }
  };

  const activeCount = () => [
    state.search,
    state.topic.length,
    state.difficulty.length,
    state.platform.length,
    state.status.length,
    state.dateFrom,
    state.dateTo,
    state.minConfidence,
    state.maxTime,
    state.isStarred,
    state.revisionDue,
    state.hasNotes,
  ].filter((value) => value && value !== 0).length;

  const clearGroup = (group) => {
    state[group] = Array.isArray(state[group]) ? [] : '';
  };

  const chipLabelMap = {
    isStarred: 'Starred only',
    revisionDue: 'Revision due',
    hasNotes: 'Has notes',
  };

  const renderActiveChips = () => {
    const chips = [];

    if (state.search) chips.push(['search', `Search: ${state.search}`]);
    state.topic.forEach((item) => chips.push(['topic', `Topic: ${item}`]));
    state.difficulty.forEach((item) => chips.push(['difficulty', `Difficulty: ${item}`]));
    state.platform.forEach((item) => chips.push(['platform', `Platform: ${item}`]));
    state.status.forEach((item) => chips.push(['status', `Status: ${item}`]));
    if (state.dateFrom) chips.push(['dateFrom', `From: ${state.dateFrom}`]);
    if (state.dateTo) chips.push(['dateTo', `To: ${state.dateTo}`]);
    if (state.minConfidence) chips.push(['minConfidence', `Confidence: ${state.minConfidence}+`]);
    if (state.maxTime) chips.push(['maxTime', `Time: ${state.maxTime}m`]);
    Object.entries(chipLabelMap).forEach(([key, label]) => {
      if (state[key]) chips.push([key, label]);
    });

    ui.activeChips.innerHTML = chips.length
      ? chips.map(([key, label]) => `<span class="active-chip">${escapeHtml(label)}<button type="button" data-chip="${key}">×</button></span>`).join('')
      : '<span class="filter-count">No active filters</span>';

    ui.activeCount.textContent = `${chips.length} active filter${chips.length === 1 ? '' : 's'}`;
  };

  const renderChipGroup = (groupEl, values, activeValues, key) => {
    const buttons = values.map((item) => {
      const count = lastMeta[key === 'topic' ? 'topics' : key === 'difficulty' ? 'difficulties' : key === 'platform' ? 'platforms' : 'statuses']
        .find((entry) => String(entry[key] ?? '') === item)?.count ?? 0;
      const active = activeValues.includes(item) ? 'is-active' : '';
      return `<button type="button" class="multi-chip ${active}" data-filter-group="${key}" data-value="${escapeHtml(item)}"><span>${escapeHtml(item)}</span><span class="chip-count">${count}</span></button>`;
    });
    groupEl.innerHTML = buttons.join('');
  };

  const renderFilterGroups = (meta) => {
    lastMeta = meta;
    const topics = Array.from(new Set([...DEFAULT_TOPICS, ...(meta.topics || []).map((item) => item.topic).filter(Boolean)]));
    const difficulties = Array.from(new Set([...DEFAULT_DIFFICULTIES, ...(meta.difficulties || []).map((item) => item.difficulty).filter(Boolean)]));
    const platforms = Array.from(new Set([...DEFAULT_PLATFORMS, ...(meta.platforms || []).map((item) => item.platform).filter(Boolean)]));
    const statuses = Array.from(new Set([...DEFAULT_STATUSES, ...(meta.statuses || []).map((item) => item.status).filter(Boolean)]));

    renderChipGroup(ui.topicGroup, topics, state.topic, 'topic');
    renderChipGroup(ui.difficultyGroup, difficulties, state.difficulty, 'difficulty');
    renderChipGroup(ui.platformGroup, platforms, state.platform, 'platform');
    renderChipGroup(ui.statusGroup, statuses, state.status, 'status');
  };

  const badgeClassForDifficulty = (difficulty) => String(difficulty || '').toLowerCase();
  const badgeClassForStatus = (status) => String(status || '').toLowerCase();

  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const isDue = (value) => {
    if (!value) return false;
    const date = new Date(`${value}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date <= today;
  };

  const rowHtml = (question) => {
    const title = highlightText(question.title, state.search);
    const subtopic = question.subtopic ? highlightText(question.subtopic, state.search) : '';
    const topic = highlightText(question.topic || '—', state.search);
    const notesPreview = question.notes ? question.notes.slice(0, 110) : '';
    const statusClass = badgeClassForStatus(question.status);
    const difficultyClass = badgeClassForDifficulty(question.difficulty);
    const due = question.next_revision_date;

    return `
      <tr data-id="${question.id}">
        <td>
          <button type="button" class="icon-btn ${question.is_starred ? 'is-starred' : ''}" data-action="star" aria-label="Toggle star">${question.is_starred ? '★' : '☆'}</button>
        </td>
        <td>
          <div class="problem-title">${title}</div>
          ${subtopic ? `<div class="problem-subtitle">${subtopic}</div>` : ''}
          ${notesPreview ? `<div class="problem-subtitle">${highlightText(notesPreview, state.search)}${question.notes.length > 110 ? '…' : ''}</div>` : ''}
        </td>
        <td><span class="tag">${topic}</span></td>
        <td><span class="difficulty-pill ${difficultyClass}">${escapeHtml(question.difficulty || '—')}</span></td>
        <td><span class="platform-pill">${escapeHtml(question.platform || '—')}</span></td>
        <td><span class="status-pill ${statusClass}">${escapeHtml(question.status || '—')}</span></td>
        <td><span class="time-pill ${question.time_taken_minutes && question.time_taken_minutes > 60 ? 'overdue' : ''}">${question.time_taken_minutes ? `${question.time_taken_minutes}m` : '—'}</span></td>
        <td><span class="date-pill">${formatDate(question.date_solved)}</span></td>
        <td><span class="date-pill ${isDue(due) ? 'overdue' : ''}">${formatDate(due)}</span></td>
        <td>
          <div class="row-actions">
            <button type="button" class="btn btn-outline btn-sm" data-action="status" data-status="Solved">Solved</button>
            <button type="button" class="btn btn-outline btn-sm" data-action="status" data-status="Revising">Revise</button>
            <button type="button" class="btn btn-outline btn-sm" data-action="edit">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="delete">Delete</button>
          </div>
        </td>
      </tr>`;
  };

  const updateSummary = (pagination, total) => {
    const start = total === 0 ? 0 : ((pagination.page - 1) * pagination.limit) + 1;
    const end = total === 0 ? 0 : Math.min(start + pagination.limit - 1, total);
    const filters = activeCount();
    const message = total
      ? `Showing ${start}-${end} of ${total} problem${total === 1 ? '' : 's'}${filters ? ` · ${filters} filter${filters === 1 ? '' : 's'} active` : ''}`
      : `No results${filters ? ' for the current filters' : ''}`;

    ui.resultSummary.textContent = message;
    ui.problemCount.textContent = `${total} problem${total === 1 ? '' : 's'} in your tracker`;
    ui.paginationInfo.textContent = `Page ${pagination.page} of ${pagination.totalPages || 1}`;
    ui.pagination.style.display = pagination.total > 0 ? 'flex' : 'none';
  };

  const setLoading = (isLoading) => {
    ui.loadingIndicator.style.display = isLoading ? 'block' : 'none';
    if (isLoading) {
      ui.tableContainer.style.display = 'none';
      ui.emptyState.style.display = 'none';
      ui.pagination.style.display = 'none';
    }
  };

  const renderQuestions = (questions, pagination, meta) => {
    renderFilterGroups(meta);
    renderActiveChips();
    updateSummary(pagination, pagination.total);

    if (!questions.length) {
      ui.emptyMessage.textContent = activeCount()
        ? 'No questions match the active filters. Try clearing one or two filters.'
        : 'You have not added any problems yet.';
      ui.emptyState.style.display = 'block';
      ui.tableContainer.style.display = 'none';
      return;
    }

    ui.tbody.innerHTML = questions.map(rowHtml).join('');
    ui.emptyState.style.display = 'none';
    ui.tableContainer.style.display = 'block';
  };

  const collectPayload = () => ({
    title: ui.problemTitle.value.trim(),
    platform: ui.problemPlatform.value,
    difficulty: ui.problemDifficulty.value,
    topic: ui.problemTopic.value,
    status: ui.problemStatus.value,
    confidence_level: ui.problemConfidence.value ? Number(ui.problemConfidence.value) : null,
    notes: ui.problemNotes.value.trim() || null,
  });

  const openModal = (mode, question = null) => {
    ui.problemForm.reset();
    ui.problemId.value = '';
    ui.problemConfidence.value = '';
    Array.from(ui.confidenceSelector.querySelectorAll('.confidence-btn')).forEach((btn) => btn.classList.remove('is-active'));
    if (mode === 'edit' && question) {
      ui.modalTitle.textContent = 'Edit Problem';
      ui.problemId.value = question.id;
      ui.problemTitle.value = question.title || '';
      ui.problemPlatform.value = question.platform || '';
      ui.problemDifficulty.value = question.difficulty || '';
      ui.problemTopic.value = question.topic || '';
      ui.problemStatus.value = question.status || 'Todo';
      ui.problemConfidence.value = question.confidence_level ?? '';
      ui.problemNotes.value = question.notes || '';
      const activeBtn = ui.confidenceSelector.querySelector(`[data-value="${question.confidence_level}"]`);
      if (activeBtn) activeBtn.classList.add('is-active');
    } else {
      ui.modalTitle.textContent = 'Add New Problem';
      ui.problemStatus.value = 'Todo';
    }
    ui.modalOverlay.style.display = 'flex';
  };

  const closeModal = () => {
    ui.modalOverlay.style.display = 'none';
  };

  const openDelete = (id, title) => {
    activeDelete.id = id;
    activeDelete.title = title;
    ui.deleteProblemTitle.textContent = `Delete “${title}” permanently?`;
    ui.deleteOverlay.style.display = 'flex';
  };

  const closeDelete = () => {
    activeDelete.id = null;
    activeDelete.title = '';
    ui.deleteOverlay.style.display = 'none';
  };

  const setFilterArray = (group, value) => {
    const current = new Set(state[group]);
    if (current.has(value)) current.delete(value); else current.add(value);
    state[group] = Array.from(current);
    state.page = 1;
  };

  const applyFilterChange = (replace = true) => {
    syncUrl(replace);
    loadQuestions();
  };

  const buildQuery = () => buildQueryParams().toString();

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const data = await requestJson(`/questions?${buildQuery()}`);
      const payload = data.data || data;
      const questions = payload.questions || [];
      const pagination = payload.pagination || { page: state.page, limit: state.limit, total: 0, totalPages: 1 };
      const meta = payload.filterMeta || lastMeta;
      renderQuestions(questions, pagination, meta);
    } catch (error) {
      ui.emptyMessage.textContent = error.message || 'Unable to load questions.';
      ui.emptyState.style.display = 'block';
      ui.tableContainer.style.display = 'none';
      ui.pagination.style.display = 'none';
      ui.resultSummary.textContent = 'Unable to load results';
      ui.problemCount.textContent = 'Load failed';
    } finally {
      setLoading(false);
    }
  };

  const refreshAndResetPage = () => {
    state.page = 1;
    applyFilterChange(true);
  };

  const resetFilters = () => {
    state.search = '';
    state.topic = [];
    state.difficulty = [];
    state.platform = [];
    state.status = [];
    state.dateFrom = '';
    state.dateTo = '';
    state.minConfidence = '';
    state.maxTime = '';
    state.isStarred = false;
    state.revisionDue = false;
    state.hasNotes = false;
    state.sortBy = 'created_at';
    state.sortOrder = 'DESC';
    state.page = 1;
    syncControls();
    applyFilterChange(true);
  };

  const fetchQuestionForEdit = async (questionId) => {
    const response = await requestJson(`/questions/${questionId}`);
    return response.data || response;
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    const payload = collectPayload();
    const questionId = ui.problemId.value;

    try {
      if (questionId) {
        await requestJson(`/questions/${questionId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await requestJson('/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      closeModal();
      await loadQuestions();
    } catch (error) {
      alert(error.message || 'Unable to save the problem.');
    }
  };

  const deleteQuestion = async () => {
    if (!activeDelete.id) return;
    await requestJson(`/questions/${activeDelete.id}`, { method: 'DELETE' });
    closeDelete();
    await loadQuestions();
  };

  const exportCsv = async () => {
    const baseParams = new URLSearchParams(buildQueryParams());
    baseParams.set('limit', '100');
    baseParams.set('page', '1');
    const firstResponse = await requestJson(`/questions?${baseParams.toString()}`);
    const firstData = firstResponse.data || firstResponse;
    const totalPages = firstData.pagination?.totalPages || 1;
    const allQuestions = [...(firstData.questions || [])];

    for (let page = 2; page <= totalPages; page += 1) {
      baseParams.set('page', String(page));
      const response = await requestJson(`/questions?${baseParams.toString()}`);
      const pageData = response.data || response;
      allQuestions.push(...(pageData.questions || []));
    }

    const headers = ['Title', 'Platform', 'Difficulty', 'Topic', 'Status', 'Confidence', 'Time Taken', 'Date Solved', 'Notes'];
    const csv = [headers.join(',')]
      .concat(allQuestions.map((question) => [
        question.title,
        question.platform,
        question.difficulty,
        question.topic,
        question.status,
        question.confidence_level ?? '',
        question.time_taken_minutes ?? '',
        question.date_solved ?? '',
        String(question.notes || '').replaceAll('"', '""'),
      ].map((cell) => `"${String(cell ?? '')}"`).join(',')))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dsa-tracker-export.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const attachEventHandlers = () => {
    ui.searchInput.addEventListener('input', () => {
      state.search = ui.searchInput.value.trim();
      state.page = 1;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => applyFilterChange(true), 250);
    });

    ui.clearSearchBtn.addEventListener('click', () => {
      state.search = '';
      state.page = 1;
      syncControls();
      applyFilterChange(true);
      ui.searchInput.focus();
    });

    ['dateFrom', 'dateTo', 'minConfidence', 'maxTime'].forEach((key) => {
      const element = ui[key];
      element.addEventListener('change', () => {
        state[key] = element.value;
        refreshAndResetPage();
      });
    });

    ['starredOnly', 'revisionDue', 'hasNotes'].forEach((key) => {
      ui[key].addEventListener('change', () => {
        state[key] = ui[key].checked;
        refreshAndResetPage();
      });
    });

    ui.sortBy.addEventListener('change', () => {
      state.sortBy = ui.sortBy.value;
      state.page = 1;
      applyFilterChange(true);
    });

    ui.sortOrderBtn.addEventListener('click', () => {
      state.sortOrder = state.sortOrder === 'ASC' ? 'DESC' : 'ASC';
      ui.sortOrderBtn.textContent = state.sortOrder === 'ASC' ? 'Asc' : 'Desc';
      state.page = 1;
      applyFilterChange(true);
    });

    [ui.topicGroup, ui.difficultyGroup, ui.platformGroup, ui.statusGroup].forEach((groupEl) => {
      groupEl.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-filter-group]');
        if (!button) return;
        const group = button.dataset.filterGroup;
        const value = button.dataset.value;
        setFilterArray(group, value);
        applyFilterChange(true);
      });
    });

    ui.activeChips.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-chip]');
      if (!button) return;
      const chip = button.dataset.chip;
      if (chip === 'search') state.search = '';
      else if (['topic', 'difficulty', 'platform', 'status'].includes(chip)) state[chip] = [];
      else if (['dateFrom', 'dateTo', 'minConfidence', 'maxTime'].includes(chip)) state[chip] = '';
      else if (['isStarred', 'revisionDue', 'hasNotes'].includes(chip)) state[chip] = false;
      state.page = 1;
      syncControls();
      applyFilterChange(true);
    });

    document.querySelectorAll('[data-clear-group]').forEach((button) => {
      button.addEventListener('click', () => {
        clearGroup(button.dataset.clearGroup);
        state.page = 1;
        applyFilterChange(true);
      });
    });

    ui.clearFiltersBtn.addEventListener('click', resetFilters);
    ui.exportCsvBtn.addEventListener('click', () => exportCsv().catch((error) => alert(error.message || 'Unable to export CSV.')));
    ui.addProblemBtn.addEventListener('click', () => openModal('add'));
    ui.emptyAddBtn.addEventListener('click', () => openModal('add'));
    ui.modalClose.addEventListener('click', closeModal);
    ui.modalCancelBtn.addEventListener('click', closeModal);
    ui.deleteCancelBtn.addEventListener('click', closeDelete);
    ui.deleteConfirmBtn.addEventListener('click', () => deleteQuestion().catch((error) => alert(error.message || 'Unable to delete problem.')));
    ui.problemForm.addEventListener('submit', handleFormSubmit);
    ui.confidenceSelector.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-value]');
      if (!button) return;
      Array.from(ui.confidenceSelector.querySelectorAll('.confidence-btn')).forEach((item) => item.classList.remove('is-active'));
      button.classList.add('is-active');
      ui.problemConfidence.value = button.dataset.value;
    });

    ui.sortHeaders.forEach((header) => {
      header.addEventListener('click', () => {
        state.sortBy = header.dataset.sort;
        state.sortOrder = state.sortOrder === 'ASC' ? 'DESC' : 'ASC';
        syncControls();
        applyFilterChange(true);
      });
    });

    ui.prevPageBtn.addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        applyFilterChange(false);
      }
    });

    ui.nextPageBtn.addEventListener('click', () => {
      state.page += 1;
      applyFilterChange(false);
    });

    ui.tbody.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;

      const row = event.target.closest('tr[data-id]');
      if (!row) return;

      const questionId = row.dataset.id;
      const action = button.dataset.action;

      if (action === 'edit') {
        const question = await fetchQuestionForEdit(questionId);
        openModal('edit', question);
        return;
      }

      if (action === 'delete') {
        const question = await fetchQuestionForEdit(questionId);
        openDelete(questionId, question.title || 'this problem');
        return;
      }

      if (action === 'star') {
        await requestJson(`/questions/${questionId}/star`, { method: 'PATCH' });
        await loadQuestions();
        return;
      }

      if (action === 'status') {
        await requestJson(`/questions/${questionId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: button.dataset.status }),
        });
        await loadQuestions();
      }
    });

    window.addEventListener('popstate', () => {
      parseQueryState();
      syncControls();
      loadQuestions();
    });

    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        ui.searchInput.focus();
        ui.searchInput.select();
      }

      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        ui.topicGroup.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      if (event.key === 'Escape') {
        if (ui.modalOverlay.style.display !== 'none') {
          closeModal();
          return;
        }
        if (ui.deleteOverlay.style.display !== 'none') {
          closeDelete();
          return;
        }
        if (state.search) {
          state.search = '';
          syncControls();
          applyFilterChange(true);
        }
      }
    });
  };

  const initializeAuth = () => {
    if (typeof initDashboardAuth === 'function') initDashboardAuth();
    if (typeof checkAlreadyLoggedIn === 'function') checkAlreadyLoggedIn();
  };

  const init = () => {
    initializeAuth();
    parseQueryState();
    syncControls();
    attachEventHandlers();
    syncUrl(true);
    loadQuestions();

    Shortcuts.register('n',      'Add new problem', () => openModal('add'));
    Shortcuts.register('/',      'Focus search',    () => ui.searchInput?.focus());
    Shortcuts.register('escape', 'Close modal',     closeModal);
    Shortcuts.register('ctrl+e', 'Export CSV',      exportCsv);
    Shortcuts.init();
  };

  document.addEventListener('DOMContentLoaded', init);
})();
