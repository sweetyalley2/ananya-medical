(function () {
  'use strict';

  var Store = window.MedicineStore;
  if (!Store) {
    return;
  }

  var THEME_STORAGE_KEY = 'ananya_medicine_notepad_theme_v1';

  var DOT_CLASS_BY_STATUS = {
    'Out of Stock': 'section-dot-out',
    'Order Placed': 'section-dot-placed',
    'Order Received': 'section-dot-received'
  };

  var state = {
    entries: Store.loadEntries(),
    activeFilter: 'all',
    activeView: 'dashboard',
    searchQuery: '',
    editingId: null,
    deletingId: null,
    lastFocused: null
  };

  var els = {
    brandLink: document.getElementById('brand-link'),
    viewButtons: document.querySelectorAll('[data-view]'),
    mobileMenuBtn: document.getElementById('mobile-menu-btn'),
    mobileNavDrawer: document.getElementById('mobile-nav-drawer'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeToggleLabel: document.getElementById('theme-toggle-label'),

    heroSection: document.getElementById('hero-section'),
    heroAddBtn: document.getElementById('hero-add-btn'),
    heroRecordsBtn: document.getElementById('hero-records-btn'),
    globeCanvas: document.getElementById('particle-globe'),
    recordsWorkspace: document.getElementById('records-workspace'),

    navButtons: document.querySelectorAll('.nav-item[data-filter]'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    openAddBtn: document.getElementById('open-add-btn'),
    storageWarning: document.getElementById('storage-warning'),
    srStatus: document.getElementById('sr-status'),
    sectionsContainer: document.getElementById('sections-container'),

    entryModal: document.getElementById('entry-modal'),
    entryModalTitle: document.getElementById('entry-modal-title'),
    entryCloseBtn: document.getElementById('entry-close-btn'),
    entryCancelBtn: document.getElementById('entry-cancel-btn'),
    entryForm: document.getElementById('entry-form'),
    nameInput: document.getElementById('medicine-name-input'),
    nameError: document.getElementById('medicine-name-error'),
    statusSelect: document.getElementById('medicine-status-select'),
    notesInput: document.getElementById('medicine-notes-input'),
    entrySaveBtn: document.getElementById('entry-save-btn'),

    deleteModal: document.getElementById('delete-modal'),
    deleteCloseBtn: document.getElementById('delete-close-btn'),
    deleteCancelBtn: document.getElementById('delete-cancel-btn'),
    deleteConfirmBtn: document.getElementById('delete-confirm-btn'),
    deleteModalMessage: document.getElementById('delete-modal-message')
  };

  var globeController = window.ParticleGlobe
    ? window.ParticleGlobe.init(els.globeCanvas)
    : null;

  function announce(message) {
    if (els.srStatus) {
      els.srStatus.textContent = message;
    }
  }

  function getCurrentTheme() {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  }

  function applyTheme(theme, persist) {
    var nextTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nextTheme;

    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch (_) {}
    }

    var isLight = nextTheme === 'light';
    if (els.themeToggleBtn) {
      els.themeToggleBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
      els.themeToggleBtn.setAttribute(
        'aria-label',
        isLight ? 'Switch to Night Mode' : 'Switch to Day Mode'
      );
    }
    if (els.themeToggleLabel) {
      els.themeToggleLabel.textContent = isLight ? 'Night Mode' : 'Day Mode';
    }
    if (globeController && typeof globeController.redraw === 'function') {
      globeController.redraw();
    }
  }

  function toggleTheme() {
    var nextTheme = getCurrentTheme() === 'light' ? 'dark' : 'light';
    applyTheme(nextTheme, true);
    announce('Switched to ' + (nextTheme === 'light' ? 'Day Mode' : 'Night Mode'));
  }

  function setMobileMenuOpen(isOpen) {
    if (!els.mobileMenuBtn || !els.mobileNavDrawer) {
      return;
    }
    els.mobileMenuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    els.mobileNavDrawer.hidden = !isOpen;
  }

  function setActiveView(view) {
    var nextView = view === 'records' ? 'records' : 'dashboard';
    state.activeView = nextView;

    for (var i = 0; i < els.viewButtons.length; i++) {
      var btn = els.viewButtons[i];
      var isMatch = btn.dataset.view === nextView;
      btn.classList.toggle('is-active', isMatch);
      if (isMatch) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }

    if (els.heroSection) {
      els.heroSection.hidden = nextView !== 'dashboard';
    }

    setMobileMenuOpen(false);

    if (nextView === 'dashboard' && globeController) {
      globeController.resize();
      globeController.resume();
    }
  }

  function persistEntries(nextEntries) {
    state.entries = nextEntries;
    var result = Store.saveEntries(state.entries);
    if (!result.ok) {
      els.storageWarning.textContent = result.error;
      els.storageWarning.hidden = false;
    } else {
      els.storageWarning.textContent = '';
      els.storageWarning.hidden = true;
    }
  }

  function createSvgIcon(type) {
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    if (type === 'edit') {
      var p1 = document.createElementNS(svgNS, 'path');
      p1.setAttribute('d', 'M12 20h9');
      var p2 = document.createElementNS(svgNS, 'path');
      p2.setAttribute('d', 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z');
      svg.appendChild(p1);
      svg.appendChild(p2);
    } else if (type === 'delete') {
      var poly = document.createElementNS(svgNS, 'polyline');
      poly.setAttribute('points', '3 6 5 6 21 6');
      var path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6');
      var p3 = document.createElementNS(svgNS, 'path');
      p3.setAttribute('d', 'M10 11v6');
      var p4 = document.createElementNS(svgNS, 'path');
      p4.setAttribute('d', 'M14 11v6');
      var p5 = document.createElementNS(svgNS, 'path');
      p5.setAttribute('d', 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2');
      svg.appendChild(poly);
      svg.appendChild(path);
      svg.appendChild(p3);
      svg.appendChild(p4);
      svg.appendChild(p5);
    }

    return svg;
  }

  function createMedicineCard(entry) {
    var li = document.createElement('li');
    li.className = 'medicine-card';
    li.dataset.id = entry.id;
    li.dataset.status = entry.status;

    var infoDiv = document.createElement('div');
    infoDiv.className = 'medicine-info';

    var titleRow = document.createElement('div');
    titleRow.className = 'medicine-title-row';

    var nameEl = document.createElement('p');
    nameEl.className = 'medicine-name';
    nameEl.textContent = entry.name;

    var badge = document.createElement('span');
    badge.className = 'status-badge';
    badge.dataset.status = entry.status;
    var badgeDot = document.createElement('span');
    badgeDot.className = 'status-badge-dot';
    badgeDot.setAttribute('aria-hidden', 'true');
    var badgeText = document.createElement('span');
    badgeText.textContent = entry.status;
    badge.appendChild(badgeDot);
    badge.appendChild(badgeText);

    titleRow.appendChild(nameEl);
    titleRow.appendChild(badge);
    infoDiv.appendChild(titleRow);

    if (entry.notes) {
      var notesEl = document.createElement('p');
      notesEl.className = 'medicine-notes';
      notesEl.textContent = entry.notes;
      infoDiv.appendChild(notesEl);
    }

    var actionsDiv = document.createElement('div');
    actionsDiv.className = 'medicine-actions';

    var statusSelect = document.createElement('select');
    statusSelect.className = 'status-select';
    statusSelect.dataset.status = entry.status;
    statusSelect.dataset.entryId = entry.id;
    statusSelect.setAttribute('aria-label', 'Status for ' + entry.name);

    for (var i = 0; i < Store.STATUSES.length; i++) {
      var statusValue = Store.STATUSES[i];
      var option = document.createElement('option');
      option.value = statusValue;
      option.textContent = statusValue;
      if (statusValue === entry.status) {
        option.selected = true;
      }
      statusSelect.appendChild(option);
    }

    var editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'action-btn action-btn-edit';
    editBtn.dataset.action = 'edit';
    editBtn.dataset.entryId = entry.id;
    editBtn.setAttribute('aria-label', 'Edit ' + entry.name);
    editBtn.appendChild(createSvgIcon('edit'));
    var editLabel = document.createElement('span');
    editLabel.textContent = 'Edit';
    editBtn.appendChild(editLabel);

    var deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'action-btn action-btn-delete';
    deleteBtn.dataset.action = 'delete';
    deleteBtn.dataset.entryId = entry.id;
    deleteBtn.setAttribute('aria-label', 'Delete ' + entry.name);
    deleteBtn.appendChild(createSvgIcon('delete'));
    var deleteLabel = document.createElement('span');
    deleteLabel.textContent = 'Delete';
    deleteBtn.appendChild(deleteLabel);

    actionsDiv.appendChild(statusSelect);
    actionsDiv.appendChild(editBtn);
    actionsDiv.appendChild(deleteBtn);

    li.appendChild(infoDiv);
    li.appendChild(actionsDiv);
    return li;
  }

  function createEmptyCard(title, description, options) {
    var opts = options || {};
    var box = document.createElement('div');
    box.className = 'empty-state';

    var heading = document.createElement('p');
    heading.className = 'empty-state-title';
    heading.textContent = title;
    box.appendChild(heading);

    if (description) {
      var desc = document.createElement('p');
      desc.className = 'empty-state-text';
      desc.textContent = description;
      box.appendChild(desc);
    }

    if (opts.showAdd || opts.showClearSearch || opts.showAllSections) {
      var actions = document.createElement('div');
      actions.className = 'empty-state-actions';

      if (opts.showAdd) {
        var addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn btn-primary btn-sm';
        addBtn.textContent = 'Add Medicine';
        addBtn.addEventListener('click', function () {
          openAddModal(addBtn);
        });
        actions.appendChild(addBtn);
      }

      if (opts.showClearSearch) {
        var clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'btn btn-secondary btn-sm';
        clearBtn.textContent = 'Clear search';
        clearBtn.addEventListener('click', clearSearch);
        actions.appendChild(clearBtn);
      }

      if (opts.showAllSections) {
        var allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'btn btn-secondary btn-sm';
        allBtn.textContent = 'View All Sections';
        allBtn.addEventListener('click', function () {
          setActiveFilter('all');
        });
        actions.appendChild(allBtn);
      }

      box.appendChild(actions);
    }

    return box;
  }

  function buildSectionElement(status, items, showEmptyBox) {
    var section = document.createElement('section');
    section.className = 'status-section';
    section.setAttribute('aria-label', status);

    var header = document.createElement('div');
    header.className = 'section-header';

    var dot = document.createElement('span');
    dot.className = 'section-dot ' + (DOT_CLASS_BY_STATUS[status] || '');
    dot.setAttribute('aria-hidden', 'true');

    var title = document.createElement('h3');
    title.className = 'section-title';
    title.textContent = status;

    header.appendChild(dot);
    header.appendChild(title);
    section.appendChild(header);

    if (items.length > 0) {
      var list = document.createElement('ul');
      list.className = 'medicine-list';
      for (var i = 0; i < items.length; i++) {
        list.appendChild(createMedicineCard(items[i]));
      }
      section.appendChild(list);
    } else if (showEmptyBox) {
      var emptyMsg = document.createElement('div');
      emptyMsg.className = 'section-empty';
      emptyMsg.textContent = 'No medicines marked as ' + status + '.';
      section.appendChild(emptyMsg);
    }

    return section;
  }

  function renderNav() {
    for (var i = 0; i < els.navButtons.length; i++) {
      var btn = els.navButtons[i];
      var isActive = btn.dataset.filter === state.activeFilter;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }

  function renderSections() {
    var container = els.sectionsContainer;
    container.textContent = '';

    var trimmedQuery = state.searchQuery.trim();
    var hasSearch = trimmedQuery.length > 0;
    var filtered = Store.filterEntries(state.entries, {
      query: state.searchQuery,
      statusFilter: state.activeFilter
    });

    if (hasSearch && filtered.length === 0) {
      if (state.activeFilter === 'all') {
        container.appendChild(
          createEmptyCard(
            'No matching medicines',
            'No medicine names match "' + trimmedQuery + '".',
            { showClearSearch: true }
          )
        );
      } else {
        container.appendChild(
          buildSectionElement(state.activeFilter, [], false)
        );
        container.appendChild(
          createEmptyCard(
            'No matching medicines in ' + state.activeFilter,
            'No medicine names match "' + trimmedQuery + '" in this section.',
            { showClearSearch: true, showAllSections: true }
          )
        );
      }
      return;
    }

    if (!hasSearch && state.entries.length === 0 && state.activeFilter === 'all') {
      container.appendChild(
        createEmptyCard(
          'Your medicine notepad is empty',
          'Add out-of-stock medicines and keep track of orders placed or received.',
          { showAdd: true }
        )
      );
    }

    var grouped = Store.groupEntriesByStatus(filtered);
    var statusesToShow = state.activeFilter === 'all'
      ? Store.STATUSES
      : [state.activeFilter];

    for (var i = 0; i < statusesToShow.length; i++) {
      var status = statusesToShow[i];
      var items = grouped[status] || [];

      if (hasSearch && state.activeFilter === 'all' && items.length === 0) {
        continue;
      }

      container.appendChild(buildSectionElement(status, items, true));
    }
  }

  function render() {
    renderNav();
    renderSections();
    els.clearSearchBtn.hidden = state.searchQuery.length === 0;
  }

  function setActiveFilter(filter) {
    state.activeFilter = filter === 'all' ? 'all' : Store.normalizeStatus(filter);
    render();
  }

  function clearSearch() {
    state.searchQuery = '';
    els.searchInput.value = '';
    render();
    els.searchInput.focus();
  }

  function clearNameError() {
    els.nameError.textContent = '';
    els.nameError.hidden = true;
    els.nameInput.removeAttribute('aria-invalid');
  }

  function showNameError(message) {
    els.nameError.textContent = message;
    els.nameError.hidden = false;
    els.nameInput.setAttribute('aria-invalid', 'true');
  }

  function openAddModal(triggerEl) {
    state.editingId = null;
    state.lastFocused = triggerEl || document.activeElement;

    els.entryModalTitle.textContent = 'Add Medicine';
    els.entrySaveBtn.textContent = 'Save Medicine';
    els.nameInput.value = '';
    els.statusSelect.value = Store.DEFAULT_STATUS;
    els.notesInput.value = '';
    clearNameError();

    els.entryModal.hidden = false;
    els.nameInput.focus();
  }

  function openEditModal(id, triggerEl) {
    var target = findEntryById(id);
    if (!target) {
      return;
    }

    state.editingId = id;
    state.lastFocused = triggerEl || document.activeElement;

    els.entryModalTitle.textContent = 'Edit Medicine';
    els.entrySaveBtn.textContent = 'Save Changes';
    els.nameInput.value = target.name;
    els.statusSelect.value = target.status;
    els.notesInput.value = target.notes;
    clearNameError();

    els.entryModal.hidden = false;
    els.nameInput.focus();
  }

  function closeEntryModal() {
    els.entryModal.hidden = true;
    state.editingId = null;
    clearNameError();
    restoreFocus();
  }

  function openDeleteModal(id, triggerEl) {
    var target = findEntryById(id);
    if (!target) {
      return;
    }

    state.deletingId = id;
    state.lastFocused = triggerEl || document.activeElement;
    els.deleteModalMessage.textContent = 'Remove "' + target.name + '" from your notepad?';

    els.deleteModal.hidden = false;
    els.deleteCancelBtn.focus();
  }

  function closeDeleteModal() {
    els.deleteModal.hidden = true;
    state.deletingId = null;
    restoreFocus();
  }

  function restoreFocus() {
    if (state.lastFocused && typeof state.lastFocused.focus === 'function' && document.contains(state.lastFocused)) {
      state.lastFocused.focus();
    }
    state.lastFocused = null;
  }

  function findEntryById(id) {
    for (var i = 0; i < state.entries.length; i++) {
      if (state.entries[i].id === id) {
        return state.entries[i];
      }
    }
    return null;
  }

  function handleEntryFormSubmit(event) {
    event.preventDefault();

    var payload = {
      name: els.nameInput.value,
      status: els.statusSelect.value,
      notes: els.notesInput.value
    };

    var result = state.editingId
      ? Store.updateMedicine(state.entries, state.editingId, payload)
      : Store.addMedicine(state.entries, payload);

    if (!result.ok) {
      showNameError(result.error);
      els.nameInput.focus();
      return;
    }

    persistEntries(result.entries);
    announce((state.editingId ? 'Updated ' : 'Added ') + result.entry.name);
    closeEntryModal();
    render();
  }

  function handleConfirmDelete() {
    if (!state.deletingId) {
      closeDeleteModal();
      return;
    }

    var result = Store.deleteMedicine(state.entries, state.deletingId);
    if (result.ok) {
      persistEntries(result.entries);
      announce('Deleted medicine entry');
    }
    closeDeleteModal();
    render();
  }

  function handleSectionChange(event) {
    var select = event.target.closest('.status-select');
    if (!select) {
      return;
    }

    var entryId = select.dataset.entryId;
    var nextStatus = select.value;
    var result = Store.updateMedicineStatus(state.entries, entryId, nextStatus);
    if (!result.ok) {
      return;
    }

    persistEntries(result.entries);
    announce(result.entry.name + ' status set to ' + result.entry.status);
    render();

    var updatedSelect = els.sectionsContainer.querySelector(
      '.status-select[data-entry-id="' + CSS.escape(entryId) + '"]'
    );
    if (updatedSelect) {
      updatedSelect.focus();
    }
  }

  function handleSectionClick(event) {
    var actionBtn = event.target.closest('button[data-action]');
    if (!actionBtn) {
      return;
    }

    var action = actionBtn.dataset.action;
    var entryId = actionBtn.dataset.entryId;

    if (action === 'edit') {
      openEditModal(entryId, actionBtn);
    } else if (action === 'delete') {
      openDeleteModal(entryId, actionBtn);
    }
  }

  function trapFocusInModal(modalEl, event) {
    if (event.key !== 'Tab') {
      return;
    }
    var focusable = modalEl.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) {
      return;
    }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function bindEvents() {
    if (els.themeToggleBtn) {
      els.themeToggleBtn.addEventListener('click', toggleTheme);
    }

    if (els.mobileMenuBtn) {
      els.mobileMenuBtn.addEventListener('click', function () {
        var expanded = els.mobileMenuBtn.getAttribute('aria-expanded') === 'true';
        setMobileMenuOpen(!expanded);
      });
    }

    if (els.brandLink) {
      els.brandLink.addEventListener('click', function (event) {
        event.preventDefault();
        setActiveView('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    for (var v = 0; v < els.viewButtons.length; v++) {
      els.viewButtons[v].addEventListener('click', function (event) {
        setActiveView(event.currentTarget.dataset.view);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    if (els.heroAddBtn) {
      els.heroAddBtn.addEventListener('click', function () {
        openAddModal(els.heroAddBtn);
      });
    }

    if (els.heroRecordsBtn) {
      els.heroRecordsBtn.addEventListener('click', function () {
        if (els.recordsWorkspace) {
          els.recordsWorkspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        if (els.searchInput) {
          els.searchInput.focus({ preventScroll: true });
        }
      });
    }

    for (var i = 0; i < els.navButtons.length; i++) {
      els.navButtons[i].addEventListener('click', function (event) {
        setActiveFilter(event.currentTarget.dataset.filter);
      });
    }

    els.searchInput.addEventListener('input', function (event) {
      state.searchQuery = event.target.value;
      render();
    });

    els.clearSearchBtn.addEventListener('click', clearSearch);

    els.openAddBtn.addEventListener('click', function () {
      openAddModal(els.openAddBtn);
    });

    els.sectionsContainer.addEventListener('change', handleSectionChange);
    els.sectionsContainer.addEventListener('click', handleSectionClick);

    els.entryForm.addEventListener('submit', handleEntryFormSubmit);
    els.nameInput.addEventListener('input', function () {
      if (!els.nameError.hidden && els.nameInput.value.trim()) {
        clearNameError();
      }
    });

    els.entryCloseBtn.addEventListener('click', closeEntryModal);
    els.entryCancelBtn.addEventListener('click', closeEntryModal);
    els.entryModal.addEventListener('click', function (event) {
      if (event.target === els.entryModal) {
        closeEntryModal();
      }
    });

    els.deleteCloseBtn.addEventListener('click', closeDeleteModal);
    els.deleteCancelBtn.addEventListener('click', closeDeleteModal);
    els.deleteConfirmBtn.addEventListener('click', handleConfirmDelete);
    els.deleteModal.addEventListener('click', function (event) {
      if (event.target === els.deleteModal) {
        closeDeleteModal();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (!els.entryModal.hidden) {
        if (event.key === 'Escape') {
          closeEntryModal();
        } else {
          trapFocusInModal(els.entryModal, event);
        }
        return;
      }

      if (!els.deleteModal.hidden) {
        if (event.key === 'Escape') {
          closeDeleteModal();
        } else {
          trapFocusInModal(els.deleteModal, event);
        }
      }
    });

    window.addEventListener('storage', function (event) {
      if (event.key === Store.STORAGE_KEY) {
        state.entries = Store.loadEntries();
        render();
      } else if (event.key === THEME_STORAGE_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
        applyTheme(event.newValue, false);
      }
    });
  }

  applyTheme(getCurrentTheme(), false);
  bindEvents();
  render();
})();
