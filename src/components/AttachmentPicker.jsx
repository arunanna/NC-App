import React, {useEffect, useRef, useState} from 'react';
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useApp} from '../state/AppContext';
import {DOCUMENT_TYPES, VIDEO_TYPES} from '../domain/attachments';
import {pickAttachments, cleanupAttachment} from '../services/attachments';
import {Button, Card, Icon, Message, Paragraph, Screen, SectionTitle, Title} from '../ui/components';
import {colors} from '../ui/theme';

// Mounted only while the review sheet is open. Leaving cancels upload tasks and
// discards local picker copies; finalization retries retain their uploaded key.
export default function AttachmentPicker({patient, onUploaded, onClose}) {
  const insets = useSafeAreaInsets();
  const {session, attachFiles} = useApp();
  const [entries, setEntries] = useState([]); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [progress, setProgress] = useState('');
  const files = useRef([]); const mounted = useRef(true); const sessionKey = useRef(session.key);
  const setFiles = value => { files.current = value; setEntries([...value]); };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; files.current.forEach(entry => { entry.cancelled = true; if (entry.cancelUpload) entry.cancelUpload(); cleanupAttachment(entry); }); }; }, []);
  const pick = async source => {
    setBusy(true); setError('');
    try {
      const picked = await pickAttachments(source, {includeVideos: true});
      if (!mounted.current || sessionKey.current !== session.key) { await Promise.all(picked.map(cleanupAttachment)); return; }
      if (files.current.length + picked.length > 10) {
        await Promise.all(picked.map(cleanupAttachment)); throw new Error('Select at most 10 files per upload.');
      }
      setFiles([...files.current, ...picked]);
    } catch (failure) { if (mounted.current) setError(failure.message || 'Unable to select a file.'); }
    finally { if (mounted.current) setBusy(false); }
  };
  const upload = async () => {
    setBusy(true); setError(''); setProgress('Preparing files…');
    try {
      await attachFiles(patient.id, files.current, (entry, patch) => {
        Object.assign(entry, patch);
        if (mounted.current) { setEntries([...files.current]); setProgress(patch.state === 'attaching' ? 'Adding uploaded file…' : `Uploading ${Math.min(100, patch.progress || 0)}%`); }
      });
      if (mounted.current) { setFiles([]); setProgress('Inputs added.'); await onUploaded(); if (mounted.current) onClose(); }
    } catch (failure) {
      if (mounted.current) {
        setError(failure.message || 'Unable to upload. Please retry.');
        const attached = files.current.filter(entry => entry.attached);
        await Promise.all(attached.map(cleanupAttachment));
        if (mounted.current) { setFiles(files.current.filter(entry => !entry.attached)); setProgress(''); if (attached.length) await onUploaded(); }
      }
    } finally { if (mounted.current) setBusy(false); }
  };
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
    <Screen style={{paddingTop: insets.top}} footer={<Button title={entries.some(entry => entry.state === 'failed') ? 'Retry upload' : 'Upload inputs'} icon="cloud-upload-outline" busy={busy} disabled={busy || !entries.length || entries.some(entry => !(entry.kind === 'video' ? entry.category : entry.type))} onPress={upload} />}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel adding inputs" onPress={onClose} style={styles.back}><Icon name="arrow-back" color={colors.ink} /><Text style={styles.backText}>Patient inputs</Text></Pressable>
      <View style={{gap: 8}}><Title>Add inputs</Title><Paragraph>Choose files, then select a category for each one.</Paragraph></View>
      <Card style={{gap: 12}}>
        <Button title="Choose files" icon="document-attach-outline" variant="secondary" disabled={busy} onPress={() => pick('files')} />
        <View style={styles.sources}><Button title="Photos" icon="images-outline" variant="secondary" style={{flex: 1}} disabled={busy} onPress={() => pick('photos')} /><Button title="Videos" icon="videocam-outline" variant="secondary" style={{flex: 1}} disabled={busy} onPress={() => pick('videos')} /></View>
        <Button title="Take photo" icon="camera-outline" variant="quiet" disabled={busy} onPress={() => pick('camera')} />
        <Paragraph style={{fontSize: 11}}>PDFs, images and documents up to 25 MB; videos and PowerPoint up to 500 MB. Up to 10 files per upload.</Paragraph>
      </Card>
      {!!entries.length && <SectionTitle title="Review files" subtitle="Categories match your NeuroClarity web workspace." />}
      {entries.map(entry => {
        const video = entry.kind === 'video'; const field = video ? 'category' : 'type';
        return <Card key={entry.id} style={{gap: 12}}>
          <View style={styles.entryHeading}><Icon name={video ? 'videocam-outline' : 'document-text-outline'} color={colors.goldDark} /><Text style={styles.fileName}>{entry.name}</Text></View>
          <Paragraph style={{fontSize: 11}}>{(entry.size / 1024 / 1024).toFixed(1)} MB{entry.state ? ` · ${entry.state === 'failed' ? 'Upload needs retry' : entry.state}` : ''}</Paragraph>
          <Text style={styles.category}>{video ? 'Video category' : 'Document category'}</Text>
          <View accessibilityRole="radiogroup" style={styles.categories}>{(video ? VIDEO_TYPES : DOCUMENT_TYPES).map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${label} for ${entry.name}`} accessibilityState={{checked: entry[field] === value, disabled: busy}} aria-checked={entry[field] === value} disabled={busy} onPress={() => { entry[field] = value; setEntries([...files.current]); }} style={[styles.chip, entry[field] === value && styles.selectedChip]}><Text style={{fontSize: 12, color: colors.ink}}>{label}</Text>{entry[field] === value && <Icon name="checkmark" size={14} color={colors.goldDark} />}</Pressable>)}</View>
          {!!entry.error && <Message>{entry.error}</Message>}
          <Button title={`Remove ${entry.name}`} variant="quiet" disabled={busy} onPress={async () => { await cleanupAttachment(entry); if (mounted.current) setFiles(files.current.filter(file => file !== entry)); }} />
        </Card>;
      })}
      {!!error && <Message>{error}</Message>}
      {!!progress && <Paragraph accessibilityLiveRegion="polite" style={{fontSize: 12}}>{progress}</Paragraph>}
    </Screen>
  </Modal>;
}
const styles = StyleSheet.create({
  back: {minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9}, backText: {color: colors.ink, fontSize: 13, fontWeight: '500'},
  sources: {flexDirection: 'row', gap: 10}, entryHeading: {flexDirection: 'row', alignItems: 'center', gap: 10}, fileName: {flex: 1, color: colors.ink, fontWeight: '600', fontSize: 14}, category: {color: colors.muted, fontSize: 12},
  categories: {flexDirection: 'row', flexWrap: 'wrap', gap: 8}, chip: {flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, padding: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: '#FFF'}, selectedChip: {borderColor: colors.gold, backgroundColor: colors.goldLight},
});
