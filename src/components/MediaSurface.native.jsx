import ZoomablePhoto from './ZoomablePhoto';
import React, {useEffect} from 'react';
import {Image, Text, View} from 'react-native';
import Pdf from 'react-native-pdf';
import {useVideoPlayer, VideoView} from 'expo-video';
import {colors} from '../ui/theme';

function Video({uri, label, style, onError, interactive = true, autoPlay = false}) {
  const player = useVideoPlayer({uri, useCaching: false}, instance => {instance.muted = true; instance.staysActiveInBackground = false; instance.showNowPlayingNotification = false; if (autoPlay) instance.play();});
  useEffect(() => {
    const subscription = player.addListener('statusChange', ({status}) => {if (status === 'error') onError();});
    return () => subscription.remove();
  }, [player, onError]);
  return <VideoView player={player} nativeControls={interactive} fullscreenOptions={{enable: interactive}} allowsPictureInPicture={false} allowsVideoFrameAnalysis={false} contentFit="contain" surfaceType="textureView" accessibilityLabel={`Video preview: ${label}`} style={style} pointerEvents={interactive ? 'auto' : 'none'} accessibilityElementsHidden={!interactive} importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'} />;
}
export default function MediaSurface({kind, resource, preview, label, style, onError, interactive = true, autoPlay = false, zoomable = false, photoActive = true, photoRef, onZoomChange}) {
  if (kind === 'video') return <Video uri={resource.uri} label={label} style={style} onError={onError} interactive={interactive} autoPlay={autoPlay} />;
  if (kind === 'image' && zoomable) return <ZoomablePhoto ref={photoRef} uri={resource.uri} label={label} style={style} onError={onError} active={photoActive} onZoomChange={onZoomChange} />;
  if (kind === 'image') return <Image source={{uri: resource.uri}} accessibilityLabel={`Photo preview: ${label}`} resizeMode="contain" resizeMethod="resize" style={style} onError={onError} />;
  return <View style={style}><Pdf source={{uri: resource.uri, cache: false}} password={preview.file.pdfPassword || ''} trustAllCerts={false} singlePage page={1} scrollEnabled={false} onPressLink={() => {}} onError={onError} style={{flex: 1, backgroundColor: '#EDF0E9'}} /><Text style={{position: 'absolute', bottom: 5, right: 5, color: colors.muted, backgroundColor: '#FFF', borderRadius: 4, padding: 4, fontSize: 9}}>PDF · Page 1</Text></View>;
}
