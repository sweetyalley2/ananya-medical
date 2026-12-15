(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MedicineStore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'ananya_medicine_notepad_entries_v1';
  var STATUSES = Object.freeze([
    'Out of Stock',
    'Order Placed',
    'Order Received'
  ]);
  var DEFAULT_STATUS = 'Out of Stock';

  /**
   * Generate a unique identifier for each medicine entry.
   */
  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'med_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
  }

  /**
   * Ensure a status strictly matches one of the three allowed statuses.
   */
  function normalizeStatus(status) {
    if (typeof status === 'string' && STATUSES.indexOf(status) !== -1) {
      return status;
    }
    return DEFAULT_STATUS;
  }

  function sanitizeName(name) {
    return typeof name === 'string' ? name.trim() : '';
  }

  function sanitizeNotes(notes) {
    return typeof notes === 'string' ? notes.trim() : '';
  }

  function getDefaultStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  /**
   * Load persisted medicine entries from storage.
   */
  function loadEntries(storage) {
    var store = storage || getDefaultStorage();
    if (!store) {
      return [];
    }

    try {
      var raw = store.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }

      var result = [];
      for (var i = 0; i < parsed.length; i++) {
        var item = parsed[i];
        if (!item || typeof item !== 'object') {
          continue;
        }
        var cleanName = sanitizeName(item.name);
        if (!cleanName) {
          continue;
        }
        result.push({
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId(),
          name: cleanName,
          notes: sanitizeNotes(item.notes),
          status: normalizeStatus(item.status)
        });
      }
      return result;
    } catch (_) {
      return [];
    }
  }

  /**
   * Persist medicine entries to storage.
   */
  function saveEntries(entries, storage) {
    var store = storage || getDefaultStorage();
    if (!store) {
      return { ok: false, error: 'Storage is unavailable in this browser session.' };
    }

    try {
      store.setItem(STORAGE_KEY, JSON.stringify(entries));
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'Unable to save entries to browser storage.' };
    }
  }

  /**
   * Add a new medicine entry to the top of the list.
   */
  function addMedicine(entries, payload) {
    var cleanName = sanitizeName(payload && payload.name);
    if (!cleanName) {
      return { ok: false, error: 'Please enter a medicine name.', entries: entries };
    }

    var newEntry = {
      id: generateId(),
      name: cleanName,
      notes: sanitizeNotes(payload && payload.notes),
      status: normalizeStatus(payload && payload.status)
    };

    return {
      ok: true,
      entry: newEntry,
      entries: [newEntry].concat(entries)
    };
  }

  /**
   * Edit an existing medicine entry's name, notes, and status.
   */
  function updateMedicine(entries, id, payload) {
    var cleanName = sanitizeName(payload && payload.name);
    if (!cleanName) {
      return { ok: false, error: 'Please enter a medicine name.', entries: entries };
    }

    var cleanNotes = sanitizeNotes(payload && payload.notes);
    var nextStatus = normalizeStatus(payload && payload.status);
    var updatedEntry = null;
    var nextEntries = [];

    for (var i = 0; i < entries.length; i++) {
      var current = entries[i];
      if (current.id === id) {
        updatedEntry = {
          id: current.id,
          name: cleanName,
          notes: cleanNotes,
          status: nextStatus
        };
        if (current.status === nextStatus) {
          nextEntries.push(updatedEntry);
        }
      } else {
        nextEntries.push(current);
      }
    }

    if (!updatedEntry) {
      return { ok: false, error: 'Medicine entry was not found.', entries: entries };
    }

    // Place entry at the top when its status changes so the move is immediately visible.
    if (nextEntries.indexOf(updatedEntry) === -1) {
      nextEntries = [updatedEntry].concat(nextEntries);
    }

    return {
      ok: true,
      entry: updatedEntry,
      entries: nextEntries
    };
  }

  /**
   * Update only the status of a medicine entry.
   */
  function updateMedicineStatus(entries, id, status) {
    if (typeof status !== 'string' || STATUSES.indexOf(status) === -1) {
      return { ok: false, error: 'Invalid status selected.', entries: entries };
    }

    var target = null;
    var remaining = [];

    for (var i = 0; i < entries.length; i++) {
      var current = entries[i];
      if (current.id === id) {
        target = {
          id: current.id,
          name: current.name,
          notes: current.notes,
          status: status
        };
      } else {
        remaining.push(current);
      }
    }

    if (!target) {
      return { ok: false, error: 'Medicine entry was not found.', entries: entries };
    }

    return {
      ok: true,
      entry: target,
      entries: [target].concat(remaining)
    };
  }

  /**
   * Remove a medicine entry by ID.
   */
  function deleteMedicine(entries, id) {
    var deleted = false;
    var nextEntries = [];

    for (var i = 0; i < entries.length; i++) {
      if (entries[i].id === id) {
        deleted = true;
      } else {
        nextEntries.push(entries[i]);
      }
    }

    if (!deleted) {
      return { ok: false, error: 'Medicine entry was not found.', entries: entries };
    }

    return {
      ok: true,
      entries: nextEntries
    };
  }

  /**
   * Filter entries by medicine name query and optional status filter.
   */
  function filterEntries(entries, options) {
    var opts = options || {};
    var query = typeof opts.query === 'string' ? opts.query.trim().toLowerCase() : '';
    var statusFilter = opts.statusFilter && opts.statusFilter !== 'all'
      ? normalizeStatus(opts.statusFilter)
      : 'all';

    var filtered = [];
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (statusFilter !== 'all' && entry.status !== statusFilter) {
        continue;
      }
      if (query && entry.name.toLowerCase().indexOf(query) === -1) {
        continue;
      }
      filtered.push(entry);
    }
    return filtered;
  }

  /**
   * Group entries into the three exact status sections.
   */
  function groupEntriesByStatus(entries) {
    var groups = {
      'Out of Stock': [],
      'Order Placed': [],
      'Order Received': []
    };

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var status = normalizeStatus(entry.status);
      groups[status].push(entry);
    }

    return groups;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    STATUSES: STATUSES,
    DEFAULT_STATUS: DEFAULT_STATUS,
    generateId: generateId,
    normalizeStatus: normalizeStatus,
    loadEntries: loadEntries,
    saveEntries: saveEntries,
    addMedicine: addMedicine,
    updateMedicine: updateMedicine,
    updateMedicineStatus: updateMedicineStatus,
    deleteMedicine: deleteMedicine,
    filterEntries: filterEntries,
    groupEntriesByStatus: groupEntriesByStatus
  };
});
