import test from 'node:test';
import assert from 'node:assert/strict';
import {createPdfPreviewLoader, isPdfDocument} from '../src/domain/pdfPreview.js';
test('PDF preview retains only its temporary file until the reader closes', async () => {
  const removed = []; const load = createPdfPreviewLoader({cacheDirectory: 'file:///cache/', makeId: () => 'test', downloadFile: async () => ({status: 200}), removeFile: async uri => removed.push(uri)});
  const preview = await load('https://example.invalid/file');
  assert.equal(preview.uri, 'file:///cache/nc-preview-test.pdf'); assert.deepEqual(removed, []);
  await preview.cleanup(); assert.deepEqual(removed, [preview.uri]);
});
test('late and failed preview downloads are cleaned and never published', async () => {
  for (const stale of [false, true]) {
    const removed = []; let current = true;
    const load = createPdfPreviewLoader({cacheDirectory: 'file:///cache/', makeId: () => 'test', downloadFile: async () => {if (stale) current = false; return {status: stale ? 200 : 403};}, removeFile: async uri => removed.push(uri)});
    await assert.rejects(load('https://example.invalid/file', () => {if (!current) throw new Error('stale');}));
    assert.equal(removed.length, 1);
  }
});
test('PDF selection recognizes MIME and filenames without treating all documents as PDFs', () => {
  assert.equal(isPdfDocument({contentType: 'application/pdf'}), true); assert.equal(isPdfDocument({fileName: 'report.PDF'}), true); assert.equal(isPdfDocument({name: 'photo.jpg'}), false);
});
