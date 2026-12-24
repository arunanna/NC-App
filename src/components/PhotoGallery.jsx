import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, FlatList, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {useApp} from '../state/AppContext';
import {exportMedia} from '../services/mediaActions';
import AttachmentPreview from './AttachmentPreview';
import {Icon} from '../ui/components';
import {colors} from '../ui/theme';
import BrainLoader from '../ui/BrainLoader';

function ToolbarAction({title, icon, busy, disabled, onPress}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled, busy}} disabled={disabled} onPress={onPress} style={[styles.action, disabled && {opacity: 0.45}]}>{busy ? <BrainLoader size={20} color={colors.goldDark} announce={false} /> : <Icon name={icon} color={colors.ink} size={18} />}<Text style={styles.actionText}>{title}</Text></Pressable>;
}

export default function PhotoGallery({patient, photos, currentKey, onSelect, onClose, enabled = true, kind = 'image'}) {
  const {getFilePreview, assertFileCurrent} = useApp();
  const dimensions = useWindowDimensions(); const [width, setWidth] = useState(dimensions.width); const [height, setHeight] = useState(Math.max(220, dimensions.height - 140));
  const [zoom, setZoom] = useState({scale: 1, interacting: false}); const photoControl = useRef(null);
  const onZoomChange = useCallback(value => setZoom(previous => previous.scale === value.scale && previous.interacting === value.interacting ? previous : value), []);
  const [busy, setBusy] = useState(''); const [status, setStatus] = useState('');
  const pager = useRef(null); const job = useRef(null); const busyRef = useRef(false); const mounted = useRef(true);
  const mediaLabel = kind === 'video' ? 'video' : 'photo';
  const index = photos.findIndex(file => file.s3Key === currentKey); const file = photos[index];
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', state => {if (state === 'background') job.current?.abort();});
    return () => {mounted.current = false; job.current?.abort(); subscription.remove();};
  }, []);
  const change = nextIndex => {
    if (busyRef.current || !photos[nextIndex]) return;
    setStatus(''); setZoom({scale: 1, interacting: false}); onSelect(photos[nextIndex].s3Key);
  };
  const move = direction => {
    const next = index + direction;
    if (busyRef.current || !photos[next]) return;
    photoControl.current?.reset(); setZoom({scale: 1, interacting: false});
    setStatus(''); pager.current?.scrollToIndex({index: next, animated: true});
  };
  const act = async action => {
    if (busyRef.current || !file) return;
    busyRef.current = true; setBusy(action); setStatus('');
    pager.current?.scrollToIndex({index, animated: false});
    const controller = new AbortController(); job.current = controller;
    const ensure = preview => {
      if (!mounted.current || controller.signal.aborted) {const error = new Error('Photo action cancelled.'); error.name = 'AbortError'; throw error;}
      assertFileCurrent(preview);
    };
    try {
      // Every export reauthorizes the selected original, even when a preview is
      // already visible. Neither action shares a bearer URL or another photo.
      const preview = await getFilePreview(patient, file, {download: action === 'save'});
      ensure(preview);
      const result = await exportMedia(preview, action, () => ensure(preview), {signal: controller.signal});
      if (mounted.current && !controller.signal.aborted) setStatus(result.message || '');
    } catch (error) {
      if (mounted.current && !controller.signal.aborted && error.name !== 'AbortError') setStatus(error.message || 'Please try again.');
    } finally {
      busyRef.current = false; job.current = null;
      if (mounted.current) setBusy('');
    }
  };
  if (!file) return null;
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
    <SafeAreaView testID={`${mediaLabel}-gallery`} style={styles.screen} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Close ${mediaLabel} gallery`} onPress={onClose} style={styles.close}><Icon name="close" color={colors.ink} size={24} /></Pressable>
        <View style={{flex: 1, gap: 3}}><Text style={styles.heading}>{kind === 'video' ? 'Videos' : 'Photos'}</Text><Text testID={`${mediaLabel}-counter`} accessibilityLabel={`${kind === 'video' ? 'Video' : 'Photo'} ${index + 1} of ${photos.length}`} style={styles.counter}>{index + 1} / {photos.length}</Text></View>
        <ToolbarAction title="Share" icon="share-outline" busy={busy === 'share'} disabled={!!busy || !enabled} onPress={() => act('share')} />
        <ToolbarAction title="Save" icon="download-outline" busy={busy === 'save'} disabled={!!busy || !enabled} onPress={() => act('save')} />
      </View>
      <Text testID="gallery-filename" numberOfLines={1} style={styles.filename}>{file.name || file.fileName || 'Photo'}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>
      <View style={styles.canvas} onLayout={event => {setWidth(event.nativeEvent.layout.width); setHeight(event.nativeEvent.layout.height);}}>
        <FlatList key={width} ref={pager} testID={`${mediaLabel}-gallery-pager`} style={{flex: 1}} contentContainerStyle={{height}} horizontal pagingEnabled data={photos} keyExtractor={photo => photo.s3Key} initialScrollIndex={index} getItemLayout={(_data, itemIndex) => ({length: width, offset: width * itemIndex, index: itemIndex})}
          scrollEnabled={!busy && !(kind === 'image' && (zoom.scale > 1.01 || zoom.interacting))} showsHorizontalScrollIndicator={false} initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3} removeClippedSubviews={false}
          onScroll={event => {if (kind === 'image' && (zoom.scale > 1.01 || zoom.interacting)) return; const next = Math.round(event.nativeEvent.contentOffset.x / width); if (next !== index) change(next);}} scrollEventThrottle={16}
          renderItem={({item, index: itemIndex}) => <View testID={`gallery-photo-${item.s3Key}`} accessibilityElementsHidden={itemIndex !== index} importantForAccessibility={itemIndex === index ? 'auto' : 'no-hide-descendants'} aria-hidden={itemIndex !== index} style={{width, height}}>{enabled && (kind === 'video' ? itemIndex === index : Math.abs(itemIndex - index) <= 1) && <AttachmentPreview patient={patient} file={item} kind={kind} full autoPlay={kind === 'video'} zoomable={kind === 'image'} photoActive={itemIndex === index} photoRef={itemIndex === index ? photoControl : undefined} onZoomChange={onZoomChange} backgroundColor="#111614" />}</View>} />
        {kind === 'image' && <View style={styles.zoomTools}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" disabled={!!busy || zoom.scale <= 1.01} onPress={() => photoControl.current?.zoomOut()} style={[styles.zoomButton, (busy || zoom.scale <= 1.01) && {opacity: 0.35}]}><Icon name="remove" color="#FFF" size={23} /></Pressable>
          <Text testID="photo-zoom-level" accessibilityLiveRegion="polite" style={styles.zoomLevel}>{Math.round(zoom.scale * 100)}%</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" disabled={!!busy || zoom.scale >= 5} onPress={() => photoControl.current?.zoomIn()} style={[styles.zoomButton, (busy || zoom.scale >= 5) && {opacity: 0.35}]}><Icon name="add" color="#FFF" size={23} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Reset photo zoom" disabled={!!busy || zoom.scale <= 1.01} onPress={() => photoControl.current?.reset()} style={[styles.zoomButton, {paddingHorizontal: 11}, (busy || zoom.scale <= 1.01) && {opacity: 0.35}]}><Text style={{color: '#FFF', fontSize: 12, fontWeight: '600'}}>Fit</Text></Pressable>
        </View>}
        {photos.length > 1 && <>
          <Pressable accessibilityRole="button" accessibilityLabel={`Previous ${mediaLabel}`} disabled={index === 0 || !!busy} onPress={() => move(-1)} style={[styles.arrow, {left: 12, opacity: index === 0 ? 0.2 : 1}]}><Icon name="chevron-back" color="#FFF" size={24} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Next ${mediaLabel}`} disabled={index === photos.length - 1 || !!busy} onPress={() => move(1)} style={[styles.arrow, {right: 12, opacity: index === photos.length - 1 ? 0.2 : 1}]}><Icon name="chevron-forward" color="#FFF" size={24} /></Pressable>
        </>}
      </View>
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.background}, toolbar: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 8},
  close: {width: 42, height: 46, alignItems: 'center', justifyContent: 'center'}, heading: {fontSize: 15, color: colors.ink, fontWeight: '600'}, counter: {fontSize: 11, color: colors.muted},
  action: {minHeight: 44, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6}, actionText: {fontSize: 12, color: colors.ink, fontWeight: '600'},
  filename: {color: colors.muted, fontSize: 12, paddingHorizontal: 20, paddingTop: 13}, status: {color: colors.muted, fontSize: 11, minHeight: 34, paddingHorizontal: 20, paddingTop: 8}, canvas: {flex: 1, backgroundColor: '#111614'},
  zoomTools: {position: 'absolute', bottom: 16, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 4, borderRadius: 13, backgroundColor: '#24342DEB'}, zoomButton: {minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center'}, zoomLevel: {color: '#FFF', minWidth: 54, textAlign: 'center', fontSize: 12, fontWeight: '600'},
  arrow: {position: 'absolute', top: '47%', width: 42, height: 46, borderRadius: 23, backgroundColor: '#11161488', alignItems: 'center', justifyContent: 'center'},
});
