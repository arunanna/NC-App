import ZoomablePhoto from './ZoomablePhoto';
import React from 'react';
import {Image, View} from 'react-native';
export default function MediaSurface({kind, resource, preview, label, style, onError, interactive = true, autoPlay = false, zoomable = false, photoActive = true, photoRef, onZoomChange}) {
  if (kind === 'image' && zoomable) return <ZoomablePhoto ref={photoRef} uri={resource.uri} label={label} style={style} onError={onError} active={photoActive} onZoomChange={onZoomChange} />;
  if (kind === 'image' || (kind === 'pdf' && preview.thumbnail)) return <Image source={{uri: preview.thumbnail || resource.uri}} accessibilityLabel={`${kind === 'pdf' ? 'PDF' : 'Photo'} preview: ${label}`} resizeMode="contain" style={style} onError={onError} />;
  return <View style={style}>{kind === 'video' ? <video aria-label={`Video preview: ${label}`} src={resource.uri} controls={interactive} autoPlay={autoPlay} muted playsInline preload="metadata" onError={onError} style={{width: '100%', height: '100%', objectFit: 'contain', pointerEvents: interactive ? 'auto' : 'none'}} /> : <iframe title={`PDF preview: ${label}`} src={`${resource.uri}#page=1&toolbar=0&navpanes=0&zoom=page-fit`} referrerPolicy="no-referrer" style={{width: '100%', height: '100%', border: 0, pointerEvents: 'none'}} />}</View>;
}
