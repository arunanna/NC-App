import {Platform} from 'react-native';
import {Asset as BundledAsset} from 'expo-asset';
import {Asset as LibraryAsset, requestPermissionsAsync} from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {createMediaActions} from './mediaActionCore';
import {previewCacheDirectory, ensurePreviewCache, removePreviewFile} from './pdfCache';

const perform = createMediaActions({
  cacheDirectory: previewCacheDirectory, prepareDirectory: ensurePreviewCache,
  removeFile: removePreviewFile, isSharingAvailable: Sharing.isAvailableAsync, shareFile: Sharing.shareAsync,
  requestSavePermission: async () => {
    // Modern Android can add app-owned MediaStore files without reading the
    // user's library. iOS requests add-only access, only after pressing Save.
    if (Platform.OS === 'android' && Number(Platform.Version) >= 29) return;
    const permission = await requestPermissionsAsync(true, []);
    if (!permission.granted) throw new Error('Allow saving to Photos in your device settings to save this file.');
  },
  downloadFile: async (preview, path) => {
    let uri = preview.url;
    if (preview.asset) {const asset = BundledAsset.fromModule(preview.asset); await asset.downloadAsync(); uri = asset.localUri || asset.uri;}
    if (uri.startsWith('file://')) {await FileSystem.copyAsync({from: uri, to: path}); return {status: 200};}
    return FileSystem.downloadAsync(uri, path);
  },
  saveFile: async path => {await LibraryAsset.create(path);},
});
export async function exportMedia(preview, action, assertCurrent) {
  await perform(preview, action, assertCurrent);
  return action === 'save' ? {message: Platform.OS === 'ios' ? 'Saved to Photos.' : 'Saved to Gallery.'} : {};
}
