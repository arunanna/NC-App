import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import Constants from 'expo-constants';
import { EmailAuthProvider, onIdTokenChanged, reauthenticateWithCredential, signInWithEmailAndPassword, signOut, updatePassword } from 'firebase/auth';
import { doc, getDocFromServer } from 'firebase/firestore';
import { resolveConfig } from '../domain/config';
import { canOpenFile, isPatientAvailable, profileAccess } from '../domain/patients';
import {clearPreviewCache} from '../services/pdfCache';
import {isPdfDocument} from '../domain/pdfPreview';
import {uploadRegistrationSource, saveRegistration, extractRegistration} from '../domain/registration';
import { sendPasswordReset } from '../services/passwordReset';
import { ApiError, createApiClient, registryPath, validDownloadUrl } from '../services/api';
import { getFirebase } from '../services/firebase';
import { openDocument } from '../services/documents';
import { uploadAttachments } from '../domain/attachments';
import { putAttachment, cleanupAttachment } from '../services/attachments';
import { createPushManager, notificationTarget as targetFromNotification, refreshNotificationPatient } from '../domain/push';
import * as nativeNotifications from '../services/notifications';
import {createLatestPatientReadGate, StalePatientReadError, withLogoutLock} from '../domain/asyncState';
import {saveProfilePhoto} from '../services/profilePhotoUpload';
import {saveProfileDetails} from '../services/profileDetails';
import {validateProfileDetails} from '../domain/profile';
import {passwordChangeMessage, validatePasswordChange} from '../domain/password';
import {normalizePatientCounts} from '../domain/registry';
import {createPatientCache} from '../domain/patientCache';

export const AppContext = createContext(null);
const authMessage = error => {
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(error?.code)) return 'The email address or password is incorrect.';
  if (error?.code === 'auth/too-many-requests') return 'Too many attempts. Please wait before trying again.';
  if (error?.code === 'auth/user-disabled') return 'This account is unavailable. Please contact NeuroClarity.';
  return 'Unable to sign in. Check your connection and try again.';
};

