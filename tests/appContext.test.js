import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mountProvider} from './helpers/providerHarness.cjs';
import * as patients from '../src/domain/patients.js';
import * as apiModule from '../src/services/api.js';
import * as registration from '../src/domain/registration.js';
import * as attachments from '../src/domain/attachments.js';
import * as asyncState from '../src/domain/asyncState.js';
import * as profile from '../src/domain/profile.js';
import * as passwords from '../src/domain/password.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve};};
const response = (status = 200, data = {}) => ({status, ok: status >= 200 && status < 300, json: async () => data});

async function setup(t, options = {}) {
  let observer; let provider; let signedOut = 0; let foreground;
  const profiles = new Map(); const calls = []; const tokenCalls = []; const passwordCalls = [];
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
      EmailAuthProvider: {credential: (email, password) => ({email, password})},
      reauthenticateWithCredential: async (target, credential) => {passwordCalls.push({kind: 'reauth', uid: target.uid, credential}); await options.reauthenticate?.(target, credential);},
      updatePassword: async (target, password) => {passwordCalls.push({kind: 'update', uid: target.uid, password}); await options.updatePassword?.(target, password);},
    },
    'firebase/firestore': {doc: (_db, ...parts) => parts.join('/'), getDocFromServer: async name => {
      if (name.startsWith('users/')) return {exists: () => true, data: () => profiles.get(name.slice(6))};
      return options.patientRead?.(name) || {exists: () => true, data: () => ({name: 'Synthetic', status: 'saved'})};
    }},
    '../domain/config': {resolveConfig: () => ({connected: true, apiBaseUrl: 'https://api.example.invalid', environment: 'production', firebase: {storageBucket: 'synthetic-dev.firebasestorage.app'}})},
    '../domain/patients': patients,
    '../domain/profile': profile,
    '../domain/password': passwords,
    '../services/pdfCache': {clearPreviewCache: async () => {}},
    '../domain/pdfPreview': {isPdfDocument: () => true},
    '../domain/registration': registration,
    '../services/passwordReset': {sendPasswordReset: async () => {}},
    '../services/api': {...apiModule, createApiClient: config => apiModule.createApiClient({...config, fetchImpl: async (url, init) => {
      calls.push({url, init}); return options.fetch?.(url, init, calls.length) || response(200, {patients: []});
    }})},
    '../services/firebase': {getFirebase: () => ({app: {}, auth, db: {}})},
    '../services/profilePhotoUpload': {saveProfilePhoto: async args => {
      if (options.savePhoto) return options.savePhoto(args);
      const url = 'https://storage.example.invalid/synthetic-avatar.png';
      profiles.get(args.user.uid).photoURL = url;
      return url;
    }},
    '../services/profileDetails': {saveProfileDetails: async args => {
      if (options.saveDetails) return options.saveDetails(args);
      args.ensureCurrent();
      const patch = profile.profileDetailsPatch(profiles.get(args.user.uid), args.user, args.values);
      profiles.set(args.user.uid, {...profiles.get(args.user.uid), ...patch});
      return patch;
    }},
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
  return {provider, a, user, profiles, calls, passwordCalls, tokenCalls, emit, flush, foreground: () => foreground('active'), signedOut: () => signedOut};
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

test('profile photo saving rechecks the account and refreshes the same approved profile', async t => {
  const harness = await setup(t);
  const key = harness.provider.value.session.key;
  await harness.provider.value.uploadProfilePhoto({synthetic: true});
  await harness.flush();
  assert.equal(harness.calls[0].url, 'https://api.example.invalid/api/mobile/session');
  assert.equal(harness.provider.value.session.profile.photoURL, 'https://storage.example.invalid/synthetic-avatar.png');
  assert.equal(harness.provider.value.session.key, key);
});

