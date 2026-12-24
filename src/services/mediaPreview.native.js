import {Asset} from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import {createPdfPreviewLoader} from '../domain/pdfPreview';
import {previewCacheDirectory, ensurePreviewCache, removePreviewFile} from './pdfCache';
const load = createPdfPreviewLoader({downloadFile: FileSystem.downloadAsync, removeFile: removePreviewFile, cacheDirectory: previewCacheDirectory, prepareDirectory: ensurePreviewCache});

export async function prepareMediaPreview(preview, kind, assertCurrent) {
  assertCurrent();
  // Only the local fixture provider supplies bundled assets. Live URLs always
  // come from fresh patient membership and the authorized download endpoint.
  if (preview.asset) {
    const asset = Asset.fromModule(preview.asset);
    await asset.downloadAsync(); assertCurrent();
    return {uri: asset.localUri || asset.uri, cleanup: async () => {}};
  }
  if (preview.url.startsWith('file://')) return {uri: preview.url, cleanup: async () => {}};
  if (kind === 'video') return {uri: preview.url, cleanup: async () => {}};
  const extension = kind === 'pdf' ? 'pdf' : /\.(jpe?g|png|gif|webp)$/i.exec(preview.file.fileName || preview.file.name || '')?.[1] || 'jpg';
  return load(preview.url, assertCurrent, extension);
}
