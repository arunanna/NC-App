import React, {useEffect, useRef, useState} from 'react';
import {KeyboardAvoidingView, Platform, ScrollView, Modal, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import Pdf from 'react-native-pdf';
import * as FileSystem from 'expo-file-system/legacy';
import {previewCacheDirectory, ensurePreviewCache, removePreviewFile} from '../services/pdfCache';
import {createPdfPreviewLoader} from '../domain/pdfPreview';
import {Button, Field, Loading, Message} from '../ui/components';
import {colors} from '../ui/theme';
const load = createPdfPreviewLoader({downloadFile: FileSystem.downloadAsync, removeFile: removePreviewFile, cacheDirectory: previewCacheDirectory, prepareDirectory: ensurePreviewCache});

export default function PdfReader({preview, onClose, assertCurrent}) {
  const insets = useSafeAreaInsets();
  const [local, setLocal] = useState(null); const [error, setError] = useState(''); const [page, setPage] = useState(1); const [pages, setPages] = useState(0);
  const [password, setPassword] = useState(preview.file.pdfPassword || ''); const [passwordRequired, setPasswordRequired] = useState(false); const [readerKey, setReaderKey] = useState(0);
  const reader = useRef(null);
  useEffect(() => {
    let active = true; let resource;
    load(preview.url, () => {if (!active) throw new Error('Reader closed.'); assertCurrent();})
      .then(value => {resource = value; if (active) setLocal(value.uri); else value.cleanup();})
      .catch(() => {if (active) setError('The PDF could not be opened. Close this reader and try again.');});
    return () => {active = false; resource?.cleanup();};
  }, [preview, assertCurrent]);
  return <Modal visible animationType="slide" onRequestClose={onClose}><SafeAreaView style={styles.screen}><KeyboardAvoidingView style={{flex: 1}} keyboardVerticalOffset={insets.top} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <View style={styles.toolbar}><Text numberOfLines={1} style={styles.title}>{preview.file.name || preview.file.fileName || 'Report'}</Text><Button title="Close" variant="quiet" onPress={onClose} /></View>
    {!!error && <Message>{error}</Message>}
    {passwordRequired && <ScrollView keyboardShouldPersistTaps="handled" style={{flexGrow: 0}} contentContainerStyle={styles.password}><Field label="PDF password" secureTextEntry value={password} onChangeText={setPassword} /><Button title="Unlock PDF" onPress={() => {setError(''); setPasswordRequired(false); setReaderKey(value => value + 1);}} /></ScrollView>}
    {!local && !error ? <Loading label="Opening PDF…" /> : local && <Pdf key={readerKey} ref={reader} source={{uri: local, cache: false}} password={password} trustAllCerts={false}
      onLoadComplete={count => {setPages(count); setError('');}} onPageChanged={value => setPage(value)}
      onError={failure => {const locked = /password/i.test(String(failure)); setPasswordRequired(locked); setError(locked ? 'This PDF needs a password.' : 'This PDF could not be rendered. You can close the reader and save the original file.');}}
      onPressLink={() => {}} style={styles.pdf} />}
    {pages > 0 && <View style={styles.pager}><Button title="Previous page" variant="quiet" disabled={page <= 1} onPress={() => reader.current?.setPage(page - 1)} /><Text>{page} / {pages}</Text><Button title="Next page" variant="quiet" disabled={page >= pages} onPress={() => reader.current?.setPage(page + 1)} /></View>}
  </KeyboardAvoidingView></SafeAreaView></Modal>;
}
const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: colors.background}, toolbar: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 8}, title: {flex: 1, color: colors.ink, fontSize: 16, fontWeight: '600'}, pdf: {flex: 1, backgroundColor: '#E9EBE7'}, pager: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}, password: {padding: 16, gap: 12}});
