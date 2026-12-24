import test from 'node:test';
import assert from 'node:assert/strict';
import {createMediaActions} from '../src/services/mediaActionCore.js';
const preview = {url: 'https://files.example.invalid/photo', file: {fileName: 'selected-photo.jpg', contentType: 'image/jpeg'}};
function setup(overrides = {}) {
  const calls = [];
  const perform = createMediaActions({cacheDirectory: 'cache/', makeId: () => 'test',
    requestSavePermission: async () => calls.push('permission'), isSharingAvailable: async () => true,
    downloadFile: async () => {calls.push('download'); return {status: 200};},
    saveFile: async path => calls.push(['save', path]), shareFile: async path => calls.push(['share', path]),
    removeFile: async path => calls.push(['cleanup', path]), ...overrides});
  return {perform, calls};
}
test('Save writes to the library and Share opens the sheet, without conflating either action', async () => {
  const save = setup(); await save.perform(preview, 'save');
  assert.deepEqual(save.calls, ['permission', 'download', ['save', 'cache/nc-export-test.jpg'], ['cleanup', 'cache/nc-export-test.jpg']]);
  const share = setup(); await share.perform(preview, 'share');
  assert.deepEqual(share.calls, ['download', ['share', 'cache/nc-export-test.jpg'], ['cleanup', 'cache/nc-export-test.jpg']]);
});
test('denied add-only permission prevents downloading or saving', async () => {
  const {perform, calls} = setup({requestSavePermission: async () => {throw new Error('denied');}});
  await assert.rejects(perform(preview, 'save'), /denied/); assert.deepEqual(calls, []);
});
test('account or gallery changes during permission/download prevent export and clean downloaded bytes', async () => {
  for (const action of ['share', 'save']) {
    let current = true;
    const {perform, calls} = setup({downloadFile: async () => {current = false; return {status: 200};}});
    await assert.rejects(perform(preview, action, () => {if (!current) throw new Error('session changed');}), /session changed/);
    assert.equal(calls.some(call => Array.isArray(call) && ['save', 'share'].includes(call[0])), false);
    assert.deepEqual(calls.at(-1), ['cleanup', 'cache/nc-export-test.jpg']);
  }
  let current = true;
  const permission = setup({requestSavePermission: async () => {current = false;}});
  await assert.rejects(permission.perform(preview, 'save', () => {if (!current) throw new Error('closed');}), /closed/);
  assert.deepEqual(permission.calls, []);
});
test('failed library writes and failed share sheets still remove temporary copies', async () => {
  for (const action of ['share', 'save']) {
    const {perform, calls} = setup({[action === 'save' ? 'saveFile' : 'shareFile']: async () => {throw new Error('unavailable');}});
    await assert.rejects(perform(preview, action), /unavailable/);
    assert.deepEqual(calls.at(-1), ['cleanup', 'cache/nc-export-test.jpg']);
  }
});
