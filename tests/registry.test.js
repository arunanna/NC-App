import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveRegistryView, normalizePatientCounts, patientCardSnapshot, refreshPatientRegistry} from '../src/domain/registry.js';

const patient = (id, extra = {}) => ({id, name: `Synthetic ${id}`, age: '30', sex: 'F', status: 'saved', createdAt: '2026-12-01T00:00:00Z', ...extra});

test('status counters use verified totals and never replace unavailable values with zero', () => {
  assert.deepEqual(normalizePatientCounts({all: 57, Completed: 25, 'In Progress': 8, Pending: 0, 'On Hold': -1, 'Yet to Submit': '2'}),
    {all: 57, completed: 25, 'in-progress': 8, pending: 0, 'on-hold': null, saved: null});
});

test('a complete All view can immediately provide an exact status tab', () => {
  const all = {patients: [patient('a'), patient('b', {status: 'completed'}), patient('c', {status: 'completed-awaiting-payment'})], hasNext: false};
  assert.deepEqual(deriveRegistryView(all, 'completed', 'completed').patients.map(item => item.id), ['b']);
  assert.equal(deriveRegistryView(all, 'completed', 'completed').partial, false);
  assert.deepEqual(deriveRegistryView(all, 'in-progress', 'in-progress').patients.map(item => item.id), ['c']);
  assert.equal(deriveRegistryView({...all, hasNext: true}, 'saved', 'saved').partial, true);
  assert.equal(deriveRegistryView(null, 'saved', 'saved'), null);
});
function source(records, size = 2) {
  const calls = [];
  return {calls, list: async (filters, signal) => {
    calls.push({filters, signal});
    const start = Number(filters.cursor || 0); const end = start + size;
    return {patients: records.slice(start, end), hasNext: end < records.length, nextCursor: end < records.length ? String(end) : null};
  }};
}

test('the initial registry fetch reads only one page', async () => {
  const api = source([patient('a'), patient('b'), patient('c')]);
  const result = await refreshPatientRegistry(api.list, {search: '', status: 'all'});
  assert.deepEqual(result.patients.map(item => item.id), ['a', 'b']);
  assert.equal(result.pageCount, 1);
  assert.equal(result.nextCursor, '2');
  assert.equal(api.calls.length, 1);
});

test('background refresh revalidates all loaded pages and forwards filters and cancellation', async () => {
  const records = ['a', 'b', 'c', 'd', 'e'].map(id => patient(id));
  const api = source(records); const controller = new AbortController();
  const result = await refreshPatientRegistry(api.list, {search: 'Synthetic', status: 'saved'}, controller.signal, {patients: records.slice(0, 4), pageCount: 2});
  assert.deepEqual(result.patients.map(item => item.id), ['a', 'b', 'c', 'd']);
  assert.equal(result.pageCount, 2);
  assert.equal(result.nextCursor, '4');
  assert.deepEqual(api.calls.map(call => call.filters), [{search: 'Synthetic', status: 'saved', cursor: null}, {search: 'Synthetic', status: 'saved', cursor: '2'}]);
  assert.ok(api.calls.every(call => call.signal === controller.signal));
});

test('new rows extend the refreshed range instead of dropping the previous loaded tail', async () => {
  const before = [patient('a'), patient('b')];
  const api = source([patient('new'), ...before, patient('c')], 1);
  const result = await refreshPatientRegistry(api.list, {}, undefined, {patients: before, pageCount: 2});
  assert.deepEqual(result.patients.map(item => item.id), ['new', 'a', 'b']);
  assert.equal(result.pageCount, 3);
  assert.equal(result.nextCursor, '3');
});

test('deleted or filtered-out cached records are never merged back into fresh results', async () => {
  const api = source([patient('a')]);
  const result = await refreshPatientRegistry(api.list, {}, undefined, {patients: [patient('a'), patient('removed')], pageCount: 2});
  assert.deepEqual(result.patients.map(item => item.id), ['a']);
  assert.equal(result.hasNext, false);
  assert.equal(result.pageCount, 1);
});

test('many insertions keep background reads bounded with a usable continuation cursor', async () => {
  const api = source(Array.from({length: 20}, (_, index) => patient(String(index))), 1);
  const result = await refreshPatientRegistry(api.list, {}, undefined, {patients: [patient('old')], pageCount: 1});
  assert.equal(api.calls.length, 2);
  assert.equal(result.nextCursor, '2');
  assert.equal(result.hasNext, true);
});

test('an aborted or failed refresh cannot publish a partial replacement', async () => {
  const controller = new AbortController(); let calls = 0;
  const list = async () => {calls++; controller.abort(); return {patients: [patient('a')], hasNext: true, nextCursor: 'next'};};
  await assert.rejects(refreshPatientRegistry(list, {}, controller.signal, {patients: [patient('a'), patient('b')], pageCount: 2}), {name: 'AbortError'});
  assert.equal(calls, 1);
  await assert.rejects(refreshPatientRegistry(async () => {throw new Error('Synthetic failure');}, {}), /Synthetic failure/);
});

test('card changes reflect visible data and released reports, without flashing hidden metadata', () => {
  const before = patient('a');
  assert.equal(patientCardSnapshot(before), patientCardSnapshot({...before, internalTimestamp: 'different', videos: []}));
  for (const patch of [{name: 'Changed'}, {age: '31'}, {status: 'completed'}, {mrn: 'SYN-001'}, {referringCentre: 'New centre'}, {createdAt: '2026-12-02T00:00:00Z'}]) {
    assert.notEqual(patientCardSnapshot(before), patientCardSnapshot({...before, ...patch}));
  }
  assert.notEqual(patientCardSnapshot(before), patientCardSnapshot({...before, pdfs: [{source: 'mdt', s3Key: 'synthetic/report.pdf'}]}));
});
