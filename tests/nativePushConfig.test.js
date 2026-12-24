import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {androidPushRegistration, firebaseStorageBucket} = createRequire(import.meta.url)('../config/nativePush.cjs');
test('Android registration must match both Firebase environment and package', () => {
  const root = mkdtempSync(join(tmpdir(), 'nc-public-registration-'));
  try {
    mkdirSync(join(root, 'config'));
    writeFileSync(join(root,'config/google-services.json'), JSON.stringify({project_info: {project_id: 'synthetic-dev', storage_bucket: 'synthetic-dev.firebasestorage.app'}, client: [{client_info: {android_client_info: {package_name: 'com.neuroclarity.doctors'}}}]}));
    assert.equal(androidPushRegistration(root, './config/google-services.json', 'synthetic-dev'), true);
    assert.throws(() => androidPushRegistration(root, './config/google-services.json', 'synthetic-prod'), /must match/);
    assert.throws(() => androidPushRegistration(root, '../.env', 'synthetic-dev'), /public Android/);
    assert.equal(androidPushRegistration(root, '', 'synthetic-dev'), false);
    assert.equal(firebaseStorageBucket(root, './config/google-services.json', 'synthetic-dev'), 'synthetic-dev.firebasestorage.app');
    assert.equal(firebaseStorageBucket(root, '', 'synthetic-dev', 'synthetic-assets.appspot.com'), 'synthetic-assets.appspot.com');
    assert.equal(firebaseStorageBucket(root, '', 'synthetic-dev'), '');
    assert.throws(() => firebaseStorageBucket(root, './config/google-services.json', 'synthetic-prod'), /must match/);
    assert.throws(() => firebaseStorageBucket(root, '', 'synthetic-dev', 'https://private.invalid'), /public Firebase Storage/);
  } finally {rmSync(root, {recursive: true, force: true});}
});