export function AppProvider({ children }) {
  const config = useMemo(() => resolveConfig(Constants.expoConfig?.extra?.mobile, process.env.EXPO_PUBLIC_NC_MOBILE_ENV || 'development'), []);
  const services = useMemo(() => {
    if (!config.connected) return null;
    try { return getFirebase(config); } catch { return null; }
  }, [config]);
  const [session, setSession] = useState(null);
  const [verifying, setVerifying] = useState(!!services);
  const [signingOut, setSigningOut] = useState(false);
  const patientReadGate = useRef(createLatestPatientReadGate());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const pendingPreviewPatients = useRef(new Map());
  const [pdfPreview, setPdfPreview] = useState(null);
  const [pushStatus, setPushStatus] = useState({state: 'disabled', message: 'Enable alerts for patient status changes.'});
  const [notificationTarget, setNotificationTarget] = useState(null);
  const [patientUpdate, setPatientUpdate] = useState(null);
  const pendingNotification = useRef(null);
  const handledNotifications = useRef(new Set());
  const patientCache = useRef(createPatientCache()); const sessionClosing = useRef(false);
  // Orders account verification reads; request identity is the stable session key.
  const revision = useRef(0);
  const sessionRef = useRef(session);
  const commitSession = useCallback(value => { patientCache.current.setSession(value); sessionRef.current = value; setSession(value); }, []);

  const clearSession = useCallback((message = '') => {
    revision.current += 1;
    setPdfPreview(null);
    commitSession(null); setNotificationTarget(null); setPatientUpdate(null); setPushStatus({state: 'disabled', message: 'Enable alerts for patient status changes.'}); setError(message); setVerifying(false);
  }, [commitSession]);

  const invalidate = useCallback(() => {
    clearSession('Your access could not be verified. Please sign in again.');
    if (services) signOut(services.auth).catch(() => {});
  }, [clearSession, services]);

  const api = useCallback(async (path, options) => {
    const current = sessionRef.current;
    if (!services || current?.access !== 'approved' || current.user !== services.auth.currentUser) throw new ApiError('Please sign in again.', 401);
    return createApiClient({ baseUrl: path === '/api/mobile/intake/extract' ? config.longRequestsBaseUrl || config.apiBaseUrl : config.apiBaseUrl,
      getUser: () => services.auth.currentUser, getSessionKey: () => sessionRef.current?.key, onUnauthorized: invalidate, accessPath: '/api/mobile/session' })(path, options);
  }, [config.apiBaseUrl, config.longRequestsBaseUrl, invalidate, services]);

  const pushManager = useMemo(() => createPushManager({getSession: () => sessionRef.current, api,
    native: {...nativeNotifications, register: requestPermission => nativeNotifications.register(config, requestPermission)},
    onStatus: setPushStatus,
  }), [api, config]);

  const loadSession = useCallback(async user => {
    const version = ++revision.current;
    const previous = sessionRef.current;
    const sameUser = previous?.mode === 'live' && previous.user.uid === user?.uid;
    if (!sameUser) {patientCache.current.clear(); setPdfPreview(null);}
    setVerifying(!sameUser); setError('');
    try {
      if (!sameUser) await clearPreviewCache();
      if (version !== revision.current) return;
      if (!user) {clearSession(); return;}
      const snapshot = await getDocFromServer(doc(services.db, 'users', user.uid));
      if (version !== revision.current || services.auth.currentUser?.uid !== user.uid) return;
      const profile = snapshot.exists() ? snapshot.data() : null;
      const access = profileAccess(profile, user);
      // Routine token checks keep the workspace identity stable. Access changes
      // must still invalidate in-flight work, even for the same Firebase user.
      commitSession({ mode: 'live', user, profile, access, key: sameUser && previous.access === access ? previous.key : `${user.uid}-${version}` });
      setVerifying(false);
    } catch {
      if (version !== revision.current) return;
      clearSession('Unable to verify your account. Check your connection and sign in again.');
      signOut(services.auth).catch(() => {});
    }
  }, [clearSession, commitSession, services]);

  useEffect(() => {
    if (!services) return undefined;
    return onIdTokenChanged(services.auth, user => { loadSession(user); });
  }, [loadSession, services]);

  const refreshAccount = useCallback(async () => {
    if (!services?.auth.currentUser) return;
    const version = revision.current;
    const user = services.auth.currentUser;
    // Revalidate silently so native pickers can return to the same workspace.
    try {
      await user.reload();
      if (version !== revision.current || services.auth.currentUser !== user) return;
      await user.getIdToken(true);
      if (services.auth.currentUser !== user) return;
      await loadSession(services.auth.currentUser);
    } catch { if (version === revision.current && services.auth.currentUser === user) invalidate(); }
  }, [invalidate, loadSession, services]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && sessionRef.current?.mode === 'live') refreshAccount().then(() => pushManager.refresh()).catch(() => {});
    });
    return () => subscription.remove();
  }, [refreshAccount, pushManager]);

  const ensureCurrent = useCallback(key => {
    const current = sessionRef.current;
    if (!current || key !== current.key || current.access !== 'approved' || current.user !== services?.auth.currentUser) throw new ApiError('Your session has changed.', 401);
  }, [services]);

  const signIn = async (email, password) => {
    if (!services) throw new Error(config.error || 'Configure the development connection before signing in.');
    setError('');
    try { await signInWithEmailAndPassword(services.auth, email.trim(), password); }
    catch (failure) { throw new Error(authMessage(failure)); }
  };

  const logout = async () => {
    const captured = sessionRef.current;
    const wasLive = captured?.mode === 'live';
    let message = '';
    await withLogoutLock({
      setLocked: value => {sessionClosing.current = value; setSigningOut(value);},
      cleanup: async () => {
        // This dedicated lock remains set even when loadSession finishes a
        // concurrent foreground verification and clears ordinary verifying.
        setVerifying(true); setPdfPreview(null); patientCache.current.clear(); setPatientUpdate(null); setNotificationTarget(null); setNotice(null);
        await clearPreviewCache().catch(() => {});
        try {if (wasLive) await pushManager.disable({logout: true});}
        catch {message = 'Signed out. This device could not unregister notifications while offline; alerts contain no patient details.';}
      },
      finish: async () => {
        if (wasLive && services?.auth.currentUser === captured.user) {
          try {await signOut(services.auth);}
          catch {message = 'Sign-out could not be completed. Please close the app and try again.';}
        }
        if (!sessionRef.current || sessionRef.current.key === captured?.key) clearSession(message);
        else setVerifying(false);
      },
    });
  };

  const listPatients = useCallback(async (filters, signal) => {
    const version = sessionRef.current?.key;
    if (!api || sessionRef.current?.access !== 'approved') throw new ApiError('Please sign in again.', 401);
    const result = await api(registryPath(filters), { signal });
    ensureCurrent(version);
    return { ...result, patients: (Array.isArray(result.patients) ? result.patients : []).filter(isPatientAvailable) };
  }, [api, ensureCurrent]);

  const recordPatients = useCallback((patients, key) => {
    if (sessionClosing.current) return;
    try {ensureCurrent(key);} catch {return;}
    patientCache.current.recordSummaries(key, patients);
  }, [ensureCurrent]);
  const getPatientPreview = useCallback(id => {
    const key = sessionRef.current?.key;
    if (sessionClosing.current) return null;
    try {ensureCurrent(key);} catch {return null;}
    return patientCache.current.read(key, id);
  }, [ensureCurrent]);

  const getPatientCounts = useCallback(async signal => {
    const version = sessionRef.current?.key;
    const result = await api('/api/patients/centres', {signal});
    ensureCurrent(version);
    return normalizePatientCounts(result.statusCounts);
  }, [api, ensureCurrent]);

  const getPatient = useCallback(async id => {
    const version = sessionRef.current?.key;
    const user = sessionRef.current?.user;
    if (typeof id !== 'string' || !id || id.includes('/')) throw new ApiError('This patient is unavailable.', 404);
    if (!api || sessionRef.current?.access !== 'approved') throw new ApiError('Please sign in again.', 401);
    const isLatestRead = patientReadGate.current.begin(sessionRef.current.key, id);
    await api('/api/mobile/session');
    ensureCurrent(version);
    try {
      const snapshot = await getDocFromServer(doc(services.db, 'clients', sessionRef.current.user.uid, 'patients', id));
      ensureCurrent(version);
      if (!isLatestRead()) throw new StalePatientReadError();
      const value = snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;
      const available = isPatientAvailable(value) ? value : null;
      if (!sessionClosing.current) patientCache.current.recordDetail(version, id, available);
      return available;
    } catch (failure) {
      if (failure?.code === 'STALE_PATIENT_READ') throw failure;
      if (version === sessionRef.current?.key && sessionRef.current?.user === user
        && (failure?.code === 'permission-denied' || failure?.code === 'unauthenticated')) invalidate();
      throw new ApiError('This patient record could not be loaded. Please try again.');
    }
  }, [api, ensureCurrent, invalidate, services]);

  const openNotification = useCallback(async data => {
    const current = sessionRef.current;
    if (!current) { pendingNotification.current = data; return; }
    const target = targetFromNotification(data, current);
    if (!target || handledNotifications.current.has(target.eventId)) return;
    const key = current.key;
    try {
      const update = await refreshNotificationPatient(data, {getSession: () => sessionRef.current, getPatient, publish: setPatientUpdate});
      if (!update?.patient || sessionRef.current?.key !== key) return;
      handledNotifications.current.add(target.eventId);
      if (handledNotifications.current.size > 100) handledNotifications.current.delete(handledNotifications.current.values().next().value);
      setNotificationTarget(target);
    } catch (failure) { if (failure?.code !== 'STALE_PATIENT_READ' && sessionRef.current?.key === key) setNotice({title: 'Patient unavailable', message: 'This patient could not be opened. Refresh your patient list and try again.'}); }
  }, [getPatient]);

  useEffect(() => nativeNotifications.watchNotifications({
    getUid: () => sessionRef.current?.mode === 'live' && sessionRef.current?.access === 'approved' ? sessionRef.current.user.uid : null,
    onOpen: openNotification,
    onReceived: data => { refreshNotificationPatient(data, {getSession: () => sessionRef.current, getPatient, publish: setPatientUpdate}).catch(() => {}); },
    onToken: () => { pushManager.refresh().catch(() => {}); },
  }), [getPatient, openNotification, pushManager]);

  useEffect(() => {
    if (session?.mode === 'live' && session.access === 'approved') {
      pushManager.refresh().catch(() => {});
      if (pendingNotification.current) { const data = pendingNotification.current; pendingNotification.current = null; openNotification(data); }
    }
  }, [session?.key, session?.access, session?.mode, pushManager, openNotification]);

  const getFilePreview = useCallback(async (patient, file, {download = false} = {}) => {
    const current = sessionRef.current; const version = current?.key;
    if (!current || current.access !== 'approved' || !canOpenFile(patient, file.s3Key, current.user.uid)) throw new Error('This document is unavailable.');
    const readKey = `${version}:${patient.id}`;
    let read = pendingPreviewPatients.current.get(readKey);
    if (!read) {
      read = getPatient(patient.id).finally(() => {if (pendingPreviewPatients.current.get(readKey) === read) pendingPreviewPatients.current.delete(readKey);});
      pendingPreviewPatients.current.set(readKey, read);
    }
    const fresh = await read;
    ensureCurrent(version);
    if (!canOpenFile(fresh, file.s3Key, current.user.uid)) throw new Error('This document is no longer available. Refresh the patient record.');
    const result = await api('/api/download-url', { method: 'POST', body: JSON.stringify({ key: file.s3Key,
      ...(download ? { downloadAs: file.fileName || file.name || 'document.pdf' } : {}) }) });
    ensureCurrent(version);
    const url = validDownloadUrl(result.presignedUrl, config.environment);
    return {url, file, sessionKey: version, patientId: patient.id};
  }, [api, config.environment, ensureCurrent, getPatient]);

  const assertFileCurrent = useCallback(preview => ensureCurrent(preview.sessionKey), [ensureCurrent]);
  const viewFile = useCallback(async (patient, file, download = false) => {
    const preview = await getFilePreview(patient, file, {download});
    if (!download && isPdfDocument(file)) { setPdfPreview(preview); return; }
    await openDocument(preview.url, file, download, () => assertFileCurrent(preview));
  }, [getFilePreview, assertFileCurrent]);

  const attachFiles = useCallback(async (patientId, entries, onChange) => {
    const current = sessionRef.current; const version = current?.key;
    if (!current || current.mode !== 'live' || current.access !== 'approved') throw new Error('Sign in to attach files.');
    const ensure = () => ensureCurrent(version);
    const patient = await getPatient(patientId); ensure();
    if (!patient) throw new Error('This patient is unavailable.');
    const result = await uploadAttachments({patientId, uid: current.user.uid, entries,
      existingCount: patient.additionalFiles?.length || 0, existingKeys: (patient.additionalFiles || []).map(file => file.s3Key),
      existingVideoCount: patient.videos?.length || 0, existingVideoKeys: (patient.videos || []).map(file => file.s3Key),
      api, putFile: putAttachment, ensureCurrent: ensure, onChange});
    await Promise.all(entries.filter(entry => entry.attached).map(cleanupAttachment));
    return result;
  }, [api, ensureCurrent, getPatient]);

  const requestReset = async email => {
    if (!config.connected || !config.passwordResetUrl) throw new Error('Password reset is not configured for this build. Use the NeuroClarity website or contact support.');
    await sendPasswordReset({url: config.passwordResetUrl, email});
  };

  const listInbox = useCallback(async (cursor, signal) => {
    const version = sessionRef.current?.key;
    const result = await api(`/api/mobile/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, {signal});
    ensureCurrent(version); return result;
  }, [api, ensureCurrent]);
  const markInboxRead = useCallback(async id => {
    const version = sessionRef.current?.key;
    const result = await api('/api/mobile/notifications', {method: 'PATCH', body: JSON.stringify({id, read: true})});
    ensureCurrent(version); return result;
  }, [api, ensureCurrent]);
  const uploadReferral = useCallback(async (entry, onChange) => {
    const current = sessionRef.current; const version = current?.key;
    if (!current || current.access !== 'approved') throw new Error('Please sign in again.');
    return uploadRegistrationSource({entry, uid: current.user.uid, api, putFile: putAttachment, ensureCurrent: () => ensureCurrent(version), onChange});
  }, [api, ensureCurrent]);
  const extractReferral = useCallback(async entry => {
    const version = sessionRef.current?.key;
    const result = await extractRegistration({entry, api}); ensureCurrent(version); return result;
  }, [api, ensureCurrent]);
  const createRegistration = useCallback(async attempt => {
    const version = sessionRef.current?.key;
    const result = await saveRegistration({attempt, api}); ensureCurrent(version); return result;
  }, [api, ensureCurrent]);
  const getStorageUsage = useCallback(async signal => {
    const version = sessionRef.current?.key;
    const result = await api('/api/storage-usage', {signal});
    ensureCurrent(version); return result;
  }, [api, ensureCurrent]);
  const uploadProfilePhoto = useCallback(async (photo, {signal, onProgress} = {}) => {
    const current = sessionRef.current; const version = current?.key;
    ensureCurrent(version);
    await api('/api/mobile/session', {signal});
    ensureCurrent(version);
    const url = await saveProfilePhoto({services, bucket: config.firebase.storageBucket, user: current.user, previousUrl: current.profile?.photoURL,
      photo, signal, onProgress, ensureCurrent: () => ensureCurrent(version)});
    ensureCurrent(version);
    await loadSession(current.user);
    ensureCurrent(version);
    return url;
  }, [api, config.firebase.storageBucket, ensureCurrent, loadSession, services]);
  const saveProfile = useCallback(async values => {
    const patch = validateProfileDetails(values);
    const current = sessionRef.current; const version = current?.key;
    ensureCurrent(version);
    await api('/api/mobile/session');
    ensureCurrent(version);
    const result = await saveProfileDetails({services, user: current.user, values: patch, ensureCurrent: () => ensureCurrent(version)});
    ensureCurrent(version);
    await loadSession(current.user);
    ensureCurrent(version);
    return result;
  }, [api, ensureCurrent, loadSession, services]);
  const changePassword = useCallback(async (values, {signal} = {}) => {
    const {oldPassword, newPassword} = validatePasswordChange(values);
    const current = sessionRef.current; const version = current?.key;
    const ensure = () => {ensureCurrent(version); if (signal?.aborted) throw new Error('Password update cancelled.');};
    ensure();
    await api('/api/mobile/session', {signal});
    ensure();
    try {
      const credential = EmailAuthProvider.credential(current.user.email, oldPassword);
      await reauthenticateWithCredential(current.user, credential);
      ensure();
      await api('/api/mobile/session', {signal});
      ensure();
      await updatePassword(current.user, newPassword);
      ensure();
    } catch (error) {
      if (error instanceof ApiError || signal?.aborted) throw error;
      throw new Error(passwordChangeMessage(error));
    }
  }, [api, ensureCurrent]);
  const closePdfPreview = useCallback(() => setPdfPreview(null), []);
  const assertPdfCurrent = useCallback(() => {
    const current = sessionRef.current;
    if (!pdfPreview || !current || current.access !== 'approved' || current.key !== pdfPreview.sessionKey) throw new Error('Your session changed.');
  }, [pdfPreview]);
  const consumeNotification = useCallback(() => setNotificationTarget(null), []);
  return <AppContext.Provider value={{ config, session, verifying: verifying || signingOut, error, servicesAvailable: !!services, signIn, logout,
    refreshAccount, listPatients, getPatientCounts, recordPatients, getPatientPreview, getPatient, getFilePreview, assertFileCurrent, viewFile, attachFiles, requestReset,
    listInbox, markInboxRead, uploadReferral, extractReferral, createRegistration, getStorageUsage, uploadProfilePhoto, saveProfile, changePassword,
    pdfPreview, closePdfPreview, assertPdfCurrent,
    patientUpdate, pushStatus, enablePush: () => pushManager.enable(), disablePush: () => pushManager.disable(), notificationTarget, consumeNotification,
    notice, showNotice: setNotice, dismissNotice: () => setNotice(null) }}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
