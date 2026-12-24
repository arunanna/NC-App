import { ownsFile } from './patients.js';
import { isSafeUrl } from './config.js';

// Doctor uploads exclude admin-only clinical reports. Keep other contracts in
// sync with the web uploadClient/documentTypes modules.
export const DOCUMENT_TYPES = [['clinical-profile', 'Clinical profile'], ['veeg', 'Video-EEG'], ['referral', 'Referral'], ['other', 'Other']];
export const DOCUMENT_MIME = {pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain', csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp'};
export const VIDEO_TYPES = [['eeg', 'EEG'], ['veeg', 'VEEG'], ['semiology', 'Semiology'], ['other', 'Others']];
export const VIDEO_MIME = {mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo'};
export function validateAttachment(file) {
  const name = typeof file?.name === 'string' ? file.name.trim() : '';
  const extension = name.split('.').pop().toLowerCase();
  if (!name || name.length > 255 || !Object.hasOwn(DOCUMENT_MIME, extension)) throw new Error('Choose a PDF, Office document, text file or JPEG/PNG/GIF/WebP image.');
  const limit = (extension === 'pptx' ? 500 : 25) * 1024 * 1024;
  if (!Number.isSafeInteger(file.size) || file.size <= 0) throw new Error('This file is empty or its size could not be read.');
  if (file.size > limit) throw new Error(`${name} exceeds the ${extension === 'pptx' ? '500' : '25'} MB limit.`);
  return {...file, name, contentType: DOCUMENT_MIME[extension]};
}

// Registration remains documents-only. Patient inputs opt into the separate
// video contract, with its own categories, size ceiling and finalize endpoint.
export function validateInput(file) {
  const name = typeof file?.name === 'string' ? file.name.trim() : '';
  const extension = name.split('.').pop().toLowerCase();
  if (!Object.hasOwn(VIDEO_MIME, extension)) return {...validateAttachment(file), kind: 'document'};
  if (name.length > 255 || !Number.isSafeInteger(file.size) || file.size <= 0) throw new Error('This video is empty or its size could not be read.');
  if (file.size > 500 * 1024 * 1024) throw new Error(`${name} exceeds the 500 MB video limit.`);
  return {...file, name, kind: 'video', contentType: VIDEO_MIME[extension]};
}

// Each staged entry retains its key after a successful PUT. Finalization retries
// reuse that key (the server deduplicates it), avoiding repeat uploads.
export async function uploadAttachments({patientId, uid, entries, existingCount = 0, existingKeys = [], existingVideoCount = 0, existingVideoKeys = [], api, putFile, ensureCurrent, onChange = () => {}}) {
  if (typeof patientId !== 'string' || !patientId || ['.', '..'].includes(patientId) || patientId.includes('/')) throw new Error('This patient is unavailable.');
  if (!entries.length || entries.length > 10) throw new Error('Select between 1 and 10 attachments.');
  const unattached = entries.filter(entry => !entry.attached);
  const validated = new Map(unattached.map(entry => [entry, validateInput(entry)]));
  if (existingCount + unattached.filter(entry => validated.get(entry).kind !== 'video' && !existingKeys.includes(entry.uploaded?.s3Key)).length > 50) throw new Error('A patient can have at most 50 documents.');
  if (existingVideoCount + unattached.filter(entry => validated.get(entry).kind === 'video' && !existingVideoKeys.includes(entry.uploaded?.s3Key)).length > 10) throw new Error('A patient can have at most 10 videos.');
  for (const entry of unattached) {
    if (entry.type === 'clinical-report') throw new Error('Only admins can attach clinical reports. Choose another document category.');
    const video = validated.get(entry).kind === 'video';
    if (!(video ? VIDEO_TYPES : DOCUMENT_TYPES).some(([value]) => value === (video ? entry.category : entry.type))) throw new Error(`Choose a ${video ? 'video' : 'document'} category for every attachment.`);
    if (entry.uploaded && !ownsFile(entry.uploaded.s3Key, uid)) throw new Error('The uploaded file does not belong to this account.');
  }
  for (const entry of unattached) {
    ensureCurrent();
    const ensureEntry = () => { ensureCurrent(); if (entry.cancelled) throw new Error('The attachment was cancelled.'); };
    ensureEntry();
    onChange(entry, {error: '', state: 'uploading', progress: entry.uploaded ? 100 : 0});
    try {
      const validatedFile = validated.get(entry);
      const video = validatedFile.kind === 'video';
      if (!entry.uploaded) {
        const result = await api('/api/upload-url', {method: 'POST', body: JSON.stringify({fileName: validatedFile.name, contentType: validatedFile.contentType, expectedSize: validatedFile.size})});
        ensureCurrent();
        if (!ownsFile(result.key, uid) || !isSafeUrl(result.presignedPutUrl, 'production')) throw new Error('The upload destination could not be verified.');
        entry.name = validatedFile.name; entry.contentType = validatedFile.contentType; entry.kind = validatedFile.kind;
        await putFile(result.presignedPutUrl, entry, progress => { ensureEntry(); onChange(entry, {progress}); }, ensureEntry);
        ensureCurrent();
        entry.uploaded = {name: entry.name, size: entry.size, contentType: entry.contentType, s3Key: result.key,
          presignedUrl: result.presignedGetUrl || '', presignedUrlExpiresAt: result.presignedUrlExpiresAt || ''};
      }
      ensureEntry();
      onChange(entry, {state: 'attaching', progress: 100});
      const collection = video ? 'videos' : 'documents';
      await api(`/api/patients/${encodeURIComponent(patientId)}/${collection}`, {method: 'POST', body: JSON.stringify({[collection]: [{...entry.uploaded, ...(video ? {category: entry.category} : {type: entry.type})}]})});
      ensureEntry();
      entry.attached = true;
      onChange(entry, {state: 'attached', progress: 100});
    } catch (error) {
      ensureCurrent(); onChange(entry, {state: 'failed', error: error.message || 'The upload failed. Please retry.'}); throw error;
    }
  }
  return entries.filter(entry => entry.attached).length;
}
