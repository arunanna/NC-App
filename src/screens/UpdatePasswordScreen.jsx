import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Keyboard, Pressable, StyleSheet, View} from 'react-native';
import {useFocusEffect, usePreventRemove} from '@react-navigation/native';
import {useApp} from '../state/AppContext';
import {Button, Card, Field, Icon, Message, Paragraph, Screen, Title} from '../ui/components';
import {colors} from '../ui/theme';
import {validatePasswordChange} from '../domain/password';

const emptyPasswords = () => ({oldPassword: '', newPassword: '', confirmPassword: ''});
export default function UpdatePasswordScreen({navigation}) {
  const {changePassword} = useApp();
  const [values, setValues] = useState(emptyPasswords); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [updated, setUpdated] = useState(false);
  const newPasswordRef = useRef(null); const confirmRef = useRef(null);
  const alive = useRef(true); const pending = useRef(null);
  useEffect(() => {alive.current = true; return () => {alive.current = false; pending.current?.abort();};}, []);
  useFocusEffect(useCallback(() => () => {pending.current?.abort(); setValues(emptyPasswords()); setError('');}, []));
  usePreventRemove(busy, () => setError('Please wait for the password update to finish.'));
  const edit = key => value => {setValues(previous => ({...previous, [key]: value})); setError('');};
  const submit = async () => {
    if (pending.current) return;
    setError('');
    try {validatePasswordChange(values);} catch (failure) {setError(failure.message); return;}
    const controller = new AbortController(); pending.current = controller;
    setBusy(true); Keyboard.dismiss();
    try {
      await changePassword(values, {signal: controller.signal});
      if (alive.current && !controller.signal.aborted) {setValues(emptyPasswords()); setUpdated(true);}
    } catch (failure) {if (alive.current && !controller.signal.aborted) setError(failure.message || 'Your password could not be updated. Please try again.');}
    finally {pending.current = null; if (alive.current) setBusy(false);}
  };
  return <Screen contentStyle={styles.content} footer={<Button title={updated ? 'Done' : 'Update password'} icon={updated ? 'checkmark-outline' : 'lock-closed-outline'} onPress={updated ? () => navigation.goBack() : submit} busy={busy} style={styles.submit} />}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to settings" disabled={busy} onPress={() => navigation.goBack()} style={({pressed}) => [styles.back, pressed && {opacity: 0.65}]}><Icon name="arrow-back" size={22} color={colors.ink} /></Pressable><Title style={styles.title}>Update password</Title></View>
    {updated ? <Message tone="info">Password updated. Use your new password the next time you sign in.</Message> : <>
      <Paragraph>Confirm your old password, then choose a new one.</Paragraph>
      <Card style={styles.form}>
        <Field label="Old password" placeholder="Enter your old password" secureTextEntry value={values.oldPassword} onChangeText={edit('oldPassword')} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" editable={!busy} returnKeyType="next" onSubmitEditing={() => newPasswordRef.current?.focus()} />
        <Field ref={newPasswordRef} label="New password" placeholder="Enter your new password" secureTextEntry value={values.newPassword} onChangeText={edit('newPassword')} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!busy} returnKeyType="next" onSubmitEditing={() => confirmRef.current?.focus()} />
        <Field ref={confirmRef} label="Confirm new password" placeholder="Re-enter your new password" secureTextEntry value={values.confirmPassword} onChangeText={edit('confirmPassword')} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!busy} returnKeyType="done" onSubmitEditing={submit} />
      </Card>
      <Paragraph style={styles.hint}>Use at least 8 characters and a password different from your old one.</Paragraph>
    </>}
    {!!error && <Message>{error}</Message>}
  </Screen>;
}

const styles = StyleSheet.create({content: {gap: 18, paddingTop: 8}, header: {flexDirection: 'row', alignItems: 'center', gap: 12}, back: {width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center'}, title: {flex: 1, fontSize: 26, lineHeight: 34}, form: {gap: 20, padding: 18, borderRadius: 16}, hint: {fontSize: 12, lineHeight: 19}, submit: {minHeight: 50, borderRadius: 14}});
