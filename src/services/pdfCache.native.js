import * as FileSystem from 'expo-file-system/legacy';
export const previewCacheDirectory = FileSystem.cacheDirectory ? `${FileSystem.cacheDirectory}nc-pdf-previews/` : null;
export async function ensurePreviewCache() {
  if (!previewCacheDirectory) throw new Error('PDF storage is unavailable.');
  await FileSystem.makeDirectoryAsync(previewCacheDirectory, {intermediates: true});
}
export async function clearPreviewCache() {
  if (!previewCacheDirectory) return;
  // A second attempt handles a transient reader/file handle. Persistent failure
  // blocks the next account workspace rather than retaining another owner's PDF.
  try {await FileSystem.deleteAsync(previewCacheDirectory, {idempotent: true});}
  catch {await FileSystem.deleteAsync(previewCacheDirectory, {idempotent: true});}
}
export async function removePreviewFile(uri, options) {
  try {await FileSystem.deleteAsync(uri, options);}
  catch {await FileSystem.deleteAsync(uri, options);}
}
