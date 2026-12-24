import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../state/AppContext';
import { dateLabel, releasedReports, STATUS_OPTIONS, text } from '../domain/patients';
import { Brand, Button, Card, EmptyState, Icon, Loading, Message, Screen, StatusChip } from '../ui/components';
import { colors } from '../ui/theme';
import {profilePhotoUrl} from '../domain/profile';

function PatientCard({ patient, onPress }) {
  const reports = releasedReports(patient);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${text(patient.name, 'patient')}`} onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
    <Card style={styles.patientCard}>
      <View style={styles.patientTop}><View style={styles.patientAvatar}><Icon name="person-outline" size={21} color={colors.goldDark} /></View><View style={{ flex: 1, gap: 4 }}><Text style={styles.patientName}>{text(patient.name, 'Unnamed patient')}</Text><Text style={styles.patientMeta}>{text(patient.mrn || patient.hospitalId, 'No MRN')}  ·  {text(patient.age)} yr  ·  {text(patient.sex)}</Text></View><Icon name="chevron-forward" size={17} color={colors.faint} /></View>
      <View style={styles.patientMiddle}><StatusChip status={patient.status} />{reports.length > 0 && <View style={styles.reportHint}><Icon name="document-text-outline" size={13} color={colors.green} /><Text style={styles.reportHintText}>{reports.length === 1 ? 'Report available' : `${reports.length} reports`}</Text></View>}</View>
      <View style={styles.patientFooter}><Text numberOfLines={1} style={styles.patientCentre}>{text(patient.referringCentre, 'Centre not recorded')}</Text><Text style={styles.patientDate}>{dateLabel(patient.createdAt, { year: undefined })}</Text></View>
    </Card>
  </Pressable>;
}

export default function PatientsScreen({ navigation }) {
  const { session, listPatients, recordPatients } = useApp();
  const [failedPhoto, setFailedPhoto] = useState('');
  const photoURL = profilePhotoUrl(session.profile?.photoURL || session.user.photoURL);
  const [search, setSearch] = useState(''); const [query, setQuery] = useState(''); const [status, setStatus] = useState('all');
  const [patients, setPatients] = useState([]); const [nextCursor, setNextCursor] = useState(null); const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true); const [loadingMore, setLoadingMore] = useState(false); const [error, setError] = useState('');
  const requestId = useRef(0); const controller = useRef(null); const mounted = useRef(true);
  useEffect(() => { const timeout = setTimeout(() => setQuery(search.trim()), 250); return () => clearTimeout(timeout); }, [search]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); requestId.current += 1; }; }, []);
  const load = useCallback(async (cursor = null) => {
    const id = ++requestId.current;
    controller.current?.abort(); controller.current = new AbortController();
    if (cursor) setLoadingMore(true); else { setLoading(true); setPatients([]); }
    setError('');
    try {
      const result = await listPatients({ search: query, status, cursor }, controller.current.signal);
      if (!mounted.current || id !== requestId.current) return;
      setPatients(previous => cursor ? [...new Map([...previous, ...result.patients].map(patient => [patient.id, patient])).values()] : result.patients);
      setNextCursor(result.nextCursor); setHasNext(result.hasNext); recordPatients(result.patients);
    } catch (failure) {
      if (mounted.current && id === requestId.current && failure.name !== 'AbortError') setError(failure.message || 'Unable to load patients. Please try again.');
    } finally { if (mounted.current && id === requestId.current) { setLoading(false); setLoadingMore(false); } }
  }, [listPatients, query, recordPatients, status]);
  useFocusEffect(useCallback(() => {
    load();
    return () => { requestId.current += 1; controller.current?.abort(); };
  }, [load]));
  const searchField = <View style={[styles.search, Platform.OS === 'ios' && styles.bottomSearch]}><Icon name="search-outline" size={20} /><TextInput accessibilityLabel="Search patient or MRN" placeholder="Search patient or MRN" placeholderTextColor={colors.faint} value={search} onChangeText={setSearch} style={styles.searchInput} autoCorrect={false} returnKeyType="search" />{!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} style={styles.clearSearch}><Icon name="close-circle" size={20} /></Pressable>}</View>;
  const header = <View style={styles.headerContent}>
    <View style={styles.topbar}><Brand small /><View style={styles.headerActions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open notifications" onPress={() => navigation.getParent()?.navigate('Inbox')} style={({pressed}) => [styles.headerIcon, pressed && styles.pressed]}><Icon name="notifications-outline" size={23} color={colors.ink} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Open account" onPress={() => navigation.getParent()?.navigate('Account')} style={({pressed}) => [styles.headerIcon, styles.profileIcon, pressed && styles.pressed]}>{photoURL && failedPhoto !== photoURL ? <Image accessibilityLabel="Your profile photo" source={{uri: photoURL}} style={styles.profilePhoto} onError={() => setFailedPhoto(photoURL)} /> : <Icon name="person-circle-outline" size={27} color={colors.goldDark} />}</Pressable>
    </View></View>
    <Text accessibilityRole="header" style={styles.sectionTitle}>Patients</Text>
    {Platform.OS !== 'ios' && searchField}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{STATUS_OPTIONS.map(option => <Pressable accessibilityRole="button" accessibilityState={{ selected: status === option.value }} key={option.value} onPress={() => setStatus(option.value)} style={[styles.filter, status === option.value && styles.filterActive]}><Text style={[styles.filterText, status === option.value && styles.filterTextActive]}>{option.label}</Text></Pressable>)}</ScrollView>
    {!!error && <Message>{error}</Message>}
  </View>;
  return <Screen scroll={false} contentStyle={styles.screenContent} footer={<>{Platform.OS === 'ios' && searchField}<Button title="Add new patient" icon="add-outline" onPress={() => navigation.navigate('RegisterPatient')} style={styles.addPatient} /></>}>
    {header}
    <FlatList style={{flex: 1}} data={loading ? [] : patients} keyExtractor={patient => patient.id} renderItem={({ item }) => <PatientCard patient={item} onPress={() => navigation.navigate('PatientDetail', { patientId: item.id })} />}
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      showsVerticalScrollIndicator={false} contentContainerStyle={styles.list} onRefresh={() => load()} refreshing={loading && patients.length > 0}
      ListEmptyComponent={loading ? <Loading label="Loading your patients…" /> : <EmptyState title={error ? 'Patients could not be loaded' : 'No patients found'} message={error ? 'Check your connection and try again.' : query || status !== 'all' ? 'Try a different name, MRN, or processing status.' : 'Patients added on the NeuroClarity website will appear here.'} action={error ? <Button title="Try again" onPress={() => load()} variant="secondary" icon="refresh-outline" /> : null} />}
      ListFooterComponent={<View style={styles.listFooter}>{!loading && hasNext && <Button title="Load more patients" variant="secondary" onPress={() => load(nextCursor)} busy={loadingMore} icon="add-outline" />}{!loading && patients.length > 0 && <Text style={styles.endText}>{hasNext ? `${patients.length} patients loaded · more available` : `${patients.length} ${patients.length === 1 ? 'patient' : 'patients'} in this view`}</Text>}{!!error && patients.length > 0 && <Button title="Retry loading" variant="quiet" onPress={() => load(nextCursor)} />}</View>} />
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
  filters: { gap: 8 }, filter: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 9, backgroundColor: '#FFF', borderWidth: 1, borderColor: colors.line }, filterActive: { borderColor: colors.ink, backgroundColor: colors.ink }, filterText: { color: colors.muted, fontSize: 11, fontWeight: '500' }, filterTextActive: { color: '#FFF' },
  patientCard: { padding: 14, gap: 10 }, patientTop: { flexDirection: 'row', alignItems: 'center', gap: 12 }, patientAvatar: { width: 43, height: 43, borderRadius: 13, backgroundColor: '#F4F2E9', alignItems: 'center', justifyContent: 'center' },
  patientName: { color: colors.ink, fontSize: 15, fontWeight: '600', letterSpacing: -0.2 }, patientMeta: { fontSize: 11, color: colors.muted }, patientMiddle: { flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap' },
  reportHint: { flexDirection: 'row', alignItems: 'center', gap: 4 }, reportHintText: { fontSize: 10, color: colors.green }, patientFooter: { borderTopWidth: 1, borderColor: '#F0F2ED', paddingTop: 11, flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  patientCentre: { fontSize: 10, color: colors.muted, flex: 1 }, patientDate: { fontSize: 10, color: colors.faint }, listFooter: { gap: 14, paddingTop: 20 }, endText: { fontSize: 10, color: colors.faint, textAlign: 'center' },
});
