import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/AppContext';
import { dateLabel, documents, finalReport, releasedReports, statusLabel, text, videos } from '../domain/patients';
import { DOCUMENT_TYPES, VIDEO_TYPES } from '../domain/attachments';
import { analysisOptionLabel } from '../domain/analysisOptions';
import { clinicalValue, visibleClinicalSections } from '../domain/clinical';
import { Button, Card, EmptyState, Eyebrow, Icon, Loading, Message, Paragraph, Screen, SectionTitle, StatusChip, Title } from '../ui/components';
import { colors } from '../ui/theme';
import PhotoGallery from '../components/PhotoGallery';
import AttachmentPreview from '../components/AttachmentPreview';
import {fileKind, canPreviewFile} from '../domain/media';
import AttachmentPicker from '../components/AttachmentPicker';
import {patientFromNotification} from '../domain/push';

function ValueRow({ label, value }) { return <View style={styles.valueRow}><Text style={styles.valueLabel}>{label}</Text><Text style={styles.valueText}>{clinicalValue(value)}</Text></View>; }
function ClinicalCard({ title, icon, fields }) {
  const [expanded, setExpanded] = useState(false);
  return <Card style={styles.clinicalCard}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={title} onPress={() => setExpanded(value => !value)} style={[styles.clinicalHeading, { paddingVertical: 12 }]}><Icon name={icon} size={18} color={colors.goldDark} /><Text style={[styles.clinicalTitle, { flex: 1 }]}>{title}</Text><Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} /></Pressable>{expanded && (fields.length ? fields.map(([label, value]) => <ValueRow key={label} label={label} value={value} />) : <Paragraph>No information recorded</Paragraph>)}</Card>;
}

function FileCard({ patient, file, report = false, latest = false, video = false, previewEnabled = false, onOpenPhoto, onOpenVideo }) {
  const { viewFile, showNotice } = useApp();
  const [busy, setBusy] = useState('');
  const kind = fileKind(file, video);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const open = async download => {
    if (!download && kind === 'image') {onOpenPhoto(file.s3Key); return;}
    if (!download && kind === 'video') {onOpenVideo(file.s3Key); return;}
    setBusy(download ? 'save' : 'open');
    try { await viewFile(patient, file, download); }
    catch (failure) { if (active.current) showNotice({ title: 'File unavailable', message: failure.message || 'Please try again.' }); }
    finally { if (active.current) setBusy(''); }
  };
  const category = (video ? VIDEO_TYPES : DOCUMENT_TYPES).find(([value]) => value === (video ? file.category : file.type))?.[1];
  const metadata = report ? file.source === 'report-builder' ? 'epiSOLVE · Approved report' : file.source === 'mdt' ? 'EPIC / MDT report' : 'Released report' : `${category || 'Other'} · ${{video: 'Video', image: 'Photo', pdf: 'PDF', document: 'Document'}[kind]}`;
  return <Card style={[styles.fileCard, latest && { borderColor: colors.gold }]}>
    {latest && <Eyebrow>Latest approved report</Eyebrow>}
    {['image', 'video'].includes(kind) ? <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${text(file.name || file.fileName, 'file')}`} onPress={() => open(false)}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{previewEnabled && canPreviewFile(file, kind) ? <AttachmentPreview patient={patient} file={file} kind={kind} interactive={false} /> : <View style={styles.previewPlaceholder}><Icon name={video ? 'videocam-outline' : 'image-outline'} color={colors.goldDark} size={32} /></View>}{video && <View style={styles.playBadge}><Icon name="play" color="#FFF" size={25} /></View>}</View>
      </Pressable>
      <View style={styles.fileTop}><View style={{flex: 1, gap: 4}}><Text numberOfLines={2} style={styles.fileName}>{text(file.name || file.fileName, 'File')}</Text><Text numberOfLines={2} style={styles.fileMeta}>{metadata}</Text></View></View>
    </> : <>
      {previewEnabled && canPreviewFile(file, kind) ? <AttachmentPreview patient={patient} file={file} kind={kind} /> : <View style={styles.previewPlaceholder}><Icon name="document-text-outline" color={colors.goldDark} size={32} /><Text style={styles.placeholderLabel}>Open original file</Text></View>}
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${text(file.name || file.fileName, 'file')}`} disabled={!!busy} onPress={() => open(false)} style={styles.fileTop}><View style={{flex: 1, gap: 4}}><Text numberOfLines={2} style={styles.fileName}>{text(file.name || file.fileName, 'File')}</Text><Text numberOfLines={2} style={styles.fileMeta}>{metadata}</Text></View><Icon name="expand-outline" size={15} /></Pressable>
    </>}
    {!!file.pdfPassword && report && <View style={styles.password}><Icon name="lock-closed-outline" size={13} color={colors.goldDark} /><Text selectable style={styles.passwordText}>PDF password: {text(file.pdfPassword)}</Text></View>}
    {!['image', 'video'].includes(kind) && <Button style={{minHeight: 43, paddingHorizontal: 8}} title={Platform.OS === 'web' ? 'Download' : 'Share / save'} accessibilityLabel={`Download or share ${text(file.name || file.fileName, 'file')}`} icon="share-outline" variant="secondary" busy={busy === 'save'} disabled={!!busy} onPress={() => open(true)} />}

  </Card>;

}

