import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { Brand, Button, Field, Message, Paragraph, Screen, Title } from '../ui/components';

export default function AuthScreen() {
  const { config, servicesAvailable, error: sessionError, signIn, requestReset } = useApp();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [reset, setReset] = useState(false); const [success, setSuccess] = useState('');
  const submit = async () => {
    setError(''); setSuccess('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    if (!reset && !password) { setError('Enter your password.'); return; }
    setBusy(true);
    try {
      if (reset) { await requestReset(email); setSuccess('If an account exists for this email, a reset link has been sent.'); }
      else await signIn(email, password);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return <Screen contentStyle={styles.page}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.layout}>
      <View style={styles.brand}><Brand /></View>
      <View style={styles.form}>
        <View style={styles.heading}>
          <Title>{reset ? 'Reset password' : 'Sign in'}</Title>
          <Paragraph>{reset ? 'Enter your email to receive a reset link.' : 'Welcome to NeuroClarity'}</Paragraph>
        </View>
        {!!(error || sessionError) && <Message>{error || sessionError}</Message>}
        {!!success && <Message tone="info">{success}</Message>}
        {!!config.error && <Message>{config.error}</Message>}
        <Field label="Email address" placeholder="you@hospital.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" value={email} onChangeText={setEmail} editable={servicesAvailable && !busy} />
        {!reset && <Field label="Password" placeholder="Enter your password" secureTextEntry autoCapitalize="none" autoComplete="current-password" value={password} onChangeText={setPassword} editable={servicesAvailable && !busy} onSubmitEditing={submit} />}
        <Button title={reset ? 'Send reset link' : 'Sign in'} onPress={submit} busy={busy} disabled={!servicesAvailable} />
        <Button title={reset ? 'Back to sign in' : 'Forgot password?'} variant="quiet" onPress={() => { setReset(!reset); setError(''); setSuccess(''); }} disabled={busy || !servicesAvailable} />

      </View>
    </KeyboardAvoidingView>
  </Screen>;
}

const styles = StyleSheet.create({
  page: { maxWidth: 440, flex: 1, paddingTop: 32, paddingBottom: 32 },
  layout: { flex: 1, justifyContent: 'center', width: '100%', gap: 32 },
  brand: { alignItems: 'center' },
  form: { width: '100%', gap: 18 },
  heading: { gap: 6, marginBottom: 6 },
});
