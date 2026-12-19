import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mountProvider} from './helpers/providerHarness.cjs';
import * as patients from '../src/domain/patients.js';
import * as apiModule from '../src/services/api.js';
import * as registration from '../src/domain/registration.js';
import * as attachments from '../src/domain/attachments.js';
import * as asyncState from '../src/domain/asyncState.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};
const response = (status = 200, data = {}) => ({status, ok: status >= 200 && status < 300, json: async () => data});

async function setup(t, options = {}) {
  let observer; let provider; let signedOut = 0; let foreground;
  const profiles = new Map(); const calls = []; const tokenCalls = [];
  const auth = {currentUser: null};
  const emit = user => {auth.currentUser = user; observer(user);};
  const user = (uid = 'synthetic-a') => {
    const value = {uid, email: `${uid}@example.invalid`, reload: async () => {},
      getIdToken: async force => {tokenCalls.push(force); if (force && auth.currentUser === value) {emit(value); await tick();} return force ? 'synthetic-new-token' : 'synthetic-token';}};
    profiles.set(uid, {email: value.email, role: 'client', emailVerified: true});
    return value;
  };
  const a = user();
  provider = mountProvider(root, {
    'react-native': {AppState: {addEventListener: (_event, callback) => {foreground = callback; return {remove() {}};}}},
    'expo-constants': {expoConfig: {extra: {mobile: {}}}},
    'firebase/auth': {
      onIdTokenChanged: (_auth, callback) => {observer = callback; return () => {};},
      signInWithEmailAndPassword: async () => {},
      signOut: async () => {signedOut++; emit(null);},
    },
    'firebase/firestore': {doc: (_db, ...parts) => parts.join('/'), getDocFromServer: async name => {
      if (name.startsWith('users/')) return {exists: () => true, data: () => profiles.get(name.slice(6))};
      return options.patientRead?.(name) || {exists: () => true, data: () => ({name: 'Synthetic', status: 'saved'})};
    }},
    '../domain/config': {resolveConfig: () => ({connected: true, apiBaseUrl: 'https://api.example.invalid', environment: 'production'})},
    '../domain/patients': patients,
    '../services/pdfCache': {clearPreviewCache: async () => {}},
    '../domain/pdfPreview': {isPdfDocument: () => true},
    '../domain/registration': registration,
    '../services/passwordReset': {sendPasswordReset: async () => {}},
    '../services/api': {...apiModule, createApiClient: config => apiModule.createApiClient({...config, fetchImpl: async (url, init) => {
      calls.push({url, init}); return options.fetch?.(url, init, calls.length) || response(200, {patients: []});
    }})},
    '../services/firebase': {getFirebase: () => ({auth, db: {}})},
    '../services/documents': {openDocument: async () => {}},
    '../domain/attachments': attachments,
    '../services/attachments': {putAttachment: (...args) => options.putFile?.(...args), cleanupAttachment: async () => {}},
    '../domain/push': {createPushManager: () => ({refresh: async () => {}, disable: async () => {}}), notificationTarget: () => null, refreshNotificationPatient: async () => {}},
    '../services/notifications': {watchNotifications: () => () => {}},
    '../domain/asyncState': asyncState,
  });
  const flush = async () => {await tick(); provider.render(); await tick(); provider.render();};
  t.after(() => provider.unmount());
  emit(a); await flush();
  assert.equal(provider.value.session.access, 'approved');
  return {provider, a, user, profiles, calls, tokenCalls, emit, flush, foreground: () => foreground('active'), signedOut: () => signedOut};
}

test('provider allows a 401 retry when token renewal notifies the same approved user', async t => {
  const harness = await setup(t, {fetch: (_url, _init, call) => response(call === 1 ? 401 : 200, {patients: []})});
  const key = harness.provider.value.session.key;
  const result = await harness.provider.value.listPatients({});
  assert.equal(result.patients.length, 0);
  assert.equal(harness.calls.length, 2);
  assert.deepEqual(harness.tokenCalls, [false, true]);
  assert.equal(harness.calls[1].init.headers.Authorization, 'Bearer synthetic-new-token');
  await harness.flush();
  assert.equal(harness.provider.value.session.key, key);
  assert.equal(harness.signedOut(), 0);
});

test('foreground account revalidation does not discard a same-workspace response', async t => {
  const pending = deferred();
  const harness = await setup(t, {fetch: () => pending.promise});
  const key = harness.provider.value.session.key;
  const loading = harness.provider.value.listPatients({});
  await tick(); harness.foreground(); await harness.flush();
  pending.resolve(response(200, {patients: [{id: 'synthetic-p'}]}));
  assert.equal((await loading).patients[0].id, 'synthetic-p');
  assert.equal(harness.provider.value.session.key, key);
});

