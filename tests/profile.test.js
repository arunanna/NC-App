import test from 'node:test';
import assert from 'node:assert/strict';
import {formatStorageBytes, MAX_PROFILE_PHOTO_BYTES, profileDetails, profileDetailsPatch, profilePhotoPatch, profilePhotoUrl, replaceProfilePhoto, storageSummary, validateProfileDetails, validateProfilePhoto} from '../src/domain/profile.js';

test('profile details use the same professional field names as the web app', () => {
  assert.deepEqual(profileDetails({phoneNumber: 'synthetic', designation: 'Consultant', department: 'Neurology', hospitalName: 'Sample Hospital', branch: 'Demo city'}), [
    ['Phone', 'synthetic'], ['Designation', 'Consultant'], ['Speciality', 'Neurology'], ['Hospital / Affiliation', 'Sample Hospital'], ['City', 'Demo city'],
  ]);
});

test('profile photos match the web format and five-MiB limit', () => {
  assert.equal(validateProfilePhoto({contentType: 'image/png', size: MAX_PROFILE_PHOTO_BYTES}).extension, 'png');
  for (const size of [0, -1, NaN, MAX_PROFILE_PHOTO_BYTES + 1]) assert.throws(() => validateProfilePhoto({contentType: 'image/jpeg', size}), /5 MB/);
  assert.throws(() => validateProfilePhoto({contentType: 'image/svg+xml', size: 10}), /JPEG/);
  assert.equal(profilePhotoUrl('https://storage.example.invalid/avatar.png'), 'https://storage.example.invalid/avatar.png');
  for (const url of ['file:///private/photo', 'javascript:alert(1)', 'https://user:password@example.invalid/a', 'data:image/svg+xml;base64,AAAA']) assert.equal(profilePhotoUrl(url), '');
});

test('photo updates allow only photoURL after approval and exact email checks', () => {
  const user = {email: 'synthetic@example.invalid'};
  const profile = {email: user.email, role: 'client', emailVerified: true};
  const url = 'https://storage.example.invalid/avatar.png';
  assert.deepEqual(profilePhotoPatch(profile, user, url), {photoURL: url});
  for (const patch of [{role: 'admin'}, {email: 'other@example.invalid'}, {emailVerified: false}, {approvalStatus: 'declined'}]) assert.throws(() => profilePhotoPatch({...profile, ...patch}, user, url), /access/);
  assert.throws(() => profilePhotoPatch(null, user, url), /access/);
  assert.throws(() => profilePhotoPatch(profile, user, 'file:///private/photo'), /unavailable/);
});

test('profile saving requires a name and cannot change identity, approval, storage plan or photo', () => {
  const user = {email: 'synthetic@example.invalid'};
  const profile = {email: user.email, role: 'client', emailVerified: true};
  const patch = profileDetailsPatch(profile, user, {name: '  Synthetic Doctor  ', designation: 'Consultant', department: 'Neurology', branch: 'Demo city',
    email: 'other@example.invalid', role: 'admin', emailVerified: false, storagePlan: 'max', photoURL: 'https://other.invalid/a.png'});
  assert.deepEqual(patch, {name: 'Synthetic Doctor', designation: 'Consultant', department: 'Neurology', hospitalName: '', branch: 'Demo city', phoneNumber: ''});
  assert.throws(() => validateProfileDetails({name: '  '}), /Name is required/);
  for (const changes of [{role: 'admin'}, {email: 'other@example.invalid'}, {emailVerified: false}, {approvalStatus: 'declined'}]) assert.throws(() => profileDetailsPatch({...profile, ...changes}, user, {name: 'Synthetic'}), /access/);
});

test('storage usage does not invent zeroes for unavailable data and caps the meter at its allowance', () => {
  assert.equal(formatStorageBytes(0), '0 B');
  assert.equal(formatStorageBytes(2.4 * 1024 ** 3), '2.4 GB');
  assert.equal(formatStorageBytes(10 * 1024 ** 3), '10 GB');
  assert.equal(formatStorageBytes(undefined), 'Unavailable');
  assert.throws(() => storageSummary({}), /unavailable/);
  assert.throws(() => storageSummary({usedBytes: -1, quotaBytes: 100}), /unavailable/);
  assert.deepEqual([storageSummary({usedBytes: 120, quotaBytes: 100}).fill, storageSummary({usedBytes: 120, quotaBytes: 100}).percentLabel], [100, '120% used']);
});

const photo = {contentType: 'image/png', size: 3, readBytes: async () => new Uint8Array([1, 2, 3])};
test('an account change while reading a photo prevents any upload', async () => {
  let current = true; let uploaded = false;
  await assert.rejects(replaceProfilePhoto({uid: 'synthetic-owner', photo: {...photo, readBytes: async () => {current = false; return new Uint8Array([1, 2, 3]);}},
    ensureCurrent: () => {if (!current) throw new Error('Session changed');}, upload: async () => {uploaded = true;}, commit: async () => {}}), /Session changed/);
  assert.equal(uploaded, false);
});

test('a stale upload is cleaned up and cannot update the replacement account', async () => {
  let current = true; let cleaned = false; let committed = false;
  await assert.rejects(replaceProfilePhoto({uid: 'synthetic-owner', photo, ensureCurrent: () => {if (!current) throw new Error('Session changed');},
    upload: async key => {assert.match(key, /^profile-images\/synthetic-owner\/\d{13}_avatar-[a-z0-9]+\.png$/); current = false; return {url: 'https://storage.example.invalid/a.png', cleanup: async () => {cleaned = true;}};},
    commit: async () => {committed = true;}}), /Session changed/);
  assert.equal(cleaned, true); assert.equal(committed, false);
});

test('an uncertain profile write retains a potentially referenced photo', async () => {
  let cleaned = false;
  await assert.rejects(replaceProfilePhoto({uid: 'synthetic-owner', photo, ensureCurrent() {}, upload: async () => ({url: 'https://storage.example.invalid/a.png', cleanup: async () => {cleaned = true;}}),
    commit: async () => {throw new Error('Write outcome unknown');}}), /Write outcome unknown/);
  assert.equal(cleaned, false);
});
