// Local test harness only. index.js excludes this branch from release builds.
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Platform} from 'react-native';
import {Asset} from 'expo-asset';
import {sampleMedia} from './media';
import {retainSelectedFile, shareSample} from './localMedia';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {Workspace, PdfReaderHost} from '../../App';
import {AppContext} from '../../src/state/AppContext';
import {NoticeModal} from '../../src/ui/components';
import {DEMO_PATIENTS, DEMO_PROFILE, DEMO_USER} from '../../tests/fixtures/patients';
import {matchesPatient, canOpenFile, STATUS_OPTIONS} from '../../src/domain/patients';
import {validateProfileDetails} from '../../src/domain/profile';
import {cleanupAttachment} from '../../src/services/attachments';
import {uploadAttachments} from '../../src/domain/attachments';
import {validatePasswordChange} from '../../src/domain/password';
import {createPatientCache} from '../../src/domain/patientCache';
const syntheticSession = () => ({mode: 'live', access: 'approved', user: DEMO_USER, profile: DEMO_PROFILE, key: 'fixture'});
export default function FixtureApp() {
  const [session, setSession] = useState(() => process.env.EXPO_PUBLIC_E2E_SIGNED_IN === '1' ? syntheticSession() : null); const patients = useRef(DEMO_PATIENTS); const [notice, setNotice] = useState(null); const [pdfPreview, setPdfPreview] = useState(null); const read = useRef(false);
  const resources = useRef(new Map()); const epoch = useRef(0);
  const [patientCache] = useState(() => {const cache = createPatientCache(); cache.setSession(process.env.EXPO_PUBLIC_E2E_SIGNED_IN === '1' ? syntheticSession() : null); return cache;});
  const recordPatients = useCallback((values, key) => patientCache.recordSummaries(key, values), [patientCache]);
  const getPatientPreview = useCallback(id => patientCache.read('fixture', id), [patientCache]);
  useEffect(() => () => {for (const resource of resources.current.values()) resource.cleanup?.(); resources.current.clear();}, []);
  const getFilePreview = useCallback(async (patient, file) => {
    if (!session || !canOpenFile(patients.current.find(record => record.id === patient.id), file.s3Key, DEMO_USER.uid)) throw new Error('Unavailable');
    if (globalThis.__syntheticPreviewFailure) throw new Error('Synthetic preview unavailable.');
    const local = resources.current.get(file.s3Key);
    if (local) return {...local, file, sessionKey: session.key};
    const sample = sampleMedia(file);
    return {asset: sample.asset, url: Asset.fromModule(sample.asset).uri, thumbnail: sample.thumbnail ? Asset.fromModule(sample.thumbnail).uri : undefined, file, sessionKey: session.key};
  }, [session]);
  const assertFileCurrent = useCallback(preview => {if (!session || preview.sessionKey !== session.key) throw new Error('Preview closed.');}, [session]);
  const syntheticPassword = useRef('synthetic-only');
  const listPatients = useCallback(async filters => {
    if (globalThis.__deferPatientList) await new Promise(resolve => {globalThis.__resolvePatientList = resolve;});
    if (globalThis.__syntheticPatientListFailure) throw new Error('Synthetic refresh unavailable.');
    const matches = patients.current.filter(patient => matchesPatient(patient, filters.search, filters.status));
    const size = globalThis.__syntheticPatientPageSize || matches.length || 1;
    const start = Number(filters.cursor || 0); const end = start + size;
    return {patients: matches.slice(start, end), nextCursor: end < matches.length ? String(end) : null, hasNext: end < matches.length};
  }, []);
  const getPatient = useCallback(async id => {
    const version = epoch.current;
    const delay = Number(process.env.EXPO_PUBLIC_E2E_DETAIL_DELAY_MS || 0);
    if (delay > 0 && delay <= 10000) await new Promise(resolve => setTimeout(resolve, delay));
    if (globalThis.__deferPatientDetail) await new Promise(resolve => {globalThis.__resolvePatientDetail = resolve;});
    if (globalThis.__syntheticDetailFailure) throw new Error('Synthetic detail refresh unavailable.');
    const patient = globalThis.__syntheticDetailUnavailable ? null : patients.current.find(patient => patient.id === id);
    if (version !== epoch.current) throw new Error('Synthetic session changed.');
    patientCache.recordDetail('fixture', id, patient);
    return patient;
  }, [patientCache]);
  const getPatientCounts = useCallback(async () => {
    if (globalThis.__syntheticCountsUnavailable) throw new Error('Synthetic counts unavailable');
    return Object.fromEntries(STATUS_OPTIONS.map(option => [option.value, patients.current.filter(patient => matchesPatient(patient, '', option.value)).length]));
  }, []);
  const listInbox = useCallback(async cursor => {
    if (globalThis.__deferInboxLoad) await new Promise(resolve => {globalThis.__resolveInboxLoad = resolve;});
    const delay = Number(process.env.EXPO_PUBLIC_E2E_INBOX_DELAY_MS || 0);
    if (delay > 0 && delay <= 10000) await new Promise(resolve => setTimeout(resolve, delay));
    return {notifications: cursor ? [{id: 'b'.repeat(64), patientId: 'demo-002', patientName: 'Demo Patient 002', kind: 'status-changed', toStatus: 'saved', createdAt: '2026-12-18T00:00:00Z'}]
      : [{id: 'a'.repeat(64), patientId: 'demo-001', patientName: 'Demo Patient 001', kind: 'report-ready', createdAt: '2026-12-19T00:00:00Z', readAt: read.current ? '2026-12-19T00:00:01Z' : null}],
    nextCursor: globalThis.__syntheticInboxPages && !cursor ? 'synthetic-next' : null};
  }, []);
  const getStorageUsage = useCallback(async () => {
    if (globalThis.__syntheticStorageUnavailable) throw new Error('Synthetic storage failure');
    return {usedBytes: Math.round(2.4 * 1024 ** 3), quotaBytes: 10 * 1024 ** 3, storagePlan: 'free', storagePlanName: 'Free', patientCount: DEMO_PATIENTS.length};
  }, []);
  const uploadProfilePhoto = async (photo, {signal, onProgress} = {}) => {
    const bytes = await photo.readBytes();
    if (signal?.aborted) throw new Error('Photo upload cancelled.');
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    const url = `data:${photo.contentType};base64,${globalThis.btoa(binary)}`;
    onProgress?.(100);
    setSession(current => current?.key === 'fixture' ? {...current, profile: {...current.profile, photoURL: url}} : current);
    return url;
  };
  const saveProfile = async values => {
    const patch = validateProfileDetails(values);
    if (globalThis.__syntheticProfileSaveFailure) throw new Error('Profile could not be saved. Please try again.');
    setSession(current => current?.key === 'fixture' ? {...current, profile: {...current.profile, ...patch}} : current);
    return patch;
  };
  const changePassword = async (values, {signal} = {}) => {
    const passwords = validatePasswordChange(values);
    if (signal?.aborted) throw new Error('Password update cancelled.');
    if (passwords.oldPassword !== syntheticPassword.current) throw new Error('Old password is incorrect.');
    syntheticPassword.current = passwords.newPassword;
  };
  useEffect(() => {
    globalThis.__updateSyntheticPatient = patch => {patients.current = patients.current.map(patient => patient.id === patch.id ? {...patient, ...patch} : patient);};
    globalThis.__addSyntheticPatient = patient => {patients.current = [patient, ...patients.current];};
    return () => {delete globalThis.__updateSyntheticPatient; delete globalThis.__addSyntheticPatient;};
  }, []);
  const value = {config: {environment: 'test'}, servicesAvailable: true, verifying: false, error: '', session, signIn: async () => {const next = syntheticSession(); patientCache.setSession(next); setSession(next);},
    logout: async () => {epoch.current++; patientCache.clear(); setSession(null); setPdfPreview(null); for (const resource of resources.current.values()) await resource.cleanup?.(); resources.current.clear(); patients.current = DEMO_PATIENTS;}, requestReset: async () => {}, listPatients, getPatientCounts, getPatient, getPatientPreview, recordPatients,
    patientUpdate: null, notificationTarget: null, consumeNotification() {},
    pushStatus: {state: 'disabled', message: 'Notifications are off'}, enablePush: async () => {}, disablePush: async () => {}, showNotice: setNotice, notice, dismissNotice: () => setNotice(null),
    listInbox, getStorageUsage, uploadProfilePhoto, saveProfile, changePassword, markInboxRead: async () => {if (globalThis.__deferInboxAck) await new Promise(resolve => {globalThis.__resolveInboxAck = resolve;}); read.current = true;},
    uploadReferral: async (entry, onProgress) => {entry.uploaded ||= {s3Key: `clients/demo-clinician/patients/123_${entry.name}`, name: entry.name, size: entry.size, contentType: entry.contentType, type: 'referral'}; onProgress?.(100);},
    extractReferral: async entry => {
      globalThis.__syntheticIntakeReads = [...(globalThis.__syntheticIntakeReads || []), entry.name];
      if (globalThis.__deferIntakeRead) await new Promise(resolve => {globalThis.__resolveIntakeRead = resolve;});
      if (globalThis.__syntheticIntakeFailure) throw new Error('Synthetic document reading unavailable.');
      return {form: {name: entry.name === 'synthetic-B.pdf' ? 'Synthetic Patient B' : 'Synthetic New Patient', age: '21', sex: 'Female', clinicalSummary: 'Synthetic clinical summary.'}, flags: []};
    },
    createRegistration: async attempt => {const id = 'fixture-created'; patients.current = [...patients.current, {...attempt.form, id, status: 'saved', additionalFiles: attempt.entry?.uploaded ? [attempt.entry.uploaded] : []}]; return {id};},
    attachFiles: async (patientId, entries, onChange) => {
      const patient = patients.current.find(record => record.id === patientId);
      if (!patient) throw new Error('Unavailable');
      const version = epoch.current;
      const result = await uploadAttachments({patientId, uid: DEMO_USER.uid, entries, onChange,
        existingCount: patient.additionalFiles?.length || 0, existingKeys: (patient.additionalFiles || []).map(file => file.s3Key),
        existingVideoCount: patient.videos?.length || 0, existingVideoKeys: (patient.videos || []).map(file => file.s3Key),
        ensureCurrent() {if (version !== epoch.current) throw new Error('Preview closed.');}, putFile: async (url, entry, progress, ensure) => {ensure(); const resource = await retainSelectedFile(entry); try {ensure(); resources.current.set(decodeURIComponent(new URL(url).pathname.slice(1)), resource); progress(100);} catch (error) {await resource.cleanup(); throw error;}},
        api: async (path, options) => {
          const body = JSON.parse(options.body);
          if (path === '/api/upload-url') {const key = `clients/demo-clinician/inputs/${Date.now()}-${body.fileName}`; return {key, presignedPutUrl: `https://synthetic.example.invalid/${encodeURIComponent(key)}`};}
          if (globalThis.__syntheticInputFinalizeFailure) throw new Error('Synthetic connection interrupted. Please retry.');
          const field = path.endsWith('/videos') ? 'videos' : 'additionalFiles';
          const files = body.videos || body.documents;
          patients.current = patients.current.map(record => record.id === patientId ? {...record, [field]: [...(record[field] || []), ...files.filter(file => !(record[field] || []).some(existing => existing.s3Key === file.s3Key))]} : record);
          return {success: true};
        },
      });
      await Promise.all(entries.filter(entry => entry.attached).map(cleanupAttachment));
      return result;
    },
    pdfPreview, closePdfPreview: () => setPdfPreview(null), assertPdfCurrent() {},
    getFilePreview, assertFileCurrent,
    viewFile: async (patient, file, download) => {
      const preview = await getFilePreview(patient, file);
      if (download) {await shareSample(preview); if (Platform.OS === 'web') setNotice({title: 'Synthetic download / share', message: 'Downloaded a local demo file. Nothing was uploaded.'});}
      else setPdfPreview(preview);
    },
  };
  return <SafeAreaProvider><AppContext.Provider value={value}><SafeAreaView edges={['top']} style={{flex: 1}}><Workspace /><NoticeModal /><PdfReaderHost /></SafeAreaView></AppContext.Provider></SafeAreaProvider>;
}