function Overview({ patient }) {
  const step = ['saved', 'pending', 'in-progress', 'completed'].indexOf(patient.status === 'report-generation-pending' ? 'in-progress' : patient.status);
  const sections = visibleClinicalSections(patient);
  return <>
    <Card style={{ gap: 17 }}><SectionTitle title="Case progress" /><View style={styles.progressSteps}>{['Saved', 'Submitted', 'Processing', 'Completed'].map((label, index) => <View key={label} style={styles.progressItem}><View style={[styles.progressDot, index <= step && { backgroundColor: colors.gold, borderColor: colors.gold }]}>{index < step && <Icon name="checkmark" color="#FFF" size={11} />}</View><Text style={[styles.progressLabel, index <= step && { color: colors.ink }]}>{label}</Text>{index < 3 && <View style={[styles.progressLine, index < step && { backgroundColor: colors.gold }]} />}</View>)}</View>
      {patient.status === 'on-hold' && <Message tone="info">This case is on hold. Contact the NeuroClarity team for the next step.</Message>}
      <ValueRow label="Analyses requested" value={Array.isArray(patient.analysesRequested) ? patient.analysesRequested.map(analysisOptionLabel) : analysisOptionLabel(patient.analysesRequested)} />
      <ValueRow label="Registered" value={dateLabel(patient.createdAt)} />
      {!!patient.submittedAt && <ValueRow label="Submitted" value={dateLabel(patient.submittedAt)} />}
      {!!patient.completedAt && <ValueRow label="Completed" value={dateLabel(patient.completedAt)} />}
    </Card>
    {sections.filter(section => section.id !== 'summary').map(section => <ClinicalCard key={`${patient.id}-${section.id}`} {...section} />)}
  </>;
}

function ClinicalDetails({patient, onClose}) {
  const insets = useSafeAreaInsets();
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
    <Screen testID="clinical-details-screen" style={{paddingTop: insets.top}} footer={<Button title="Done" onPress={onClose} />}>
      <View style={{gap: 5}}><Eyebrow>{text(patient.name, 'Patient record')}</Eyebrow><Title>Clinical details</Title></View>
      <Card style={{gap: 10}}><SectionTitle title="Clinical summary" /><Text selectable style={styles.fullSummary}>{text(patient.clinicalSummary, 'No clinical summary recorded.')}</Text></Card>
      <Overview patient={patient} />
      <Paragraph style={{fontSize: 11}}>Clinical information is read-only in this app.</Paragraph>
    </Screen>
  </Modal>;
}