test('profile saves refresh the same account while preserving email, approval and photo', async t => {
  const harness = await setup(t);
  const key = harness.provider.value.session.key;
  harness.profiles.get(harness.a.uid).photoURL = 'https://storage.example.invalid/existing.png';
  await harness.provider.value.saveProfile({name: '  Synthetic Updated Doctor ', phoneNumber: 'synthetic-phone', designation: 'Consultant', department: 'Neurology', hospitalName: 'Synthetic Hospital', branch: 'Synthetic city', email: 'forged@example.invalid', role: 'admin', storagePlan: 'max'});
  await harness.flush();
  const saved = harness.provider.value.session;
  assert.equal(harness.calls[0].url, 'https://api.example.invalid/api/mobile/session');
  assert.equal(saved.key, key);
  assert.equal(saved.profile.name, 'Synthetic Updated Doctor');
  assert.equal(saved.profile.email, harness.a.email);
  assert.equal(saved.profile.role, 'client');
  assert.equal(saved.profile.emailVerified, true);
  assert.equal(saved.profile.storagePlan, undefined);
  assert.equal(saved.profile.photoURL, 'https://storage.example.invalid/existing.png');
});

const passwordValues = {oldPassword: ' synthetic-old ', newPassword: ' synthetic-new ', confirmPassword: ' synthetic-new '};
test('password updates reauthenticate the exact current email and recheck access before updating', async t => {
  const harness = await setup(t);
  const key = harness.provider.value.session.key;
  await harness.provider.value.changePassword(passwordValues);
  assert.deepEqual(harness.passwordCalls, [
    {kind: 'reauth', uid: harness.a.uid, credential: {email: harness.a.email, password: passwordValues.oldPassword}},
    {kind: 'update', uid: harness.a.uid, password: passwordValues.newPassword},
  ]);
  assert.equal(harness.calls.length, 2);
  assert.ok(harness.calls.every(call => call.url.endsWith('/api/mobile/session') && !call.init.body));
  assert.equal(harness.provider.value.session.key, key);
});

test('an incorrect old password never updates the password', async t => {
  const harness = await setup(t, {reauthenticate: async () => {throw {code: 'auth/invalid-credential'};}});
  await assert.rejects(harness.provider.value.changePassword(passwordValues), /Old password is incorrect/);
  assert.equal(harness.passwordCalls.length, 1);
  assert.equal(harness.passwordCalls[0].kind, 'reauth');
});

test('an account switch during reauthentication cannot update either account password', async t => {
  const pending = deferred();
  const harness = await setup(t, {reauthenticate: () => pending.promise});
  const changing = harness.provider.value.changePassword(passwordValues).catch(error => error);
  await tick(); harness.emit(harness.user('synthetic-b')); await harness.flush();
  pending.resolve();
  assert.equal((await changing).status, 401);
  assert.equal(harness.passwordCalls.filter(call => call.kind === 'update').length, 0);
});

test('revoked account access after reauthentication stops the password update', async t => {
  const harness = await setup(t, {fetch: (_url, _init, call) => response(call === 2 ? 403 : 200)});
  await assert.rejects(harness.provider.value.changePassword(passwordValues), error => error.status === 403);
  assert.equal(harness.passwordCalls.filter(call => call.kind === 'update').length, 0);
});

test('leaving a password screen during reauthentication cancels before the password write', async t => {
  const pending = deferred(); const controller = new AbortController();
  const harness = await setup(t, {reauthenticate: () => pending.promise});
  const changing = harness.provider.value.changePassword(passwordValues, {signal: controller.signal}).catch(error => error);
  await tick(); controller.abort(); pending.resolve();
  assert.match((await changing).message, /cancelled/);
  assert.equal(harness.passwordCalls.filter(call => call.kind === 'update').length, 0);
});

test('a profile save finishing after an account switch cannot replace the new profile', async t => {
  const pending = deferred();
  const harness = await setup(t, {saveDetails: () => pending.promise});
  const saving = harness.provider.value.saveProfile({name: 'Synthetic Old Account'}).catch(error => error);
  await tick(); harness.emit(harness.user('synthetic-b')); await harness.flush();
  pending.resolve({name: 'Synthetic Old Account'});
  assert.equal((await saving).status, 401);
  assert.equal(harness.provider.value.session.user.uid, 'synthetic-b');
  assert.notEqual(harness.provider.value.session.profile.name, 'Synthetic Old Account');
});

