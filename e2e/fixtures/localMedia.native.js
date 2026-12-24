import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {prepareMediaPreview} from '../../src/services/mediaPreview';
import {ensurePreviewCache, previewCacheDirectory} from '../../src/services/pdfCache';
export async function retainSelectedFile(entry) {
  await ensurePreviewCache();
  const extension = entry.name.split('.').pop().replace(/[^a-z0-9]/gi, '');
  const uri = `${previewCacheDirectory}demo-input-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  try {await FileSystem.copyAsync({from: entry.uri, to: uri});}
  catch (error) {await FileSystem.deleteAsync(uri, {idempotent: true}).catch(() => {}); throw error;}
  return {url: uri, cleanup: () => FileSystem.deleteAsync(uri, {idempotent: true}).catch(() => {})};
}
export async function shareSample(preview) {
  const resource = await prepareMediaPreview(preview, 'pdf', () => {});
  await Sharing.shareAsync(resource.uri, {dialogTitle: 'Share or save demo file', mimeType: preview.file.contentType});
}
