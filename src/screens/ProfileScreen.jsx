import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Image, Keyboard, Pressable, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useApp} from '../state/AppContext';
import {initials, PROFILE_FIELDS, profilePatch, text} from '../domain/patients';
import {Button, Card, Field, Icon, Message, Screen, Title} from '../ui/components';
import {colors} from '../ui/theme';
import {formatStorageBytes, profilePhotoUrl, storageSummary, validateProfileDetails} from '../domain/profile';
import {pickProfilePhoto} from '../services/profilePhoto';
import BrainLoader from '../ui/BrainLoader';

function StorageSummary() {
  const {getStorageUsage} = useApp();
  const [state, setState] = useState({loading: true});
  const request = useRef(0); const controller = useRef(null);
  const load = useCallback(() => {
    const id = ++request.current;
    controller.current?.abort(); controller.current = new AbortController();
    setState({loading: true});
    getStorageUsage(controller.current.signal).then(storageSummary).then(data => {if (id === request.current) setState({data});})
      .catch(() => {if (id === request.current) setState({error: true});});
  }, [getStorageUsage]);
  useFocusEffect(useCallback(() => {
    load();
    return () => {request.current++; controller.current?.abort();};
  }, [load]));
  const {data} = state;
  return <Card testID="storage-usage" style={styles.storageCard}>
    <View style={styles.storageRow}><Icon name="cloud-outline" size={16} color={colors.muted} /><Text style={styles.storageLabel}>Storage</Text>
      {state.loading ? <View style={styles.storageLoading}><BrainLoader size={20} label="Loading storage usage" /><Text style={styles.storageMuted}>Loading…</Text></View>
        : state.error ? <><Text style={styles.storageMuted}>Storage unavailable.</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry storage usage" onPress={load} style={styles.storageRetry}><Icon name="refresh-outline" size={18} color={colors.goldDark} /></Pressable></>
          : <><Text style={styles.storageValue}>{formatStorageBytes(data.usedBytes) + ' / ' + formatStorageBytes(data.quotaBytes)}</Text>{!!data.storagePlanName && <Text style={styles.planText}>{data.storagePlanName}</Text>}</>}
    </View>
    {!!data && <View accessible accessibilityRole="progressbar" accessibilityLabel="Storage used" accessibilityValue={{min: 0, max: 100, now: Math.round(data.fill), text: data.percentLabel}} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(data.fill)} aria-valuetext={data.percentLabel} style={styles.storageTrack}><View style={[styles.storageFill, {width: String(data.fill) + '%', backgroundColor: data.percent >= 90 ? colors.amber : colors.gold}]} /></View>}
  </Card>;
}

function ProfileField({style, ...props}) {
  return <Field maxLength={255} autoCorrect={false} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} style={[styles.field, style]} inputStyle={styles.input} {...props} />;
}