test('invalid profile details never reach an authenticated mutation', async t => {
  const harness = await setup(t);
  await assert.rejects(harness.provider.value.saveProfile({name: '  '}), /Name is required/);
  assert.equal(harness.calls.length, 0);
});

test('a late photo upload cannot refresh or change the replacement account', async t => {
  const pending = deferred();
  const harness = await setup(t, {savePhoto: () => pending.promise});
  const saving = harness.provider.value.uploadProfilePhoto({synthetic: true}).catch(error => error);
  await tick(); harness.emit(harness.user('synthetic-b')); await harness.flush();
  pending.resolve('https://storage.example.invalid/old-account.png');
  assert.equal((await saving).status, 401);
  assert.equal(harness.provider.value.session.user.uid, 'synthetic-b');
  assert.equal(harness.provider.value.session.profile.photoURL, undefined);
});

test('storage usage is account-scoped and ignores an old account response', async t => {
  const pending = deferred();
  const harness = await setup(t, {fetch: () => pending.promise});
  const loading = harness.provider.value.getStorageUsage().catch(error => error);
  await tick(); harness.emit(harness.user('synthetic-b')); await harness.flush();
  pending.resolve(response(200, {usedBytes: 123, quotaBytes: 1024}));
  assert.equal((await loading).status, 401);
  assert.equal(harness.calls[0].url, 'https://api.example.invalid/api/storage-usage');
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

test('visible file previews share one fresh patient read and each require a current owned file', async t => {
  const key = 'clients/synthetic-a/inputs/sample.jpg'; const pdf = 'clients/synthetic-a/inputs/referral.pdf';
  let reads = 0;
  const harness = await setup(t, {patientRead: async () => {reads++; await tick(); return {exists: () => true, data: () => ({status: 'saved', additionalFiles: [{name: 'sample.jpg', s3Key: key}, {name: 'referral.pdf', s3Key: pdf}]})};},
    fetch: url => response(200, url.includes('/api/download-url') ? {presignedUrl: 'https://storage.example.invalid/file'} : {})});
  const patient = {id: 'p', status: 'saved', additionalFiles: [{name: 'sample.jpg', s3Key: key}, {name: 'referral.pdf', s3Key: pdf}]};
  const result = await Promise.all(patient.additionalFiles.map(file => harness.provider.value.getFilePreview(patient, file)));
  assert.equal(reads, 1); assert.equal(result.length, 2);
  assert.equal(result[0].sessionKey, harness.provider.value.session.key);
  assert.equal(harness.calls.filter(call => call.url.includes('/api/download-url')).length, 2);
  await assert.rejects(harness.provider.value.getFilePreview(patient, {s3Key: 'clients/foreign/sample.jpg'}), /unavailable/);
});

test('automatic previews reject removed files, unreleased reports and account changes before returning URLs', async t => {
  const file = {name: 'sample.jpg', s3Key: 'clients/synthetic-a/inputs/sample.jpg'};
  let removed = true; const signed = deferred(); let signing = false;
  const harness = await setup(t, {patientRead: async () => ({exists: () => true, data: () => ({status: 'pending', additionalFiles: removed ? [] : [file]})}),
    fetch: url => {if (url.includes('/api/download-url')) {signing = true; return signed.promise;} return response(200, {});}});
  const patient = {id: 'p', status: 'pending', additionalFiles: [file], pdfs: [{source: 'report-builder', name: 'draft.pdf', s3Key: 'clients/synthetic-a/reports/draft.pdf'}]};
  await assert.rejects(harness.provider.value.getFilePreview(patient, file), /no longer available/);
  await assert.rejects(harness.provider.value.getFilePreview(patient, patient.pdfs[0]), /unavailable/);
  assert.equal(signing, false);
  removed = false;
  const pending = harness.provider.value.getFilePreview(patient, file);
  await tick(); await tick(); assert.equal(signing, true);
  const other = harness.user('synthetic-b'); harness.emit(other); await harness.flush();
  signed.resolve(response(200, {presignedUrl: 'https://storage.example.invalid/file'}));
  await assert.rejects(pending, /session|account|changed/i);
});
