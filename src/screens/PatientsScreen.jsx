import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, FlatList, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../state/AppContext';
import { dateLabel, releasedReports, STATUS_OPTIONS, text } from '../domain/patients';
import { Brand, Button, Card, EmptyState, Icon, Loading, Message, Paragraph, Screen } from '../ui/components';
import { colors } from '../ui/theme';
import {profilePhotoUrl} from '../domain/profile';
import {deriveRegistryView, patientCardSnapshot, refreshPatientRegistry} from '../domain/registry';
import {usePatientNameTransition} from '../ui/PatientNameTransition';
import {PatientCentre, PatientDemographics, PatientStatus} from '../ui/PatientIdentity';

function PatientCard({ patient, onPress, updateToken, reduceMotion }) {
  const reports = releasedReports(patient);
  const name = useRef(null);
  const {registerName, transition} = usePatientNameTransition();
  const label = text(patient.name, 'Unnamed patient');
  const nameRef = useCallback(node => {name.current = node; registerName(patient.id, label, node);}, [label, patient.id, registerName]);
  const nameHidden = transition?.direction === 'back' && transition.patientId === patient.id && transition.label === label && !!transition.source;
  const [highlight] = useState(() => new Animated.Value(0));
  const [reveal] = useState(() => new Animated.Value(1));
  useEffect(() => {
    highlight.setValue(0); reveal.setValue(1);
    if (!updateToken || reduceMotion) return;
    highlight.setValue(1); reveal.setValue(0);
    const animation = Animated.parallel([
      Animated.timing(highlight, {toValue: 0, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web', isInteraction: false}),
      Animated.timing(reveal, {toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web', isInteraction: false}),
    ]);
    animation.start();
    return () => animation.stop();
  }, [highlight, reduceMotion, reveal, updateToken]);
  return <Animated.View style={{opacity: reveal.interpolate({inputRange: [0, 1], outputRange: [0.75, 1]}), transform: [{translateY: reveal.interpolate({inputRange: [0, 1], outputRange: [5, 0]})}]}}><Pressable accessibilityRole="button" accessibilityLabel={`Open ${text(patient.name, 'patient')}`} onPress={() => onPress(name.current)} style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
    <Card style={styles.patientCard}>
      {!!updateToken && !reduceMotion && <Animated.View testID={`patient-update-${patient.id}`} pointerEvents="none" accessible={false} aria-hidden style={[StyleSheet.absoluteFillObject, styles.updateHighlight, {opacity: highlight}]} />}
      <View style={styles.patientTop}><View style={styles.patientAvatar}><Icon name="person-outline" size={21} color={colors.goldDark} /></View><View style={{ flex: 1, gap: 4 }}><Text ref={nameRef} testID={`patient-name-${patient.id}`} numberOfLines={1} style={[styles.patientName, nameHidden && {opacity: 0}]}>{label}</Text><PatientDemographics patient={patient} side="list" /></View><Icon name="chevron-forward" size={17} color={colors.faint} /></View>
      <View style={styles.patientMiddle}><PatientStatus patient={patient} side="list" />{reports.length > 0 && <View style={styles.reportHint}><Icon name="document-text-outline" size={13} color={colors.green} /><Text style={styles.reportHintText}>{reports.length === 1 ? 'Report available' : `${reports.length} reports`}</Text></View>}</View>
      <View style={styles.patientFooter}><PatientCentre patient={patient} side="list" /><Text style={styles.patientDate}>{dateLabel(patient.createdAt, { year: undefined })}</Text></View>
    </Card>
  </Pressable></Animated.View>;
}

export default function PatientsScreen({ navigation }) {
  const { session, listPatients, getPatientCounts, recordPatients } = useApp();
  const nameTransition = usePatientNameTransition();
  const list = useRef(null);
  const {arriveOnList} = nameTransition;
  useFocusEffect(useCallback(() => {
    // The native list can be detached behind details; measure after it reattaches.
    let frame = requestAnimationFrame(() => {frame = requestAnimationFrame(() => arriveOnList(list.current?.getNativeScrollRef()));});
    return () => cancelAnimationFrame(frame);
  }, [arriveOnList]));
  const [failedPhoto, setFailedPhoto] = useState('');
  const photoURL = profilePhotoUrl(session.profile?.photoURL || session.user.photoURL);
  const [search, setSearch] = useState(''); const [query, setQuery] = useState(''); const [status, setStatus] = useState('all');
  const [views, setViews] = useState({}); const [motion, setMotion] = useState({key: null, updates: {}}); const [counts, setCounts] = useState({});
  const [phase, setPhase] = useState('initial'); const [error, setError] = useState(''); const [reduceMotion, setReduceMotion] = useState(true);
  const snapshots = useRef(new Map()); const changeSequence = useRef(0);
  const refreshCounts = useRef(null);
  const key = JSON.stringify([query, status]);
  const allKey = JSON.stringify([query, 'all']);
  const registry = views[key] || (status !== 'all' ? deriveRegistryView(views[allKey], status, key) : null);
  const patients = registry?.patients || [];
  const nextCursor = registry?.nextCursor; const hasNext = registry?.hasNext;
  const loading = !registry && !Object.keys(views).length;
  const requestId = useRef(0); const controller = useRef(null); const mounted = useRef(true);
  useEffect(() => { const timeout = setTimeout(() => setQuery(search.trim()), 250); return () => clearTimeout(timeout); }, [search]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); requestId.current += 1; }; }, []);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {if (active) setReduceMotion(value);}).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {active = false; subscription?.remove();};
  }, []);
  useEffect(() => {
    if (!Object.keys(motion.updates).length) return;
    const timeout = setTimeout(() => setMotion(current => current === motion ? {key: null, updates: {}} : current), 1400);
    return () => clearTimeout(timeout);
  }, [motion]);
  useFocusEffect(useCallback(() => {
    let active = true; let id = 0; let pending; let appState = AppState.currentState;
    const update = async () => {
      const version = ++id; pending?.abort(); pending = new AbortController();
      try {const values = await getPatientCounts(pending.signal); if (active && version === id) setCounts(values);} catch { /* Keep the last verified totals; unavailable counts are never invented. */ }
    };
    refreshCounts.current = update;
    update();
    const subscription = AppState.addEventListener('change', next => {const returning = next === 'active' && appState && appState !== 'active'; appState = next; if (returning) update();});
    return () => {active = false; id++; pending?.abort(); subscription.remove(); if (refreshCounts.current === update) refreshCounts.current = null;};
  }, [getPatientCounts]));
  const load = useCallback(async (cursor = null, refresh = false) => {
    const id = ++requestId.current;
    controller.current?.abort(); controller.current = new AbortController();
    const signal = controller.current.signal;
    const previous = snapshots.current.get(key) || (status !== 'all' ? deriveRegistryView(snapshots.current.get(allKey), status, key) : null);
    setPhase(cursor ? 'more' : previous ? refresh ? 'refresh' : 'background' : 'initial');
    setError('');
    try {
      const filters = {search: query, status};
      const result = cursor ? await listPatients({...filters, cursor}, signal) : await refreshPatientRegistry(listPatients, filters, signal, previous);
      if (!mounted.current || id !== requestId.current) return;
      const nextPatients = cursor ? [...new Map([...(previous?.patients || []), ...result.patients].map(patient => [patient.id, patient])).values()] : result.patients;
      const before = new Map(previous?.patients.map(patient => [patient.id, patientCardSnapshot(patient)]));
      const changed = previous ? nextPatients.filter(patient => before.get(patient.id) !== patientCardSnapshot(patient)) : [];
      const token = changed.length ? ++changeSequence.current : 0;
      const next = {key, patients: nextPatients, pageCount: cursor ? (previous?.pageCount || 0) + 1 : result.pageCount, nextCursor: result.nextCursor, hasNext: result.hasNext};
      snapshots.current.delete(key); snapshots.current.set(key, next);
      if (snapshots.current.size > 12) snapshots.current.delete(snapshots.current.keys().next().value);
      setViews(Object.fromEntries(snapshots.current));
      setMotion({key, updates: Object.fromEntries(changed.map(patient => [patient.id, token]))});
      recordPatients(result.patients, session.key);
    } catch (failure) {
      if (mounted.current && id === requestId.current && failure.name !== 'AbortError') setError(failure.message || 'Unable to load patients. Please try again.');
    } finally { if (mounted.current && id === requestId.current) setPhase(''); }
  }, [allKey, key, listPatients, query, recordPatients, session.key, status]);
  useFocusEffect(useCallback(() => {
    load();
    let appState = AppState.currentState;
    const subscription = AppState.addEventListener('change', next => {const returning = next === 'active' && appState && appState !== 'active'; appState = next; if (returning) load();});
    return () => { requestId.current += 1; controller.current?.abort(); subscription.remove(); };
  }, [load]));
  const openPatient = (patient, node) => {
    // Keep the selected card available even when an older page exceeds the cache limit.
    recordPatients([patient], session.key);
    nameTransition.open({patientId: patient.id, label: text(patient.name, 'Unnamed patient'), node, viewport: list.current?.getNativeScrollRef(), canOpen: () => navigation.isFocused(), navigate: () => navigation.navigate('PatientDetail', {patientId: patient.id}), goBack: () => navigation.popTo('PatientList')});
  };
  const searchField = <View style={[styles.search, Platform.OS === 'ios' && styles.bottomSearch]}><Icon name="search-outline" size={20} /><TextInput accessibilityLabel="Search patient or MRN" placeholder="Search patient or MRN" placeholderTextColor={colors.faint} value={search} onChangeText={setSearch} style={styles.searchInput} autoCorrect={false} returnKeyType="search" />{!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} style={styles.clearSearch}><Icon name="close-circle" size={20} /></Pressable>}</View>;
  const header = <View style={styles.headerContent}>
    <View style={styles.topbar}><Brand small /><View style={styles.headerActions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open notifications" onPress={() => navigation.getParent()?.navigate('Inbox')} style={({pressed}) => [styles.headerIcon, pressed && styles.pressed]}><Icon name="notifications-outline" size={23} color={colors.ink} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Open account" onPress={() => navigation.getParent()?.navigate('Account')} style={({pressed}) => [styles.headerIcon, styles.profileIcon, pressed && styles.pressed]}>{photoURL && failedPhoto !== photoURL ? <Image accessibilityLabel="Your profile photo" source={{uri: photoURL}} style={styles.profilePhoto} onError={() => setFailedPhoto(photoURL)} /> : <Icon name="person-circle-outline" size={27} color={colors.goldDark} />}</Pressable>
    </View></View>
    <Text accessibilityRole="header" style={styles.sectionTitle}>Patients</Text>
    {Platform.OS !== 'ios' && searchField}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{STATUS_OPTIONS.map(option => <Pressable accessibilityRole="button" accessibilityLabel={option.label} accessibilityHint={Number.isSafeInteger(counts[option.value]) ? `${counts[option.value]} patients in total` : 'Patient count unavailable'} accessibilityState={{ selected: status === option.value }} key={option.value} onPress={() => setStatus(option.value)} style={[styles.filter, status === option.value && styles.filterActive]}><Text style={[styles.filterText, status === option.value && styles.filterTextActive]}>{option.label}</Text><Text testID={`patient-count-${option.value}`} accessible={false} aria-hidden style={[styles.filterCount, status === option.value && styles.filterCountActive]}>{Number.isSafeInteger(counts[option.value]) ? counts[option.value] : '—'}</Text></Pressable>)}</ScrollView>
    {!!error && <Message>{error}</Message>}
  </View>;
  return <Screen scroll={false} contentStyle={styles.screenContent} footer={<>{Platform.OS === 'ios' && searchField}<Button title="Add new patient" icon="add-outline" onPress={() => navigation.navigate('RegisterPatient')} style={styles.addPatient} /></>}>
    {header}
    <FlatList ref={list} testID="patient-list" style={{flex: 1}} data={patients} keyExtractor={patient => patient.id} renderItem={({ item }) => <PatientCard patient={item} updateToken={motion.key === key ? motion.updates[item.id] : undefined} reduceMotion={reduceMotion} onPress={node => openPatient(item, node)} />}
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      maintainVisibleContentPosition={Platform.OS === 'web' ? undefined : {minIndexForVisible: 0}}
      showsVerticalScrollIndicator={false} contentContainerStyle={styles.list} onRefresh={() => {if (!phase) {load(null, true); refreshCounts.current?.();}}} refreshing={phase === 'refresh'}
      ListEmptyComponent={loading && !error ? <Loading label="Loading your patients…" /> : (!registry || registry.partial) && !error ? <Paragraph style={{textAlign: 'center', paddingVertical: 32}}>Updating patient results…</Paragraph> : <EmptyState title={error ? 'Patients could not be loaded' : 'No patients found'} message={error ? 'Check your connection and try again.' : query || status !== 'all' ? 'Try a different name, MRN, or processing status.' : 'Patients added on the NeuroClarity website will appear here.'} action={error ? <Button title="Try again" onPress={() => load()} variant="secondary" icon="refresh-outline" /> : null} />}
      ListFooterComponent={<View style={styles.listFooter}>{!loading && hasNext && <Button title="Load more patients" variant="secondary" onPress={() => load(nextCursor)} busy={phase === 'more'} disabled={!!phase} icon="add-outline" />}{!!error && patients.length > 0 && <Button title="Retry loading" variant="quiet" disabled={!!phase} onPress={() => load()} />}</View>} />
  </Screen>;
}

