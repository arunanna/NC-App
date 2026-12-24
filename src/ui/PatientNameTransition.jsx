import React, {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, AppState, Easing, Modal, Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {usePreventRemove} from '@react-navigation/native';
import {colors} from './theme';

const Context = createContext(null);

function measure(node) {
  return new Promise(resolve => {
    let finished = false;
    const finish = value => {if (!finished) {finished = true; clearTimeout(timeout); resolve(value);}};
    const timeout = setTimeout(() => finish(null), 100);
    if (!node?.measureInWindow) {finish(null); return;}
    node.measureInWindow((x, y, width, height) => finish([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0 ? {x, y, width, height} : null));
  });
}
const inside = (rect, viewport) => rect && viewport && rect.y >= viewport.y && rect.y + rect.height <= viewport.y + viewport.height && rect.x < viewport.x + viewport.width && rect.x + rect.width > viewport.x;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

// Transient presentation only: identity fragments never enter route params or storage.
export function PatientNameTransitionProvider({children}) {
  const host = useRef(null); const active = useRef(null); const sequence = useRef(0); const cards = useRef(new Map()); const identity = useRef(new Map());
  const [transition, setTransition] = useState(null);
  const [shownToken, setShownToken] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const [motionPreference, setReduceMotion] = useState(true);
  const [screenReader, setScreenReader] = useState(Platform.OS !== 'web');
  const reduceMotion = motionPreference || screenReader;
  const cancel = useCallback(token => {
    if (active.current?.token !== token) return;
    active.current = null; setTransition(null);
  }, []);
  const invalidatePending = useCallback(() => {sequence.current++;}, []);
  const registerIdentity = useCallback((side, patientId, field, entry) => {
    const key = JSON.stringify([side, patientId, field]);
    if (entry) identity.current.set(key, entry); else identity.current.delete(key);
    const current = active.current;
    const piece = current?.patientId === patientId && current.pieces?.find(value => value.field === field);
    const destination = current?.direction === 'back' ? 'list' : 'detail';
    if (piece && side === destination && (!entry || entry.value !== piece.value)) cancel(current.token);
  }, [cancel]);
  const measureIdentity = useCallback(async (side, patientId) => {
    const entries = ['demographics', 'centre', 'status'].map(field => ({field, entry: identity.current.get(JSON.stringify([side, patientId, field]))}));
    return (await Promise.all(entries.map(async ({field, entry}) => entry ? {...entry, field, rect: await measure(entry.node)} : null))).filter(entry => entry?.rect);
  }, []);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {if (mounted) setReduceMotion(value);}).catch(() => {});
    if (Platform.OS !== 'web') AccessibilityInfo.isScreenReaderEnabled().then(value => {if (mounted) setScreenReader(value);}).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {setReduceMotion(value); if (value) cancel(active.current?.token);});
    const reader = Platform.OS !== 'web' ? AccessibilityInfo.addEventListener('screenReaderChanged', value => {setScreenReader(value); if (value) cancel(active.current?.token);}) : null;
    const visibility = AppState.addEventListener('change', state => {if (state !== 'active') {invalidatePending(); cancel(active.current?.token);}});
    return () => {mounted = false; invalidatePending(); active.current = null; motion?.remove(); reader?.remove(); visibility.remove();};
  }, [cancel, invalidatePending]);
  const open = useCallback(async ({patientId, label, node, viewport: list, canOpen, navigate, goBack}) => {
    const token = ++sequence.current;
    const [source, origin, pieces, viewport] = reduceMotion ? [null, null, [], null] : await Promise.all([measure(node), measure(host.current), measureIdentity('list', patientId), measure(list)]);
    if (sequence.current !== token || !canOpen()) return;
    const visibleSource = inside(source, viewport || origin) ? source : null;
    const next = {token, direction: 'forward', patientId, label, source: visibleSource, origin, target: null, goBack, pieces: pieces.filter(piece => inside(piece.rect, viewport || origin)).map(piece => ({field: piece.field, value: piece.value, source: piece}))};
    active.current = next; progress.setValue(0); setTransition(next);
    navigate();
  }, [measureIdentity, progress, reduceMotion]);
  const registerName = useCallback((patientId, label, node) => {
    if (node) cards.current.set(patientId, {label, node});
    else cards.current.delete(patientId);
    const current = active.current;
    if (current?.direction === 'back' && current.patientId === patientId && (!node || label !== current.label)) cancel(current.token);
  }, [cancel]);
  const close = useCallback(async ({patientId, label, node, canClose, navigate}) => {
    const token = ++sequence.current;
    // An interrupted entrance or missing/renamed card should return immediately.
    if (reduceMotion || active.current || cards.current.get(patientId)?.label !== label) {
      cancel(active.current?.token); navigate(); return;
    }
    const [source, origin, pieces] = await Promise.all([measure(node), measure(host.current), measureIdentity('detail', patientId)]);
    if (sequence.current !== token || !canClose()) return;
    if (source && origin) {
      const next = {token, direction: 'back', patientId, label, source, origin, target: null, pieces: pieces.filter(piece => inside(piece.rect, origin)).map(piece => ({field: piece.field, value: piece.value, source: piece}))};
      active.current = next; progress.setValue(0); setTransition(next);
    }
    navigate();
  }, [cancel, measureIdentity, progress, reduceMotion]);
  const arriveOnList = useCallback(async list => {
    const current = active.current;
    if (current?.direction !== 'back' || current.target || current.arriving) return;
    const card = cards.current.get(current.patientId);
    if (!card || card.label !== current.label || reduceMotion) {cancel(current.token); return;}
    active.current = {...current, arriving: true};
    const [target, viewport, pieces] = await Promise.all([measure(card.node), measure(list), measureIdentity('list', current.patientId)]);
    if (active.current?.token !== current.token) return;
    const stillMounted = cards.current.get(current.patientId) === card;
    const visible = inside(target, viewport);
    if (!stillMounted || !visible) {cancel(current.token); return;}
    const next = {...current, target, pieces: current.pieces.map(piece => ({...piece, target: pieces.find(entry => entry.field === piece.field && entry.value === piece.value && inside(entry.rect, viewport))})).filter(piece => piece.target)};
    active.current = next; setTransition(next);
  }, [cancel, measureIdentity, reduceMotion]);
  const arrive = useCallback(async (token, node) => {
    const current = active.current;
    if (!current || current.token !== token || current.target || current.arriving) return;
    if (!current.source || reduceMotion) {cancel(token); return;}
    active.current = {...current, arriving: true};
    // Let the summary fragments mount before measuring the coordinated endpoints.
    await nextFrame();
    const [target, pieces] = await Promise.all([measure(node), measureIdentity('detail', current.patientId)]);
    if (active.current?.token !== token) return;
    if (!target) {cancel(token); return;}
    const next = {...current, target, pieces: current.pieces.map(piece => ({...piece, target: pieces.find(entry => entry.field === piece.field && entry.value === piece.value && inside(entry.rect, current.origin))})).filter(piece => piece.target)};
    active.current = next; setTransition(next);
  }, [cancel, measureIdentity, reduceMotion]);
  useEffect(() => {
    if (!transition) return;
    const timeout = setTimeout(() => cancel(transition.token), 1200);
    return () => clearTimeout(timeout);
  }, [cancel, transition]);
  useEffect(() => {
    if (!transition?.target || !transition.source || reduceMotion || (Platform.OS !== 'web' && shownToken !== transition.token)) return;
    const animation = Animated.timing(progress, {toValue: 1, duration: 420, easing: Easing.inOut(Easing.cubic), useNativeDriver: Platform.OS !== 'web', isInteraction: false});
    animation.start(({finished}) => {if (finished) cancel(transition.token);});
    return () => animation.stop();
  }, [cancel, progress, reduceMotion, shownToken, transition]);
  const context = useMemo(() => ({transition, reduceMotion, open, close, arrive, arriveOnList, registerName, registerIdentity, cancel}), [arrive, arriveOnList, cancel, close, open, reduceMotion, registerIdentity, registerName, transition]);
  const source = transition?.source; const target = transition?.target || source; const origin = transition?.origin;
  const interpolate = (from, to) => progress.interpolate({inputRange: [0, 1], outputRange: [from, to]});
  const native = Platform.OS !== 'web';
  const goBack = () => {transition?.goBack?.(); cancel(transition?.token);};
  const returning = transition?.direction === 'back';
  const sourceScale = returning ? 1 : 0.75; const targetScale = returning ? 0.75 : 1;
  const base = transition?.target || source;
  const width = transition?.target ? target.width / targetScale : source ? source.width / sourceScale : 0;
  const overlay = !!source && !!origin && !reduceMotion ? <View collapsable={false} pointerEvents="box-none" accessible={false} accessibilityElementsHidden={!native} importantForAccessibility={native ? 'auto' : 'no-hide-descendants'} aria-hidden={!native} style={styles.overlay}>
    <Animated.View testID="patient-name-transition" pointerEvents="none" accessible={false} accessibilityElementsHidden aria-hidden style={[styles.floatingName, {
      left: base.x - (native ? 0 : origin.x), top: base.y - (native ? 0 : origin.y), width,
      transformOrigin: native ? [0, 0, 0] : '0px 0px',
      transform: [{translateX: interpolate(source.x - base.x, 0)}, {translateY: interpolate(source.y - base.y, 0)}, {scale: interpolate(sourceScale, targetScale)}],
    }]}><Text numberOfLines={1} style={styles.floatingText}>{transition.label}</Text></Animated.View>
    {transition.pieces.map(piece => <IdentityFlight key={piece.field} piece={piece} progress={progress} returning={returning} origin={native ? {x: 0, y: 0} : origin} />)}
    {native && !returning && <Pressable accessibilityRole="button" accessibilityLabel="Back to patients" accessibilityHint={transition.label} onPress={goBack} style={{position: 'absolute', left: origin.x + 22, top: origin.y + 8, width: Math.max(44, origin.width - 44), height: 44}} />}
  </View> : null;
  return <Context.Provider value={context}><View ref={host} collapsable={false} style={styles.host}>
    {children}
    {native ? !!overlay && <Modal visible transparent animationType="none" presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent onShow={() => {if (active.current?.token === transition.token) setShownToken(transition.token);}} onRequestClose={goBack}>{overlay}</Modal> : overlay}
  </View></Context.Provider>;
}

