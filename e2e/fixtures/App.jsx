// Local test harness only. index.js excludes this branch from release builds.
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {Workspace, PdfReaderHost} from '../../App';
import {AppContext} from '../../src/state/AppContext';
import {NoticeModal} from '../../src/ui/components';
import {DEMO_PATIENTS, DEMO_PROFILE, DEMO_USER} from '../../tests/fixtures/patients';
import {matchesPatient, canOpenFile} from '../../src/domain/patients';
const FIXTURE_PDF = 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PC9UeXBlIC9DYXRhbG9nL1BhZ2VzIDIgMCBSPj4KZW5kb2JqCjIgMCBvYmoKPDwvVHlwZSAvUGFnZXMvS2lkc1szIDAgUl0vQ291bnQgMT4+CmVuZG9iagozIDAgb2JqCjw8L1R5cGUgL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCAzMDAgMzAwXT4+CmVuZG9iagp0cmFpbGVyCjw8L1Jvb3QgMSAwIFI+PgolJUVPRg==';
const recordPatients = () => {};
export default function FixtureApp() {
  const [session, setSession] = useState(null); const patients = useRef(DEMO_PATIENTS); const [notice, setNotice] = useState(null); const [pdfPreview, setPdfPreview] = useState(null); const read = useRef(false);
  const listPatients = useCallback(async filters => ({patients: patients.current.filter(patient => matchesPatient(patient, filters.search, filters.status)), nextCursor: null, hasNext: false}), []);
  const getPatient = useCallback(async id => patients.current.find(patient => patient.id === id), []);
  const listInbox = useCallback(async () => ({notifications: [{id: 'a'.repeat(64), patientId: 'demo-001', patientName: 'Demo Patient 001', kind: 'report-ready', createdAt: '2026-12-19T00:00:00Z', readAt: read.current ? '2026-12-19T00:00:01Z' : null}], nextCursor: null}), []);
  useEffect(() => {
    globalThis.__updateSyntheticPatient = patch => {patients.current = patients.current.map(patient => patient.id === patch.id ? {...patient, ...patch} : patient);};
    return () => {delete globalThis.__updateSyntheticPatient;};
  }, []);
  const value = {config: {environment: 'test'}, servicesAvailable: true, verifying: false, error: '', session, signIn: async () => setSession({mode: 'live', access: 'approved', user: DEMO_USER, profile: DEMO_PROFILE, key: 'fixture'}),
    logout: async () => {setSession(null); setPdfPreview(null);}, requestReset: async () => {}, listPatients, getPatient, recordPatients,
    patientUpdate: null, notificationTarget: null, consumeNotification() {},
    pushStatus: {state: 'disabled', message: 'Notifications are off'}, enablePush: async () => {}, disablePush: async () => {}, showNotice: setNotice, notice, dismissNotice: () => setNotice(null),
    listInbox, markInboxRead: async () => {if (globalThis.__deferInboxAck) await new Promise(resolve => {globalThis.__resolveInboxAck = resolve;}); read.current = true;},
    uploadReferral: async entry => {entry.uploaded = {s3Key: `clients/demo-clinician/patients/123_${entry.name}`, name: entry.name, type: 'referral'};},
    extractReferral: async entry => ({form: {name: entry.name === 'synthetic-B.pdf' ? 'Synthetic Patient B' : 'Synthetic New Patient', age: '21', clinicalSummary: 'Synthetic referral summary.'}, flags: []}),
    createRegistration: async attempt => {const id = 'fixture-created'; patients.current = [...patients.current, {...attempt.form, id, status: 'saved', additionalFiles: attempt.entry?.uploaded ? [attempt.entry.uploaded] : []}]; return {id};},
    attachFiles: async () => {},
    pdfPreview, closePdfPreview: () => setPdfPreview(null), assertPdfCurrent() {},
    viewFile: async (patient, file, download) => {if (!canOpenFile(patient, file.s3Key, DEMO_USER.uid)) throw new Error('Unavailable'); if (download) setNotice({title: 'Synthetic file saved', message: 'Test-only download.'}); else setPdfPreview({url: FIXTURE_PDF, file, sessionKey: 'fixture'});},
  };
  return <SafeAreaProvider><AppContext.Provider value={value}><SafeAreaView style={{flex: 1}}><Workspace /><NoticeModal /><PdfReaderHost /></SafeAreaView></AppContext.Provider></SafeAreaProvider>;
}
