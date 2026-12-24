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
import {matchesPatient, canOpenFile} from '../../src/domain/patients';
import {validateProfileDetails} from '../../src/domain/profile';
import {cleanupAttachment} from '../../src/services/attachments';
import {uploadAttachments} from '../../src/domain/attachments';
import {validatePasswordChange} from '../../src/domain/password';
const recordPatients = () => {};
export default function FixtureApp() {
  const [session, setSession] = useState(null); const patients = useRef(DEMO_PATIENTS); const [notice, setNotice] = useState(null); const [pdfPreview, setPdfPreview] = useState(null); const read = useRef(false);
  const resources = useRef(new Map()); const epoch = useRef(0);
  useEffect(() => () => {for (const resource of resources.current.values()) resource.cleanup?.(); resources.current.clear();}, []);
  const getFilePreview = useCallback(async (patient, file) => {
    if (!session || !canOpenFile(patients.current.find(record => record.id === patient.id), file.s3Key, DEMO_USER.uid)) throw new Error('Unavailable');
    const local = resources.current.get(file.s3Key);
    if (local) return {...local, file, sessionKey: session.key};
    const sample = sampleMedia(file);
    return {asset: sample.asset, url: Asset.fromModule(sample.asset).uri, thumbnail: sample.thumbnail ? Asset.fromModule(sample.thumbnail).uri : undefined, file, sessionKey: session.key};
  }, [session]);
  const assertFileCurrent = useCallback(preview => {if (!session || preview.sessionKey !== session.key) throw new Error('Preview closed.');}, [session]);
  const syntheticPassword = useRef('synthetic-only');
  const listPatients = useCallback(async filters => ({patients: patients.current.filter(patient => matchesPatient(patient, filters.search, filters.status)), nextCursor: null, hasNext: false}), []);
  const getPatient = useCallback(async id => patients.current.find(patient => patient.id === id), []);
  const listInbox = useCallback(async () => ({notifications: [{id: 'a'.repeat(64), patientId: 'demo-001', patientName: 'Demo Patient 001', kind: 'report-ready', createdAt: '2026-12-19T00:00:00Z', readAt: read.current ? '2026-12-19T00:00:01Z' : null}], nextCursor: null}), []);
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
    return () => {delete globalThis.__updateSyntheticPatient;};
  }, []);
  const value = {config: {environment: 'test'}, servicesAvailable: true, verifying: false, error: '', session, signIn: async () => setSession({mode: 'live', access: 'approved', user: DEMO_USER, profile: DEMO_PROFILE, key: 'fixture'}),
    logout: async () => {epoch.current++; setSession(null); setPdfPreview(null); for (const resource of resources.current.values()) await resource.cleanup?.(); resources.current.clear(); patients.current = DEMO_PATIENTS;}, requestReset: async () => {}, listPatients, getPatient, recordPatients,
    patientUpdate: null, notificationTarget: null, consumeNotification() {},
    pushStatus: {state: 'disabled', message: 'Notifications are off'}, enablePush: async () => {}, disablePush: async () => {}, showNotice: setNotice, notice, dismissNotice: () => setNotice(null),
    listInbox, getStorageUsage, uploadProfilePhoto, saveProfile, changePassword, markInboxRead: async () => {if (globalThis.__deferInboxAck) await new Promise(resolve => {globalThis.__resolveInboxAck = resolve;}); read.current = true;},
    uploadReferral: async entry => {entry.uploaded = {s3Key: `clients/demo-clinician/patients/123_${entry.name}`, name: entry.name, type: 'referral'};},
    extractReferral: async entry => ({form: {name: entry.name === 'synthetic-B.pdf' ? 'Synthetic Patient B' : 'Synthetic New Patient', age: '21', clinicalSummary: 'Synthetic referral summary.'}, flags: []}),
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
