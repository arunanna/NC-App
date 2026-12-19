import test from 'node:test';
import assert from 'node:assert/strict';
import {registrationForm, registrationFailurePolicy, saveRegistration, uploadRegistrationSource} from '../src/domain/registration.js';
test('quick registration saves only reviewed fields and preserves age zero', () => {
  assert.deepEqual(registrationForm({name: ' Synthetic ', age: '0', hospitalId: 'TEST', owner: 'forged', interictalEEG: 'unreviewed'}), {name: 'Synthetic', age: '0', hospitalId: 'TEST'});
  for (const age of ['', -1, 131, 'unknown']) assert.throws(() => registrationForm({name: 'Synthetic', age}));
});
test('ambiguous save retries keep the same idempotency key and original source', async () => {
  const calls = []; const attempt = {form: {name: 'Synthetic', age: '2'}, idempotencyKey: 'attempt-123', entry: {uploaded: {s3Key: 'clients/u/patients/123_referral.pdf'}}};
  const api = async (path, options) => {calls.push(JSON.parse(options.body)); if (calls.length === 1) throw new Error('lost response'); return {id: 'p'};};
  await assert.rejects(saveRegistration({attempt, api})); assert.deepEqual(await saveRegistration({attempt, api}), {id: 'p'});
  assert.deepEqual(calls[0], calls[1]); assert.equal(calls[0].status, 'saved'); assert.deepEqual(calls[0].additionalFiles, [attempt.entry.uploaded]);
});
test('referral retries reuse a successful upload and reject foreign destinations', async () => {
  const entry = {name: 'referral.pdf', size: 10, contentType: 'application/pdf'}; let puts = 0; let calls = 0;
  const args = {entry, uid: 'u', ensureCurrent() {}, onChange() {}, api: async () => {calls++; return {key: 'clients/u/patients/123_referral.pdf', presignedPutUrl: 'https://storage.example.invalid/put'};}, putFile: async () => {puts++;}};
  await uploadRegistrationSource(args); await uploadRegistrationSource(args); assert.equal(puts, 1); assert.equal(calls, 1);
  await assert.rejects(uploadRegistrationSource({...args, uid: 'other'}), /another account/);
});

test('confirmed rejection permits correction while uncertain writes retain the exact attempt', () => {
  assert.deepEqual(registrationFailurePolicy({status: 400}), {locked: false, uncertain: false});
  assert.deepEqual(registrationFailurePolicy({status: 502}), {locked: true, uncertain: true});
  assert.deepEqual(registrationFailurePolicy({status: 400}, true), {locked: true, uncertain: true});
});