export const usePatientNameTransition = () => useContext(Context);

function IdentityFlight({piece, progress, returning, origin}) {
  const source = piece.source; const target = piece.target || source;
  const interpolate = (from, to) => progress.interpolate({inputRange: [0, 1], outputRange: [from, to]});
  const layer = (entry, destination, solid = false) => <Animated.View key={solid ? 'shared' : destination ? 'target' : 'source'} testID={solid || !destination ? `patient-${piece.field}-transition` : undefined} pointerEvents="none" accessible={false} accessibilityElementsHidden aria-hidden style={{
    position: 'absolute', left: entry.rect.x - origin.x, top: entry.rect.y - origin.y, width: entry.rect.width, height: entry.rect.height,
    transformOrigin: Platform.OS === 'web' ? '0px 0px' : [0, 0, 0],
    // Change typography in the middle of the flight without a long double image.
    opacity: solid ? 1 : progress.interpolate({inputRange: [0, 0.45, 0.55, 1], outputRange: destination ? [0, 0, 1, 1] : [1, 1, 0, 0]}),
    transform: [{translateX: solid ? progress.interpolate({inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: (returning ? [0, 0.01, 0.1, 0.4, 1] : [0, 0.6, 0.9, 0.99, 1]).map(fraction => source.rect.x - entry.rect.x + (target.rect.x - source.rect.x) * fraction)}) : interpolate(source.rect.x - entry.rect.x, target.rect.x - entry.rect.x)}, {translateY: interpolate(source.rect.y - entry.rect.y, target.rect.y - entry.rect.y)}, {scale: interpolate(source.size / entry.size, target.size / entry.size)}],
  }}>{entry.content}</Animated.View>;
  // The badge has identical presentation at both ends. Its arc keeps it clear
  // of the MRN row while changing from below the row to the top-right corner.
  if (piece.field === 'status') return layer(target, true, true);
  return <>{layer(source, false)}{!!piece.target && layer(target, true)}</>;
}