const styles = StyleSheet.create({
  screenContent: { flex: 1, gap: 0, paddingTop: 0, paddingBottom: 0 }, list: { paddingBottom: 16 }, headerContent: { gap: 14, paddingTop: 8, paddingBottom: 16 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, headerActions: {flexDirection: 'row', alignItems: 'center', gap: 8},
  headerIcon: {width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: colors.line}, profileIcon: {backgroundColor: colors.goldLight, borderColor: '#E8DCBE'}, pressed: {opacity: 0.7},
  profilePhoto: {width: 42, height: 42, borderRadius: 21, resizeMode: 'cover'},
  sectionTitle: { color: colors.ink, fontSize: 26, fontWeight: '600', letterSpacing: -0.6 },
  search: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: '#FFF', paddingHorizontal: 14, minHeight: 48, gap: 10 }, searchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 14, paddingVertical: 12, outlineStyle: 'none' },
  bottomSearch: {minHeight: 52, borderRadius: 26, paddingLeft: 18, shadowColor: colors.ink, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: {width: 0, height: 3}}, clearSearch: {minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10},
  addPatient: {minHeight: 52, borderRadius: 16, width: '100%'},
  filters: { gap: 8 }, filter: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 9, backgroundColor: '#FFF', borderWidth: 1, borderColor: colors.line }, filterActive: { borderColor: colors.ink, backgroundColor: colors.ink }, filterText: { color: colors.muted, fontSize: 11, fontWeight: '500' }, filterTextActive: { color: '#FFF' }, filterCount: {minWidth: 20, textAlign: 'center', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.goldLight, color: colors.goldDark, fontSize: 10, fontWeight: '600'}, filterCountActive: {backgroundColor: '#FFFFFF20', color: '#FFF'},
  patientCard: { padding: 14, gap: 10 }, patientTop: { flexDirection: 'row', alignItems: 'center', gap: 12 }, patientAvatar: { width: 43, height: 43, borderRadius: 13, backgroundColor: '#F4F2E9', alignItems: 'center', justifyContent: 'center' },
  updateHighlight: {backgroundColor: colors.goldLight, borderRadius: 18, borderLeftWidth: 3, borderLeftColor: colors.gold},
  patientName: { color: colors.ink, fontSize: 15, lineHeight: 20, fontWeight: '600', letterSpacing: -0.2 }, patientMiddle: { flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap' },
  reportHint: { flexDirection: 'row', alignItems: 'center', gap: 4 }, reportHintText: { fontSize: 10, color: colors.green }, patientFooter: { borderTopWidth: 1, borderColor: '#F0F2ED', paddingTop: 11, flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  patientDate: { fontSize: 10, color: colors.faint }, listFooter: { gap: 14, paddingTop: 20 },
});