export default function PatientDetailScreen({ route, navigation }) {
  const { getPatient, patientUpdate, session } = useApp(); const { patientId } = route.params;
  const [patient, setPatient] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [tab, setTab] = useState('Inputs'); const [adding, setAdding] = useState(false); const [clinical, setClinical] = useState(false); const [gallery, setGallery] = useState(null);
  const focused = useIsFocused(); const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [filter, setFilter] = useState('All'); const [visible, setVisible] = useState(new Set());
  const viewabilityConfig = useMemo(() => ({itemVisiblePercentThreshold: 10, minimumViewTime: 120}), []);
  const onViewableItemsChanged = useCallback(({viewableItems}) => {
    const next = new Set(viewableItems.map(item => item.key));
    setVisible(previous => previous.size === next.size && [...next].every(key => previous.has(key)) ? previous : next);
  }, []);
  useEffect(() => {const subscription = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => subscription.remove();}, []);
  const request = useRef(0);
  const load = useCallback(async ({retain = false} = {}) => {
    const id = ++request.current; setLoading(true); setError(''); if (!retain) { setPatient(null); setAdding(false); setClinical(false); setGallery(null); setTab('Inputs'); setFilter('All'); }
    try { const value = await getPatient(patientId); if (id === request.current) setPatient(value); }
    catch (failure) { if (id === request.current) setError(failure.message); }
    finally { if (id === request.current) setLoading(false); }
  }, [getPatient, patientId]);
  // A new record starts a fresh server read and clears the previous record immediately.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); return () => { request.current += 1; }; }, [load]);
  const appliedNotification = useRef(patientUpdate);
  useEffect(() => {
    if (appliedNotification.current === patientUpdate) return;
    const result = patientFromNotification(patientUpdate, {patientId, session});
    if (!result.applies) return;
    appliedNotification.current = patientUpdate;
    request.current += 1; // An older read cannot overwrite this fresh snapshot.
    // Consume this one-shot external push snapshot without starting another read.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPatient(result.patient); setLoading(false); setError('');
  }, [patientUpdate, patientId, session]);
  const latest = finalReport(patient);
  const reports = releasedReports(patient).sort((a, b) => Number(b === latest) - Number(a === latest));
  const docs = documents(patient); const clips = videos(patient);
  const files = useMemo(() => (tab === 'Outputs' ? releasedReports(patient).sort((a, b) => Number(b === finalReport(patient)) - Number(a === finalReport(patient))) : [...documents(patient), ...videos(patient)]).map((file, i) => ({file, kind: fileKind(file), key: `${file.s3Key}-${i}`})), [patient, tab]);
  const filtered = useMemo(() => files.filter(entry => filter === 'All' || entry.kind === {PDFs: 'pdf', Photos: 'image', Videos: 'video'}[filter]), [files, filter]);
  const galleryFiles = useMemo(() => files.filter(entry => entry.kind === (gallery?.kind || 'image')).map(entry => entry.file), [files, gallery?.kind]);
  const columns = filter === 'Videos' ? 1 : 2;
  return <Screen scroll={false} contentStyle={{flex: 1, gap: 12, paddingBottom: 0, paddingTop: 8}} footer={patient && tab === 'Inputs' ? <Button title="Add inputs" icon="add" onPress={() => setAdding(true)} /> : undefined}>
    <View style={styles.topbar}><Pressable accessibilityRole="button" accessibilityLabel="Back to patients" onPress={() => navigation.goBack()} style={styles.back}><Icon name="arrow-back" size={20} color={colors.ink} /><Text style={styles.backText}>Patients</Text></Pressable><Eyebrow>{text(patient?.episodeId, 'Patient details')}</Eyebrow></View>
    {loading && !patient ? <Loading label="Loading patient record…" /> : error && !patient ? <><Message>{error}</Message><Button title="Try again" onPress={load} variant="secondary" /></> : !patient ? <EmptyState title="Patient unavailable" message="This patient record is not available for this account." action={<Button title="Back to patients" variant="secondary" onPress={() => navigation.goBack()} />} /> : <>
      <View testID="patient-demographics" style={styles.patientHero}>
        <View style={styles.patientHeading}><Title style={{fontSize: 22, flex: 1}}>{text(patient.name, 'Unnamed patient')}</Title><StatusChip status={patient.status} /></View>
        <Text style={styles.demographicValue}>MRN {text(patient.mrn || patient.hospitalId)}  ·  {text(patient.age)} years  ·  {text(patient.sex)}</Text>
        <View style={styles.centreRow}><Icon name="business-outline" size={13} /><Text style={styles.centre}>{text(patient.referringCentre, 'Centre not recorded')}</Text></View>
      </View>
      <Card testID="clinical-summary-preview" style={styles.summaryCard}>
        <Pressable accessibilityRole="button" accessibilityLabel="Read full clinical summary" onPress={() => setClinical(true)} style={{gap: 8}}>
          <View style={styles.summaryHeading}><Icon name="document-text-outline" size={17} color={colors.goldDark} /><Text style={styles.summaryTitle}>Clinical summary</Text><Text style={styles.summaryLink}>{text(patient.clinicalSummary, '') ? 'Read more' : 'View details'}</Text><Icon name="chevron-forward" size={14} color={colors.goldDark} /></View>
          <Text testID="clinical-summary-excerpt" numberOfLines={2} ellipsizeMode="tail" style={styles.summaryText}>{text(patient.clinicalSummary, 'No clinical summary recorded.')}</Text>
        </Pressable>
      </Card>
      <View style={styles.tabs}>{[['Inputs', docs.length + clips.length, 'folder-open-outline'], ['Outputs', reports.length, 'document-text-outline']].map(([label, count, icon]) => <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected: tab === label}} aria-selected={tab === label} onPress={() => {setTab(label); setFilter('All');}} style={[styles.tab, tab === label && styles.activeTab]}><Icon name={icon} size={17} color={tab === label ? colors.goldDark : colors.muted} /><Text style={[styles.tabText, tab === label && {color: colors.ink}]}>{label}</Text><Text style={styles.tabCountText}>{count}</Text></Pressable>)}</View>
      <FlatList key={`${patient.id}-${tab}-${columns}`} data={filtered} keyExtractor={entry => entry.key} numColumns={columns} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5} removeClippedSubviews={false} onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig} showsVerticalScrollIndicator={false} style={{flex: 1}} contentContainerStyle={{gap: 12, paddingBottom: 20}} columnWrapperStyle={columns === 2 ? {gap: 12, alignItems: 'flex-start'} : undefined}
        refreshControl={<RefreshControl refreshing={loading && !!patient} onRefresh={() => load({retain: true})} tintColor={colors.gold} />}
        ListHeaderComponent={<View style={{gap: 12}}>{!!error && <Message>{error}</Message>}<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 7}}>{['All', 'PDFs', 'Photos', 'Videos'].map(label => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Show ${label.toLowerCase()}`} accessibilityState={{selected: filter === label}} aria-pressed={filter === label} onPress={() => setFilter(label)} style={[styles.mediaFilter, filter === label && styles.mediaFilterActive]}><Text style={[styles.mediaFilterText, filter === label && {color: '#FFF'}]}>{label} {label === 'All' ? files.length : files.filter(entry => entry.kind === {PDFs: 'pdf', Photos: 'image', Videos: 'video'}[label]).length}</Text></Pressable>)}</ScrollView></View>}
        renderItem={({item}) => <View style={{flex: 1, maxWidth: columns === 2 ? '50%' : '100%'}}><FileCard patient={patient} file={item.file} video={item.kind === 'video'} report={tab === 'Outputs'} latest={item.file === latest} previewEnabled={visible.has(item.key) && focused && foreground && !clinical && !adding && !gallery} onOpenPhoto={key => setGallery({kind: 'image', key})} onOpenVideo={key => setGallery({kind: 'video', key})} /></View>}
        ListEmptyComponent={<EmptyState icon="folder-open-outline" title={files.length ? `No ${filter.toLowerCase()} files` : tab === 'Outputs' ? 'No released reports yet' : 'No inputs yet'} message={files.length ? 'Choose another file filter.' : tab === 'Outputs' ? `Current status: ${statusLabel(patient.status)}. Reports will appear here when released.` : 'Add a PDF, image or video, then choose its category.'} />}
      />
      {!!gallery && focused && galleryFiles.some(file => file.s3Key === gallery.key) && <PhotoGallery key={`${patient.id}-${gallery.kind}`} patient={patient} photos={galleryFiles} kind={gallery.kind} currentKey={gallery.key} onSelect={key => setGallery({...gallery, key})} onClose={() => setGallery(null)} enabled={foreground} />}
      {clinical && <ClinicalDetails key={patient.id} patient={patient} onClose={() => setClinical(false)} />}
      {adding && <AttachmentPicker key={patient.id} patient={patient} onUploaded={() => load({retain: true})} onClose={() => setAdding(false)} />}
    </>}
  </Screen>;
}

const styles = StyleSheet.create({
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, back: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8 }, backText: { color: colors.ink, fontSize: 13, fontWeight: '500' },
  patientHero: {borderWidth: 1, borderColor: colors.line, backgroundColor: '#FFF', borderRadius: 16, padding: 14, gap: 8}, patientHeading: {flexDirection: 'row', gap: 10, alignItems: 'center'},
  demographicValue: {fontSize: 12, lineHeight: 18, color: colors.muted}, centreRow: {flexDirection: 'row', alignItems: 'center', gap: 7}, centre: {color: colors.muted, fontSize: 11, flex: 1},
  summaryCard: {padding: 14, borderRadius: 16, backgroundColor: '#FFFDF7'}, summaryHeading: {flexDirection: 'row', alignItems: 'center', gap: 7}, summaryTitle: {flex: 1, color: colors.ink, fontSize: 13, fontWeight: '600'}, summaryLink: {fontSize: 11, fontWeight: '600', color: colors.goldDark}, summaryText: {fontSize: 12, lineHeight: 18, color: colors.muted}, fullSummary: {fontSize: 14, lineHeight: 23, color: colors.ink},
  tabs: {flexDirection: 'row', gap: 5, backgroundColor: '#EDEFE8', borderRadius: 13, padding: 4}, tab: {flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, minHeight: 45, borderRadius: 10, borderWidth: 1, borderColor: 'transparent'}, activeTab: {backgroundColor: '#FFF', borderColor: colors.line}, tabText: {color: colors.muted, fontSize: 14, fontWeight: '600'}, tabCountText: {fontSize: 11, color: colors.goldDark},
  clinicalCard: { gap: 0 }, clinicalHeading: { flexDirection: 'row', gap: 9, alignItems: 'center', paddingBottom: 13 }, clinicalTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  valueRow: { gap: 6, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#F0F2ED' }, valueLabel: { fontSize: 11, color: colors.muted }, valueText: { fontSize: 13, lineHeight: 21, color: colors.ink },
  progressSteps: { flexDirection: 'row', paddingTop: 3, paddingBottom: 8 }, progressItem: { flex: 1, alignItems: 'center', gap: 7 }, progressDot: { zIndex: 2, width: 17, height: 17, borderRadius: 9, backgroundColor: '#FFF', borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }, progressLabel: { color: colors.faint, fontSize: 9 }, progressLine: { height: 2, backgroundColor: colors.line, position: 'absolute', top: 8, left: '50%', width: '100%' },
  playBadge: {position: 'absolute', left: '50%', top: '50%', transform: [{translateX: -22}, {translateY: -22}], width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#11161499'},
  mediaFilter: {minHeight: 40, paddingHorizontal: 13, justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FFF'}, mediaFilterActive: {backgroundColor: colors.ink, borderColor: colors.ink}, mediaFilterText: {fontSize: 12, color: colors.muted, fontWeight: '500'}, previewPlaceholder: {height: 145, backgroundColor: '#EDF0E9', borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 8}, placeholderLabel: {fontSize: 11, color: colors.muted},
  fileCard: { gap: 10, padding: 10, borderRadius: 14 }, fileTop: { minHeight: 54, flexDirection: 'row', gap: 6, alignItems: 'center' }, fileIcon: { width: 45, height: 51, borderRadius: 12, backgroundColor: colors.goldLight, alignItems: 'center', justifyContent: 'center' }, fileName: { fontSize: 12, fontWeight: '600', color: colors.ink }, fileMeta: { fontSize: 10, color: colors.muted, lineHeight: 17 },
  password: { flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: colors.goldLight, padding: 11, borderRadius: 8 }, passwordText: { color: colors.goldDark, fontSize: 11 },
});
