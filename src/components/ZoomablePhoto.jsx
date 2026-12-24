import React, {forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState} from 'react';
import {Animated, PanResponder, Platform, StyleSheet, View} from 'react-native';
import {boundPhotoTransform, photoGeometry, pinchPhoto} from '../domain/photoTransform';

const fitted = () => ({scale: 1, x: 0, y: 0});
function point(touch) {return {x: touch.locationX ?? touch.pageX ?? 0, y: touch.locationY ?? touch.pageY ?? 0};}
function touches(event) {return Array.from(event.nativeEvent.touches || []);}
function midpoint(points) {return {x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2};}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const ZoomablePhoto = forwardRef(function ZoomablePhoto({uri, label, style, onError, active = true, onZoomChange}, controlRef) {
  const [viewport, setViewport] = useState({width: 1, height: 1}); const [image, setImage] = useState({width: 1, height: 1});
  const [translation] = useState(() => new Animated.ValueXY({x: 0, y: 0})); const [scaling] = useState(() => new Animated.Value(1));
  const view = useRef(null); const viewportRef = useRef(viewport); const imageRef = useRef(image);
  const geometry = useRef(photoGeometry(viewport, image)); const transform = useRef(fitted()); const enabled = useRef(active);
  const gesture = useRef(null); const tap = useRef(null); const lastTap = useRef(null); const reportedAt = useRef(0);
  const report = useCallback((interacting = false, force = false) => {
    if (!enabled.current) return;
    const now = Date.now();
    if (force || now - reportedAt.current > 80) {reportedAt.current = now; onZoomChange?.({scale: transform.current.scale, interacting});}
  }, [onZoomChange]);
  const apply = useCallback((next, {interacting = false, notify = true, force = false} = {}) => {
    const value = boundPhotoTransform(next, geometry.current); transform.current = value;
    translation.setValue({x: value.x, y: value.y}); scaling.setValue(value.scale);
    if (Platform.OS === 'web' && view.current?.style) view.current.style.touchAction = value.scale > 1.01 ? 'none' : 'pan-x';
    if (notify) report(interacting, force);
  }, [report, scaling, translation]);
  const reset = useCallback(() => apply(fitted(), {force: true}), [apply]);
  const zoom = useCallback((scale, focus = {x: 0, y: 0}) => apply(pinchPhoto(transform.current, scale, focus, focus, geometry.current), {force: true}), [apply]);
  const doubleTap = useCallback(focus => {if (!enabled.current) return; if (transform.current.scale > 1.01) reset(); else zoom(2.5, focus);}, [reset, zoom]);
  useImperativeHandle(controlRef, () => ({zoomIn: () => zoom(transform.current.scale + 1), zoomOut: () => zoom(transform.current.scale - 1), reset}), [reset, zoom]);
  useEffect(() => {enabled.current = active; if (!active) {gesture.current = null; apply(fitted(), {notify: false});}}, [active, apply]);
  const updateGeometry = useCallback(() => {
    geometry.current = photoGeometry(viewportRef.current, imageRef.current);
    apply(transform.current, {interacting: !!gesture.current, force: true});
  }, [apply]);
  const center = useCallback(p => ({x: p.x - geometry.current.width / 2, y: p.y - geometry.current.height / 2}), []);
  const begin = useCallback(event => {
    const points = touches(event).map(point);
    if (!points.length) return;
    const pinching = points.length > 1;
    gesture.current = {mode: pinching ? 'pinch' : 'pan', transform: {...transform.current}, focus: pinching ? center(midpoint(points)) : points[0], distance: pinching ? Math.max(1, distance(...points)) : 1};
    if (pinching) {lastTap.current = null; if (tap.current) tap.current.moved = true;}
    report(true, true);
  }, [center, report]);
  const finish = useCallback(() => {gesture.current = null; apply(transform.current, {force: true});}, [apply]);
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: event => enabled.current && (touches(event).length > 1 || transform.current.scale > 1.01),
    onMoveShouldSetPanResponderCapture: event => enabled.current && (touches(event).length > 1 || transform.current.scale > 1.01),
    onPanResponderGrant: begin,
    onPanResponderMove: event => {
      const points = touches(event).map(point); if (!points.length || !enabled.current) return;
      const mode = points.length > 1 ? 'pinch' : 'pan';
      if (!gesture.current || gesture.current.mode !== mode) {begin(event); return;}
      const start = gesture.current;
      if (tap.current && (mode === 'pinch' || distance(points[0], tap.current.point) > 8)) tap.current.moved = true;
      if (mode === 'pinch') apply(pinchPhoto(start.transform, start.transform.scale * distance(...points) / start.distance, start.focus, center(midpoint(points)), geometry.current), {interacting: true});
      else apply({...start.transform, x: start.transform.x + points[0].x - start.focus.x, y: start.transform.y + points[0].y - start.focus.y}, {interacting: true});
    },
    onPanResponderRelease: finish, onPanResponderTerminate: finish,
    onPanResponderTerminationRequest: () => transform.current.scale <= 1.01 && gesture.current?.mode !== 'pinch',
    onShouldBlockNativeResponder: () => transform.current.scale > 1.01 || gesture.current?.mode === 'pinch',
  }), [apply, begin, center, finish]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    const element = view.current;
    const wheel = event => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault(); const rect = element.getBoundingClientRect();
        zoom(transform.current.scale * Math.exp(-event.deltaY * 0.01), center({x: event.clientX - rect.left, y: event.clientY - rect.top}));
      } else if (transform.current.scale > 1.01) {
        event.preventDefault(); apply({...transform.current, x: transform.current.x - event.deltaX, y: transform.current.y - event.deltaY});
      }
    };
    const dblclick = event => {
      if (event.sourceCapabilities?.firesTouchEvents) return;
      event.preventDefault(); const rect = element.getBoundingClientRect();
      doubleTap(center({x: event.clientX - rect.left, y: event.clientY - rect.top}));
    };
    element?.addEventListener('wheel', wheel, {passive: false}); element?.addEventListener('dblclick', dblclick);
    return () => {element?.removeEventListener('wheel', wheel); element?.removeEventListener('dblclick', dblclick);};
  }, [active, apply, center, doubleTap, zoom]);
  const size = photoGeometry(viewport, image);
  return <View ref={view} testID="photo-zoom-viewport" style={[style, styles.viewport, Platform.OS === 'web' && {touchAction: 'pan-x', userSelect: 'none'}]} {...responder.panHandlers}
    onLayout={event => {const value = event.nativeEvent.layout; viewportRef.current = value; setViewport(previous => previous.width === value.width && previous.height === value.height ? previous : {width: value.width, height: value.height}); updateGeometry();}}
    onTouchStart={event => {const points = touches(event); if (points.length === 1) tap.current = {point: point(points[0]), time: Date.now(), moved: false}; else if (tap.current) tap.current.moved = true;}}
    onTouchMove={event => {const points = touches(event); if (tap.current && (points.length !== 1 || distance(point(points[0]), tap.current.point) > 8)) tap.current.moved = true;}}
    onTouchCancel={() => {tap.current = null; lastTap.current = null;}}
    onTouchEnd={event => {
      if (!enabled.current || event.nativeEvent.touches?.length || !tap.current || tap.current.moved || Date.now() - tap.current.time > 280) return;
      const location = tap.current.point; const previous = lastTap.current;
      if (previous && Date.now() - previous.time < 320 && distance(previous.point, location) < 30) {lastTap.current = null; doubleTap(center(location));}
      else lastTap.current = {point: location, time: Date.now()};
      tap.current = null;
    }}
    >
    {viewport.width > 1 && viewport.height > 1 && <Animated.Image source={{uri}} accessibilityLabel={`Photo preview: ${label}`} pointerEvents="none" resizeMode="contain" resizeMethod={active ? 'scale' : 'resize'} onError={onError}
      onLoad={event => {const value = event.nativeEvent.source || {width: event.nativeEvent.target?.naturalWidth, height: event.nativeEvent.target?.naturalHeight}; if (value?.width > 0 && value?.height > 0) {imageRef.current = value; setImage({width: value.width, height: value.height}); updateGeometry();}}}
      style={{position: 'absolute', width: size.imageWidth, height: size.imageHeight, left: (viewport.width - size.imageWidth) / 2, top: (viewport.height - size.imageHeight) / 2, transform: [{translateX: translation.x}, {translateY: translation.y}, {scale: scaling}]}} />}
  </View>;
});
export default ZoomablePhoto;
const styles = StyleSheet.create({viewport: {overflow: 'hidden'}});