export default function ProfileScreen({navigation}) {
  const {session, uploadProfilePhoto, saveProfile} = useApp();
  const profile = session.profile || {};
  const base = profilePatch(profile);
  const [edits, setEdits] = useState({});
  const form = {...base, ...edits};
  const dirty = PROFILE_FIELDS.some(key => form[key] !== base[key]);
  const [saveBusy, setSaveBusy] = useState(false); const [saveError, setSaveError] = useState(''); const [saved, setSaved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false); const [photoProgress, setPhotoProgress] = useState(0); const [photoError, setPhotoError] = useState(''); const [failedPhoto, setFailedPhoto] = useState('');
  const alive = useRef(true); const photoController = useRef(null); const saving = useRef(false);
  useEffect(() => {alive.current = true; return () => {alive.current = false; photoController.current?.abort();};}, []);
  const photoURL = profilePhotoUrl(profile.photoURL || session.user.photoURL);
  const edit = key => value => {setEdits(previous => ({...previous, [key]: value})); setSaveError(''); setSaved(false);};
  const save = async () => {
    if (saving.current) return;
    saving.current = true; setSaveBusy(true); setSaveError(''); setSaved(false);
    Keyboard.dismiss();
    try {
      await saveProfile(validateProfileDetails(form));
      if (alive.current) {setEdits({}); setSaved(true);}
    } catch (error) {if (alive.current) setSaveError(error.message || 'Your profile could not be saved. Please try again.');}
    finally {saving.current = false; if (alive.current) setSaveBusy(false);}
  };
  const changePhoto = async () => {
    if (photoController.current || saving.current) return;
    const controller = new AbortController(); photoController.current = controller;
    setPhotoBusy(true); setPhotoProgress(0); setPhotoError('');
    let photo;
    try {
      photo = await pickProfilePhoto();
      if (!photo || !alive.current || controller.signal.aborted) return;
      await uploadProfilePhoto(photo, {signal: controller.signal, onProgress: value => {if (alive.current) setPhotoProgress(value);}});
    } catch (error) {if (alive.current && !controller.signal.aborted) setPhotoError(error.message || 'Your photo could not be uploaded. Please try again.');}
    finally {await photo?.cleanup().catch(() => {}); photoController.current = null; if (alive.current) setPhotoBusy(false);}
  };
  const editable = !saveBusy && !photoBusy;
  return <Screen contentStyle={styles.content} footer={<Button title={saved && !dirty ? 'Saved' : 'Save changes'} icon={saved && !dirty ? 'checkmark-outline' : 'checkmark-circle-outline'} onPress={save} busy={saveBusy} disabled={!dirty || photoBusy} style={styles.saveButton} />}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to patients" disabled={!editable} onPress={() => navigation.popTo('Patients')} style={({pressed}) => [styles.headerButton, pressed && styles.pressed]}><Icon name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <Title style={styles.title}>Profile</Title>
      <Pressable accessibilityRole="button" accessibilityLabel="Open settings" disabled={!editable} onPress={() => {Keyboard.dismiss(); navigation.navigate('Settings');}} style={({pressed}) => [styles.headerButton, pressed && styles.pressed]}><Icon name="settings-outline" size={22} color={colors.ink} /></Pressable>
    </View>

    <Card testID="profile-identity" style={styles.identity}>
      <Pressable accessibilityRole="button" accessibilityLabel="Upload profile photo" accessibilityState={{disabled: !editable, busy: photoBusy}} disabled={!editable} onPress={changePhoto} style={({pressed}) => [styles.photoAction, pressed && styles.pressed]}>
        <View style={styles.avatar}>{photoBusy ? <BrainLoader size={40} announce={false} /> : photoURL && failedPhoto !== photoURL ? <Image accessibilityLabel="Profile photo" source={{uri: photoURL}} style={styles.avatarImage} onError={() => setFailedPhoto(photoURL)} /> : <Text style={styles.initials}>{initials(profile.name)}</Text>}
          <View style={styles.cameraBadge}><Icon name="camera" size={12} color="#FFF" /></View>
        </View>
        <Text style={styles.photoLabel}>{photoBusy ? String(photoProgress) + '%' : photoURL ? 'Change photo' : 'Upload photo'}</Text>
      </Pressable>
      <View style={styles.identityCopy}><Text style={styles.name}>{text(profile.name, 'Doctor')}</Text><View style={styles.emailRow}><Icon name="lock-closed-outline" size={11} color={colors.muted} /><Text accessibilityLabel={'Email address: ' + session.user.email} style={styles.email}>{text(session.user.email)}</Text></View>
        <View style={styles.approved}><Icon name="shield-checkmark-outline" size={11} color={colors.green} /><Text style={styles.approvedText}>Approved account</Text></View>
      </View>
    </Card>
    {!!photoError && <Message>{photoError}</Message>}
    <StorageSummary />

    <Card testID="profile-details" style={styles.form}>
      <ProfileField label="Name" value={form.name} onChangeText={edit('name')} autoCapitalize="words" autoComplete="name" editable={editable} />
      <View style={styles.fieldRow}>
        <ProfileField label="Phone" value={form.phoneNumber} onChangeText={edit('phoneNumber')} keyboardType="phone-pad" autoComplete="tel" autoCapitalize="none" editable={editable} style={styles.fieldColumn} />
        <ProfileField label="Designation" value={form.designation} onChangeText={edit('designation')} autoCapitalize="words" editable={editable} style={styles.fieldColumn} />
      </View>
      <View style={styles.fieldRow}>
        <ProfileField label="Speciality" value={form.department} onChangeText={edit('department')} autoCapitalize="words" editable={editable} style={styles.fieldColumn} />
        <ProfileField label="City" value={form.branch} onChangeText={edit('branch')} autoCapitalize="words" editable={editable} style={styles.fieldColumn} />
      </View>
      <ProfileField label="Hospital / Affiliation" value={form.hospitalName} onChangeText={edit('hospitalName')} autoCapitalize="words" editable={editable} />
    </Card>
    {!!saveError && <Message>{saveError}</Message>}
  </Screen>;
}

const styles = StyleSheet.create({
  content: {gap: 12, paddingTop: 8}, header: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 2}, headerButton: {width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center'}, title: {flex: 1, fontSize: 28, lineHeight: 36}, pressed: {opacity: 0.65},
  identity: {flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16}, photoAction: {alignItems: 'center', gap: 7, minWidth: 72, paddingVertical: 2}, avatar: {width: 56, height: 56, borderRadius: 18, backgroundColor: colors.goldLight, alignItems: 'center', justifyContent: 'center'}, avatarImage: {width: 56, height: 56, borderRadius: 18, resizeMode: 'cover'}, cameraBadge: {position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.gold, borderWidth: 2, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center'}, photoLabel: {fontSize: 10, fontWeight: '600', color: colors.goldDark}, initials: {fontSize: 21, color: colors.goldDark, fontWeight: '600'}, identityCopy: {flex: 1, gap: 6}, name: {fontSize: 17, color: colors.ink, fontWeight: '600', letterSpacing: -0.3}, emailRow: {flexDirection: 'row', alignItems: 'center', gap: 4}, email: {fontSize: 11, lineHeight: 16, color: colors.muted, flexShrink: 1},
  approved: {flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, backgroundColor: colors.greenLight, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3}, approvedText: {fontSize: 9, fontWeight: '500', color: colors.green},
  form: {padding: 14, borderRadius: 16, gap: 10}, fieldRow: {flexDirection: 'row', gap: 12}, field: {minWidth: 0, gap: 5}, fieldColumn: {flex: 1}, input: {minHeight: 44, fontSize: 13, lineHeight: 18, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, backgroundColor: '#FCFDFB'}, saveButton: {minHeight: 48, borderRadius: 14},
  storageCard: {paddingHorizontal: 12, paddingVertical: 10, gap: 6, borderRadius: 12}, storageRow: {flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 18, flexWrap: 'wrap'}, storageLabel: {fontSize: 11, color: colors.muted}, storageValue: {fontSize: 12, fontWeight: '600', color: colors.ink, flex: 1}, planText: {fontSize: 10, fontWeight: '600', color: colors.goldDark}, storageMuted: {fontSize: 11, color: colors.muted, flex: 1}, storageLoading: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6}, storageRetry: {width: 44, height: 44, marginVertical: -10, marginRight: -10, alignItems: 'center', justifyContent: 'center'}, storageTrack: {height: 3, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden'}, storageFill: {height: '100%', borderRadius: 2},
});
