import {validateAttachment} from './attachments.js';
import {ownsFile} from './patients.js';
import {isSafeUrl} from './config.js';
export function registrationForm(values) {
  const name = String(values.name || '').trim(); const rawAge = String(values.age ?? '').trim(); const age = Number(rawAge);
  if (!name || name.length > 255) throw new Error('Enter the patient name (up to 255 characters).');
  if (!rawAge || !Number.isFinite(age) || age < 0 || age > 130) throw new Error('Enter an age between 0 and 130.');
  const form = Object.fromEntries(['sex','hospitalId','referringCentre','clinicalSummary','clinicalQuestion'].filter(key => typeof values[key] === 'string').map(key => [key, values[key]]));
  Object.assign(form, {name, age: rawAge});
  return form;
}
export async function uploadRegistrationSource({entry, uid, api, putFile, ensureCurrent, onChange = () => {}}) {
  const ensure = () => {ensureCurrent(); if (entry.cancelled) throw new Error('The document upload was cancelled.');};
  validateAttachment(entry); ensure();
  if (entry.uploaded) {if (!ownsFile(entry.uploaded.s3Key, uid)) throw new Error('The document belongs to another account.'); return entry.uploaded;}
  const result = await api('/api/upload-url', {method: 'POST', body: JSON.stringify({fileName: entry.name, contentType: entry.contentType, expectedSize: entry.size})});
  ensure();
  if (!ownsFile(result.key, uid) || !isSafeUrl(result.presignedPutUrl, 'production')) throw new Error('The upload destination could not be verified.');
  await putFile(result.presignedPutUrl, entry, progress => {ensure(); onChange(progress);}, ensure);
  ensure();
  entry.uploaded = {name: entry.name, size: entry.size, contentType: entry.contentType, s3Key: result.key, type: 'referral'};
  return entry.uploaded;
}
export function extractRegistration({entry, api}) {
  if (!entry?.uploaded) throw new Error('Upload the source document first.');
  return api('/api/mobile/intake/extract', {method: 'POST', body: JSON.stringify({document: entry.uploaded})});
}
export function saveRegistration({attempt, api}) {
  const form = registrationForm(attempt.form);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(attempt.idempotencyKey || '')) throw new Error('This patient could not be prepared. Please reopen registration.');
  return api('/api/mobile/patients', {method: 'POST', body: JSON.stringify({form, status: 'saved', idempotencyKey: attempt.idempotencyKey, additionalFiles: attempt.entry?.uploaded ? [attempt.entry.uploaded] : []})});
}

export function registrationFailurePolicy(error, previouslyUncertain = false) {
  const definitive = [400,403,404,409,413,415,422].includes(error?.status);
  const uncertain = previouslyUncertain || !definitive;
  return {locked: uncertain, uncertain};
}
