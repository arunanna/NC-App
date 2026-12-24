import test from 'node:test';
import assert from 'node:assert/strict';
import {createPatientCache, patientSummary} from '../src/domain/patientCache.js';
import {releasedReports} from '../src/domain/patients.js';

const session = (key = 'synthetic-a', uid = 'a') => ({key, user: {uid}, mode: 'live', access: 'approved'});
const patient = (id = 'p', extra = {}) => ({id, name: `Synthetic ${id}`, age: 30, sex: 'F', status: 'completed', clinicalSummary: 'Synthetic clinical context.', ...extra});

test('registry previews allowlist demographics without treating partial data as a detail record', () => {
  const cache = createPatientCache(); cache.setSession(session());
  const full = patient('p', {additionalFiles: [{s3Key: 'synthetic-file'}], pdfs: [{pdfPassword: 'synthetic-only'}]});
  cache.recordSummaries('synthetic-a', [full]);
  assert.deepEqual(cache.read('synthetic-a', 'p'), {patient: null, summary: {id: 'p', name: 'Synthetic p', age: 30, sex: 'F', status: 'completed'}});
  assert.equal(patientSummary({...full, deletionState: 'deleted'}), null);
});

test('new registry demographics update a cached detail and still apply report-release policy', () => {
  const cache = createPatientCache(); cache.setSession(session());
  cache.recordDetail('synthetic-a', 'p', patient('p', {pdfs: [{source: 'report-builder', s3Key: 'synthetic-report'}]}));
  cache.recordSummaries('synthetic-a', [{id: 'p', name: 'Synthetic updated', status: 'pending'}]);
  const preview = cache.read('synthetic-a', 'p');
  assert.equal(preview.patient.name, 'Synthetic updated');
  assert.equal(preview.patient.clinicalSummary, 'Synthetic clinical context.');
  assert.equal(preview.patient.age, 30);
  assert.equal(releasedReports(preview.patient).length, 0);
});

test('cache survives routine session renewal but clears on account, approval and session changes', () => {
  const cache = createPatientCache();
  for (const next of [session('synthetic-b', 'b'), session('synthetic-a', 'b'), {...session(), access: 'declined'}, null]) {
    cache.setSession(session()); cache.recordDetail('synthetic-a', 'p', patient());
    cache.setSession({...session(), profile: {name: 'Synthetic profile update'}});
    assert.ok(cache.read('synthetic-a', 'p').patient);
    cache.setSession(next);
    assert.equal(cache.read('synthetic-a', 'p'), null);
    cache.recordDetail('obsolete-key', 'p', patient());
    assert.equal(cache.read(next?.key, 'p'), null);
  }
});

test('detail cache bounds recently used records and unavailable records evict both snapshots', () => {
  const cache = createPatientCache({summaryLimit: 3, detailLimit: 2}); cache.setSession(session());
  for (const id of ['a', 'b']) cache.recordDetail('synthetic-a', id, patient(id));
  cache.read('synthetic-a', 'a');
  cache.recordDetail('synthetic-a', 'c', patient('c'));
  assert.equal(cache.read('synthetic-a', 'b').patient, null);
  assert.ok(cache.read('synthetic-a', 'a').patient);
  cache.recordDetail('synthetic-a', 'a', null);
  assert.equal(cache.read('synthetic-a', 'a'), null);
  cache.recordSummaries('synthetic-a', [{id: 'c', deletionState: 'deleted'}]);
  assert.equal(cache.read('synthetic-a', 'c'), null);
  cache.clear();
  cache.recordDetail('synthetic-a', 'p', patient());
  assert.equal(cache.read('synthetic-a', 'p'), null);
});
