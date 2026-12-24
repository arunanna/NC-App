import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {File} from 'expo-file-system';
import {validateProfilePhoto} from '../domain/profile';

export async function pickProfilePhoto() {
  const result = await ImagePicker.launchImageLibraryAsync({mediaTypes: ['images'], allowsMultipleSelection: false, quality: 1, exif: false, base64: false, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible});
  if (result.canceled) return null;
  const asset = result.assets[0];
  const info = await FileSystem.getInfoAsync(asset.uri);
  const metadata = validateProfilePhoto({size: info.size ?? asset.fileSize, contentType: asset.mimeType});
  const directory = `${FileSystem.cacheDirectory}nc-profile-photos/`;
  await FileSystem.makeDirectoryAsync(directory, {intermediates: true});
  const uri = `${directory}${Date.now()}-${Math.random().toString(36).slice(2)}.${metadata.extension}`;
  try {await FileSystem.copyAsync({from: asset.uri, to: uri});}
  catch (error) {await FileSystem.deleteAsync(uri, {idempotent: true}).catch(() => {}); throw error;}
  return {uri, size: info.size ?? asset.fileSize, contentType: metadata.contentType,
    readBytes: () => new File(uri).bytes(), cleanup: () => FileSystem.deleteAsync(uri, {idempotent: true})};
}
