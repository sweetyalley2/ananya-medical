'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Store = require('../store.js');

function createMockStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    }
  };
}

test('exposes strictly the three allowed statuses', () => {
  assert.deepEqual(Store.STATUSES, [
    'Out of Stock',
    'Order Placed',
    'Order Received'
  ]);
  assert.equal(Store.DEFAULT_STATUS, 'Out of Stock');
});

test('adds a medicine entry with trimmed fields and default status', () => {
  const res = Store.addMedicine([], {
    name: '  Paracetamol 500mg  ',
    notes: '  Keep strip note  '
  });

  assert.equal(res.ok, true);
  assert.equal(res.entries.length, 1);
  assert.equal(res.entry.name, 'Paracetamol 500mg');
  assert.equal(res.entry.notes, 'Keep strip note');
  assert.equal(res.entry.status, 'Out of Stock');
  assert.ok(res.entry.id);
});

test('rejects blank medicine names on add and edit', () => {
  const addBlank = Store.addMedicine([], { name: '   ', notes: 'test' });
  assert.equal(addBlank.ok, false);
  assert.equal(addBlank.entries.length, 0);

  const added = Store.addMedicine([], { name: 'Amoxicillin' });
  const editBlank = Store.updateMedicine(added.entries, added.entry.id, {
    name: '   ',
    notes: 'updated',
    status: 'Order Placed'
  });
  assert.equal(editBlank.ok, false);
  assert.equal(editBlank.entries[0].name, 'Amoxicillin');
});

test('updates medicine name, notes, and status', () => {
  const first = Store.addMedicine([], { name: 'Cefixime', notes: 'Old note' });
  const second = Store.addMedicine(first.entries, { name: 'Azithromycin' });

  const edited = Store.updateMedicine(second.entries, first.entry.id, {
    name: 'Cefixime 200mg',
    notes: 'Updated note',
    status: 'Order Placed'
  });

  assert.equal(edited.ok, true);
  assert.equal(edited.entry.name, 'Cefixime 200mg');
  assert.equal(edited.entry.notes, 'Updated note');
  assert.equal(edited.entry.status, 'Order Placed');
  assert.equal(edited.entries[0].id, first.entry.id);
});

test('updates status only when valid and rejects unknown statuses', () => {
  const added = Store.addMedicine([], { name: 'Metformin' });

  const invalid = Store.updateMedicineStatus(added.entries, added.entry.id, 'In Stock');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.entries[0].status, 'Out of Stock');

  const placed = Store.updateMedicineStatus(added.entries, added.entry.id, 'Order Placed');
  assert.equal(placed.ok, true);
  assert.equal(placed.entry.status, 'Order Placed');

  const received = Store.updateMedicineStatus(placed.entries, added.entry.id, 'Order Received');
  assert.equal(received.ok, true);
  assert.equal(received.entry.status, 'Order Received');
});

test('deletes a medicine entry cleanly', () => {
  const one = Store.addMedicine([], { name: 'Pantoprazole' });
  const two = Store.addMedicine(one.entries, { name: 'Omeprazole' });

  const deleted = Store.deleteMedicine(two.entries, one.entry.id);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.entries.length, 1);
  assert.equal(deleted.entries[0].name, 'Omeprazole');

  const missing = Store.deleteMedicine(deleted.entries, 'nonexistent');
  assert.equal(missing.ok, false);
});

test('searches medicine names case-insensitively and filters by status', () => {
  let entries = [];
  entries = Store.addMedicine(entries, { name: 'Paracetamol 650', status: 'Out of Stock' }).entries;
  entries = Store.addMedicine(entries, { name: 'Pantoprazole 40', status: 'Order Placed' }).entries;
  entries = Store.addMedicine(entries, { name: 'Cetirizine', status: 'Order Received' }).entries;

  const searchPa = Store.filterEntries(entries, { query: 'pa', statusFilter: 'all' });
  assert.equal(searchPa.length, 2);

  const searchPlaced = Store.filterEntries(entries, { query: 'pa', statusFilter: 'Order Placed' });
  assert.equal(searchPlaced.length, 1);
  assert.equal(searchPlaced[0].name, 'Pantoprazole 40');

  const grouped = Store.groupEntriesByStatus(entries);
  assert.equal(grouped['Out of Stock'].length, 1);
  assert.equal(grouped['Order Placed'].length, 1);
  assert.equal(grouped['Order Received'].length, 1);
});

test('persists and restores entries across sessions and handles corrupt storage', () => {
  const mockStorage = createMockStorage();
  const added = Store.addMedicine([], {
    name: 'Dolo 650',
    notes: 'Strip note',
    status: 'Order Placed'
  });

  const saveRes = Store.saveEntries(added.entries, mockStorage);
  assert.equal(saveRes.ok, true);

  const loaded = Store.loadEntries(mockStorage);
  assert.equal(loaded.length, 1);
  assert.deepEqual(loaded[0], added.entry);

  mockStorage.setItem(Store.STORAGE_KEY, '{invalid-json');
  assert.deepEqual(Store.loadEntries(mockStorage), []);

  assert.deepEqual(Store.loadEntries(null), []);
});
