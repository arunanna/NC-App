import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Text, View} from 'react-native';
import {useApp} from '../state/AppContext';
import {prepareMediaPreview} from '../services/mediaPreview';
import MediaSurface from './MediaSurface';
import {fileKind} from '../domain/media';
import {colors} from '../ui/theme';

export default function AttachmentPreview({patient, file, kind = fileKind(file), full = false, interactive = true, autoPlay = false, backgroundColor = '#EDF0E9', zoomable = false, photoActive = true, photoRef, onZoomChange}) {
  const {getFilePreview, assertFileCurrent} = useApp();
  const [ready, setReady] = useState(null); const [error, setError] = useState(false);
  const failed = useCallback(() => setError(true), []);
  useEffect(() => {
    let active = true; let resource;
    const ensure = preview => {if (!active) throw new Error('Preview closed.'); assertFileCurrent(preview);};
    getFilePreview(patient, file).then(async preview => {
      ensure(preview);
      resource = await prepareMediaPreview(preview, kind, () => ensure(preview));
      if (active) setReady({preview, resource}); else await resource.cleanup();
    }).catch(() => {if (active) setError(true);});
    return () => {active = false; resource?.cleanup();};
  }, [patient, file, kind, getFilePreview, assertFileCurrent]);
  const style = full ? {flex: 1, width: '100%', minHeight: 220} : {width: '100%', height: kind === 'video' ? 150 : 145};
  return <View testID={`attachment-preview-${file.s3Key}`} style={[style, {backgroundColor, borderRadius: full ? 0 : 10, overflow: 'hidden'}]}>
    {error ? <View style={{flex: 1, justifyContent: 'center', alignItems: 'center', padding: 10}}><Text style={{fontSize: 11, textAlign: 'center', color: colors.muted}}>Preview unavailable. Open or save the original file.</Text></View> : ready ? <MediaSurface kind={kind} {...ready} label={file.name || file.fileName || 'File'} style={{width: '100%', height: '100%'}} interactive={interactive} autoPlay={autoPlay} zoomable={zoomable} photoActive={photoActive} photoRef={photoRef} onZoomChange={onZoomChange} onError={failed} /> : <View style={{flex: 1, justifyContent: 'center'}}><ActivityIndicator color={colors.goldDark} accessibilityLabel="Loading file preview" /></View>}
  </View>;
}