test('revoked approval changes workspace identity and blocks both late and new requests', async t => {
  const pending = deferred();
  const harness = await setup(t, {fetch: () => pending.promise});
  const key = harness.provider.value.session.key;
  const loading = harness.provider.value.listPatients({}).catch(error => error);
  await tick(); harness.profiles.get(harness.a.uid).approvalStatus = 'declined';
  harness.emit(harness.a); await harness.flush();
  pending.resolve(response(200, {patients: [{id: 'stale'}]}));
  assert.equal((await loading).status, 401);
  assert.equal(harness.provider.value.session.access, 'declined');
  assert.notEqual(harness.provider.value.session.key, key);
  await assert.rejects(harness.provider.value.listPatients({}), error => error.status === 401);
  assert.equal(harness.calls.length, 1);
});

test('an account switch rejects the old response without signing out the replacement account', async t => {
  const pending = deferred();
  const harness = await setup(t, {fetch: () => pending.promise});
  const loading = harness.provider.value.listPatients({}).catch(error => error);
  await tick(); const b = harness.user('synthetic-b'); harness.emit(b); await harness.flush();
  pending.resolve(response(200, {patients: [{id: 'old-account-patient'}]}));
  assert.equal((await loading).status, 401);
  assert.equal(harness.provider.value.session.user.uid, b.uid);
  assert.equal(harness.signedOut(), 0);
});

for (const [field, value, access] of [['role', 'admin', 'role'], ['email', 'other@example.invalid', 'identity'], ['emailVerified', false, 'pending']]) {
  test(`profile ${field} changes invalidate the old workspace`, async t => {
    const pending = deferred();
    const harness = await setup(t, {fetch: () => pending.promise});
    const key = harness.provider.value.session.key;
    const loading = harness.provider.value.listPatients({}).catch(error => error);
    await tick(); harness.profiles.get(harness.a.uid)[field] = value;
    harness.emit(harness.a); await harness.flush();
    pending.resolve(response(200, {patients: []}));
    assert.equal((await loading).status, 401);
    assert.equal(harness.provider.value.session.access, access);
    assert.notEqual(harness.provider.value.session.key, key);
  });
}

test('logout invalidates an in-flight request', async t => {
  const pending = deferred();
  const harness = await setup(t, {fetch: () => pending.promise});
  const loading = harness.provider.value.listPatients({}).catch(error => error);
  await tick(); await harness.provider.value.logout(); await harness.flush();
  pending.resolve(response(200, {patients: [{id: 'signed-out-patient'}]}));
  assert.equal((await loading).status, 401);
  assert.equal(harness.provider.value.session, null);
});

test('a late old-account 401 cannot sign out or replace the new account', async t => {
  const pending = deferred();
  const harness = await setup(t, {fetch: () => pending.promise});
  const loading = harness.provider.value.listPatients({}).catch(error => error);
  await tick(); const b = harness.user('synthetic-b'); harness.emit(b); await harness.flush();
  pending.resolve(response(401));
  assert.equal((await loading).status, 401);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.provider.value.session.user.uid, b.uid);
  assert.equal(harness.signedOut(), 0);
});

test('a Firestore patient read survives routine same-user token revalidation', async t => {
  const pending = deferred();
  const harness = await setup(t, {patientRead: () => pending.promise});
  const reading = harness.provider.value.getPatient('synthetic-p');
  await tick(); harness.emit(harness.a); await harness.flush();
  pending.resolve({id: 'synthetic-p', exists: () => true, data: () => ({name: 'Synthetic', status: 'saved'})});
  assert.equal((await reading).id, 'synthetic-p');
});

test('referral upload survives normal renewal but stops on approval revocation', async t => {
  for (const revoked of [false, true]) {
    let harness;
    harness = await setup(t, {
      fetch: () => response(200, {key: 'clients/synthetic-a/patients/referral.pdf', presignedPutUrl: 'https://storage.example.invalid/upload'}),
      putFile: async (_url, _entry, onProgress, ensure) => {
        if (revoked) harness.profiles.get(harness.a.uid).approvalStatus = 'declined';
        harness.emit(harness.a); await harness.flush(); ensure(); onProgress(100);
      },
    });
    const entry = {name: 'referral.pdf', size: 10, contentType: 'application/pdf'};
    const uploading = harness.provider.value.uploadReferral(entry);
    if (revoked) {await assert.rejects(uploading, error => error.status === 401); assert.equal(entry.uploaded, undefined);}
    else assert.equal((await uploading).s3Key, 'clients/synthetic-a/patients/referral.pdf');
  }
});
