import React, {useEffect, useRef, useState} from 'react';
import {Text, View} from 'react-native';
import {usePreventRemove} from '@react-navigation/native';
import {useApp} from '../state/AppContext';
import {pickAttachments, cleanupAttachment} from '../services/attachments';
import {Button, Card, Field, Message, Paragraph, Screen, Title} from '../ui/components';
import {registrationForm, registrationFailurePolicy} from '../domain/registration';
const FIELDS = [['name', 'Patient name'], ['age', 'Age'], ['sex', 'Sex'], ['hospitalId', 'Hospital ID / MRN'], ['referringCentre', 'Referring centre'], ['clinicalSummary', 'Clinical document summary'], ['clinicalQuestion', 'Clinical question']];
export default function RegisterPatientScreen({navigation}) {
  const {uploadReferral, extractReferral, createRegistration} = useApp();
  const [entry, setEntry] = useState(null); const [form, setForm] = useState({name: '', age: ''}); const [busy, setBusy] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [progress, setProgress] = useState(0);
  const active = useRef(true); const source = useRef(null); const attempt = useRef(null); const [locked, setLocked] = useState(false); const [savedId, setSavedId] = useState(null);
  const idempotencyKey = useRef(null);
  usePreventRemove(locked && !savedId, () => setError('Saving has not been confirmed. Retry Save draft before leaving this registration.'));
  useEffect(() => {if (savedId) navigation.replace('PatientDetail', {patientId: savedId});}, [savedId, navigation]);
  useEffect(() => () => {active.current = false; if (source.current) {source.current.cancelled = true; source.current.cancelUpload?.(); cleanupAttachment(source.current);}}, []);
  const pick = async type => {
    setBusy('picking'); setError(''); setNotice('');
    try {
      const files = await pickAttachments(type);
      if (!active.current) {await Promise.all(files.map(cleanupAttachment)); return;}
      if (files.length > 1) {await Promise.all(files.map(cleanupAttachment)); throw new Error('Choose one referral document to start this patient. Other documents can be attached after saving.');}
      if (!files.length) return;
      const previous = source.current;
      source.current = files[0]; setEntry(files[0]);
      if (previous) {
        setForm({}); setProgress(0);
        setNotice('Referral replaced. All patient details, including manual corrections, were cleared. Read the new document or enter its details before saving.');
        previous.cancelled = true; previous.cancelUpload?.();
        await cleanupAttachment(previous).catch(() => {});
      }
    } catch (failure) {if (active.current) setError(failure.message);}
    finally {if (active.current) setBusy('');}
  };
  const analyze = async () => {
    setBusy('extracting'); setError(''); setNotice('');
    try {
      await uploadReferral(source.current, value => {if (active.current) setProgress(value);});
      if (!active.current) return;
      const result = await extractReferral(source.current);
      if (!active.current) return;
      setForm(previous => ({...result.form, ...Object.fromEntries(Object.entries(previous).filter(([,value]) => String(value ?? '').trim()))}));
      setNotice(`Document read. Review and correct the details before saving. Existing entries were kept.${result.flags?.length ? ' Some details need review; check the original referral.' : ''}`);
    } catch {if (active.current) setError('The document could not be read automatically. Enter the patient name and age manually; the original referral can still be saved.');}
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
        setError(policy.locked && attempt.current ? 'Saving could not be confirmed. Retry Save draft to safely check the same request.' : failure.message);
      }
    }
    finally {if (active.current) setBusy('');}
  };
  return <Screen footer={<Button title="Save draft" onPress={save} busy={busy === 'saving'} disabled={!!busy && busy !== 'saving'} />}><Button title="Back to patients" variant="quiet" onPress={() => navigation.goBack()} disabled={!!busy} /><Title>Register patient</Title><Paragraph>Save a draft now. Imaging and submission for analysis can be completed on the website.</Paragraph>
    <Card style={{gap: 14}}><Text style={{fontWeight: '600'}}>Referral document (optional)</Text><View style={{gap: 8}}><Button title="Choose referral" variant="secondary" onPress={() => pick('files')} disabled={!!busy || locked} /><Button title="Photograph referral" variant="secondary" onPress={() => pick('camera')} disabled={!!busy || locked} /><Button title="Select referral photo" variant="secondary" onPress={() => pick('photos')} disabled={!!busy || locked} /></View>{entry && <><Paragraph>{entry.name}</Paragraph><Button title="Read document" variant="secondary" onPress={analyze} disabled={!!busy || locked} />{!!busy && <Paragraph>{busy === 'extracting' ? 'Reading document…' : `Uploading ${progress}%`}</Paragraph>}</>}</Card>
    {!!error && <Message>{error}</Message>}{!!notice && <Message tone="info">{notice}</Message>}
    <Card style={{gap: 16}}>{FIELDS.map(([key, label]) => <Field key={key} label={label} value={String(form[key] ?? '')} onChangeText={value => setForm(previous => ({...previous, [key]: value}))} editable={!busy && !locked} keyboardType={key === 'age' ? 'decimal-pad' : 'default'} multiline={['clinicalSummary','clinicalQuestion'].includes(key)} />)}</Card>
  </Screen>;
}
