import {openDocument} from '../../src/services/documents';
export async function retainSelectedFile(entry) {
  const url = URL.createObjectURL(entry.file);
  return {url, cleanup: async () => URL.revokeObjectURL(url)};
}
export async function shareSample(preview) { await openDocument(preview.url, preview.file, true); }
