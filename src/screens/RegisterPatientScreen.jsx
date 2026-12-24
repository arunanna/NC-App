import React, {useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {usePreventRemove} from '@react-navigation/native';
import {useApp} from '../state/AppContext';
import {pickAttachments, cleanupAttachment} from '../services/attachments';
import {Button, Card, Field, Icon, Message, Paragraph, Screen, Title} from '../ui/components';
import BrainLoader from '../ui/BrainLoader';
import {colors} from '../ui/theme';
import {registrationForm, registrationFailurePolicy} from '../domain/registration';
const CLINICAL_FIELDS = [['hospitalId', 'Hospital ID / MRN'], ['referringCentre', 'Referring centre'], ['clinicalSummary', 'Clinical document summary'], ['clinicalQuestion', 'Clinical question']];
export default function RegisterPatientScreen({navigation}) {
  const {uploadReferral, extractReferral, createRegistration} = useApp();
  const [entry, setEntry] = useState(null); const [form, setForm] = useState({name: '', age: ''}); const [busy, setBusy] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [progress, setProgress] = useState(0);
  const active = useRef(true); const source = useRef(null); const attempt = useRef(null); const [locked, setLocked] = useState(false); const [savedId, setSavedId] = useState(null);
  const idempotencyKey = useRef(null);
  const [detailsOpen, setDetailsOpen] = useState(false); const [readFailed, setReadFailed] = useState(false);
  usePreventRemove(locked && !savedId, () => setError('Saving has not been confirmed. Retry Save before leaving this registration.'));
  useEffect(() => {if (savedId) navigation.replace('PatientDetail', {patientId: savedId});}, [savedId, navigation]);
  useEffect(() => {active.current = true; return () => {active.current = false; if (source.current) {source.current.cancelled = true; source.current.cancelUpload?.(); cleanupAttachment(source.current);}};}, []);
  const analyze = async (document, replacing = false) => {
    const current = () => active.current && source.current === document;
    setBusy('uploading'); setError(''); setReadFailed(false);
    setNotice(replacing ? 'Attachment replaced. Previous patient details, including manual corrections, were cleared.' : '');
    try {
      await uploadReferral(document, value => {if (current()) setProgress(value);});
      if (!current()) return;
      setBusy('extracting');
      const result = await extractReferral(document);
      if (!current()) return;
      setForm(previous => ({...result.form, ...Object.fromEntries(Object.entries(previous).filter(([,value]) => String(value ?? '').trim()))}));
      setNotice(`${replacing ? 'Attachment replaced. Previous patient details were cleared. ' : ''}Details filled in. Review them before saving.${result.flags?.length ? ' Some details need review; check the attached document.' : ''}`);
    } catch {
      if (current()) {setReadFailed(true); setError('The document could not be read automatically. Enter the patient name and age manually, or retry reading. The attachment will still be saved.');}
    } finally {if (current()) setBusy('');}
  };
  const pick = async type => {
    setBusy('picking'); setError(''); setNotice('');
    try {
      const files = await pickAttachments(type, {multiple: false});
      if (!active.current) {await Promise.all(files.map(cleanupAttachment)); return;}
      if (files.length > 1) {await Promise.all(files.map(cleanupAttachment)); throw new Error('Choose one photo or document to start this patient. Other documents can be attached after saving.');}
      if (!files.length) return;
      const previous = source.current;
      source.current = files[0]; setEntry(files[0]); setProgress(0);
      if (previous) {
        setForm({});
        previous.cancelled = true; previous.cancelUpload?.();
        await cleanupAttachment(previous).catch(() => {});
      }
      if (active.current) await analyze(files[0], !!previous);
    } catch (failure) {if (active.current) setError(failure.message);}
    finally {if (active.current) setBusy('');}
  };
  const save = async () => {
    setError('');
    try {
      if (!attempt.current) {
        const values = registrationForm(form); setBusy('saving');
        if (source.current) await uploadReferral(source.current, value => {if (active.current) setProgress(value);});
        if (!active.current) return;
        idempotencyKey.current ||= `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        attempt.current = {form: values, idempotencyKey: idempotencyKey.current, entry: source.current}; setLocked(true);
      } else setBusy('saving');
      const result = await createRegistration(attempt.current);
      if (active.current) setSavedId(result.id);
    } catch (failure) {
      if (active.current) {
        const policy = registrationFailurePolicy(failure, attempt.current?.uncertain);
        if (attempt.current) {
          if (policy.locked) attempt.current.uncertain = true;
          else {attempt.current = null; setLocked(false);}
        }
        setError(policy.locked && attempt.current ? 'Saving could not be confirmed. Retry Save to safely check the same request.' : failure.message);
      }
    }
    finally {if (active.current) setBusy('');}
  };
  const editable = !busy && !locked;
  const field = (key, label, style) => <Field key={key} label={label} value={String(form[key] ?? '')} onChangeText={value => setForm(previous => ({...previous, [key]: value}))} editable={editable} keyboardType={key === 'age' ? 'decimal-pad' : 'default'} multiline={['clinicalSummary', 'clinicalQuestion'].includes(key)} style={style} />;
  return <Screen contentStyle={styles.content} footer={<Button title="Save" onPress={save} busy={busy === 'saving'} disabled={!!busy && busy !== 'saving'} />}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to patients" accessibilityState={{disabled: !!busy}} onPress={() => navigation.goBack()} disabled={!!busy} style={({pressed}) => [styles.back, pressed && {opacity: 0.65}]}><Icon name="arrow-back" color={colors.ink} /></Pressable><Title style={styles.title}>New Patient</Title></View>
    <Card style={styles.card}>
      <Paragraph style={styles.attachmentHint}>Attach a photo or document to fill in the form automatically, or enter the details below.</Paragraph>
      <Button title="Choose document" icon="document-attach-outline" variant="secondary" onPress={() => pick('files')} disabled={!editable} />
      <View style={styles.row}><Button title="Take photo" icon="camera-outline" variant="secondary" style={styles.column} onPress={() => pick('camera')} disabled={!editable} /><Button title="Photos" icon="images-outline" variant="secondary" style={styles.column} onPress={() => pick('photos')} disabled={!editable} /></View>
      {entry && <View style={styles.row}><Icon name="document-text-outline" color={colors.goldDark} /><Paragraph style={styles.fileName} numberOfLines={2}>{entry.name}</Paragraph></View>}
      {['uploading', 'extracting'].includes(busy) && <View accessible accessibilityRole="progressbar" accessibilityLabel={busy === 'extracting' ? 'Reading document' : 'Uploading document'} accessibilityState={{busy: true}} aria-busy style={styles.row}><BrainLoader size={24} announce={false} /><Paragraph style={styles.attachmentHint}>{busy === 'extracting' ? 'Reading document…' : `Uploading ${progress}%`}</Paragraph></View>}
      {readFailed && <Button title="Retry reading" icon="refresh-outline" variant="quiet" onPress={() => analyze(source.current)} disabled={!editable} />}
    </Card>
    {!!error && <Message>{error}</Message>}{!!notice && <Message tone="info">{notice}</Message>}
    <Card style={styles.card}>{field('name', 'Patient name')}<View style={styles.row}>{field('age', 'Age', styles.column)}{field('sex', 'Sex', styles.column)}</View></Card>
    <Card style={styles.card}><Pressable accessibilityRole="button" accessibilityLabel="Review or edit clinical details" accessibilityState={{expanded: detailsOpen}} aria-expanded={detailsOpen} onPress={() => setDetailsOpen(value => !value)} style={styles.detailsToggle}><Text style={styles.detailsLabel}>Clinical details (optional)</Text><Icon name={detailsOpen ? 'chevron-up' : 'chevron-down'} size={18} /></Pressable>{detailsOpen && CLINICAL_FIELDS.map(([key, label]) => field(key, label))}</Card>
  </Screen>;
}

const styles = StyleSheet.create({
  content: {gap: 16, paddingTop: 8}, header: {flexDirection: 'row', alignItems: 'center', gap: 12},
  back: {width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center'}, title: {flex: 1, fontSize: 28, lineHeight: 36},
  card: {padding: 16, gap: 12}, row: {flexDirection: 'row', alignItems: 'center', gap: 12}, column: {flex: 1, minWidth: 0},
  attachmentHint: {fontSize: 12, lineHeight: 19}, fileName: {flex: 1, fontSize: 12, color: colors.ink},
  detailsToggle: {minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10}, detailsLabel: {flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink},
});
