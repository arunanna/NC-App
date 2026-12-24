import {profileAccess, profilePatch} from './patients.js';

const photoTypes = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif'};
export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;

export function validateProfilePhoto(photo) {
  if (!photoTypes[photo?.contentType]) throw new Error('Choose a JPEG, PNG, WebP or GIF photo.');
  if (!Number.isInteger(photo.size) || photo.size <= 0 || photo.size > MAX_PROFILE_PHOTO_BYTES) throw new Error('Choose a photo no larger than 5 MB.');
  return {contentType: photo.contentType, extension: photoTypes[photo.contentType]};
}

// The authenticated email remains authoritative; professional labels match web.
export function profileDetails(profile = {}) {
  return [['Phone', profile.phoneNumber], ['Designation', profile.designation], ['Speciality', profile.department], ['Hospital / Affiliation', profile.hospitalName], ['City', profile.branch]];
}

export function profilePhotoUrl(value) {
  if (typeof value !== 'string') return '';
  if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(value)) return value;
  try {const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? value : '';}
  catch {return '';}
}

export function profilePhotoPatch(profile, user, url) {
  if (profileAccess(profile, user) !== 'approved') throw new Error('Your account access could not be verified.');
  if (typeof url !== 'string' || !url.startsWith('https://') || !profilePhotoUrl(url)) throw new Error('The uploaded photo is unavailable.');
  return {photoURL: url};
}

export function validateProfileDetails(input) {
  const patch = profilePatch(input);
  if (!patch.name) throw new Error('Name is required.');
  return patch;
}

export function profileDetailsPatch(profile, user, input) {
  if (profileAccess(profile, user) !== 'approved') throw new Error('Your account access could not be verified.');
  return validateProfileDetails(input);
}

export function formatStorageBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(Number.isInteger(gb) || gb >= 10 ? 0 : 1)} GB`;
  const mb = bytes / 1024 ** 2;
  if (mb >= 1) return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

export function storageSummary(data) {
  if (!Number.isFinite(data?.usedBytes) || data.usedBytes < 0 || !Number.isFinite(data.quotaBytes) || data.quotaBytes <= 0) throw new Error('Storage usage is unavailable.');
  const percent = data.usedBytes / data.quotaBytes * 100;
  return {...data, percent, fill: Math.min(100, percent), percentLabel: `${percent < 10 ? percent.toFixed(1) : Math.round(percent)}% used`};
}

// No profile write can follow an upload that belongs to a stale account.
export async function replaceProfilePhoto({uid, photo, ensureCurrent, upload, commit}) {
  const metadata = validateProfilePhoto(photo);
  if (typeof uid !== 'string' || !uid || uid.includes('/') || uid.length > 128) throw new Error('Please sign in again.');
  ensureCurrent();
  const bytes = await photo.readBytes();
  ensureCurrent();
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== photo.size) throw new Error('The photo could not be read. Please choose it again.');
  const key = `profile-images/${uid}/${Date.now()}_avatar-${Math.random().toString(36).slice(2)}.${metadata.extension}`;
  let uploaded; let commitStarted = false;
  try {
    uploaded = await upload(key, bytes, metadata.contentType);
    ensureCurrent();
    commitStarted = true;
    await commit(uploaded.url);
    ensureCurrent();
    return uploaded.url;
  } catch (error) {
    // An uncertain profile write may already reference the new image.
    if (uploaded && !commitStarted) await uploaded.cleanup().catch(() => {});
    throw error;
  }
}