export function PatientTransitionElement({side, patientId, field, value, size = 1, children, style, ...props}) {
  const {transition, registerIdentity} = usePatientNameTransition();
  const node = useRef(null);
  useLayoutEffect(() => {
    registerIdentity(side, patientId, field, {node: node.current, value, size, content: <View style={[style, {width: '100%', height: '100%'}]}>{children}</View>});
  }, [children, field, patientId, registerIdentity, side, size, style, value]);
  useLayoutEffect(() => () => registerIdentity(side, patientId, field, null), [field, patientId, registerIdentity, side]);
  const hidden = transition?.patientId === patientId && !!transition.source && transition.pieces.some(piece => piece.field === field && piece.value === value);
  return <View ref={node} collapsable={false} {...props} style={[style, hidden && {opacity: 0}]}>{children}</View>;
}

export function PatientBackButton({patientId, name, loading, error, navigation}) {
  const {transition, reduceMotion, arrive, close, cancel} = usePatientNameTransition();
  const node = useRef(null);
  const [arrival] = useState(() => transition?.patientId === patientId ? {token: transition.token, label: transition.label} : null);
  const label = name || (loading && !error ? arrival?.label : null) || 'Patients';
  const hidden = !!arrival && transition?.token === arrival.token && !!transition.source;
  usePreventRemove(!reduceMotion && label !== 'Patients', ({data}) => {
    const navigate = () => navigation.dispatch(data.action);
    if (!['GO_BACK', 'POP', 'POP_TO', 'POP_TO_TOP'].includes(data.action.type)) {navigate(); return;}
    close({patientId, label, node: node.current, canClose: () => navigation.isFocused(), navigate});
  });
  useEffect(() => {
    if (!arrival) return;
    const unsubscribe = navigation.addListener('blur', () => cancel(arrival.token));
    return () => {unsubscribe(); cancel(arrival.token);};
  }, [arrival, cancel, navigation]);
  useEffect(() => {
    // Drop the decorative handoff if the fresh record is unavailable or renamed.
    if (arrival && ((!loading && !name) || (name && name !== arrival.label))) cancel(arrival.token);
  }, [arrival, cancel, loading, name]);
  return <Pressable testID="patient-back-button" accessibilityRole="button" accessibilityLabel="Back to patients" accessibilityHint={label === 'Patients' ? 'Return to the patient list' : `${label}. Return to the patient list`} onPress={() => navigation.goBack()} style={({pressed}) => [styles.back, pressed && {opacity: 0.7}]}>
    <Ionicons name="arrow-back" size={21} color={colors.ink} />
    <Text ref={node} testID="patient-detail-name" accessibilityRole={label === 'Patients' ? undefined : 'header'} numberOfLines={1} onLayout={() => {if (arrival) arrive(arrival.token, node.current);}} style={[styles.name, hidden && {opacity: 0}]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  host: {flex: 1}, overlay: {...StyleSheet.absoluteFillObject, zIndex: 1000, elevation: 20, backgroundColor: 'transparent'},
  floatingName: {position: 'absolute', zIndex: 1001, elevation: 21},
  floatingText: {color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.2, padding: 0},
  back: {flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10},
  name: {flexShrink: 1, color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.2},
});
