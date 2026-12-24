import React, {useEffect, useState} from 'react';
import {AccessibilityInfo, Animated, AppState, Easing, Image, Platform, StyleSheet, View} from 'react-native';
import {colors} from './theme';

export default function BrainLoader({size = 68, color, label = 'Loading…', announce = true, style}) {
  const [pulse] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(true);
  const [appState, setAppState] = useState(AppState.currentState);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {if (active) setReduceMotion(value);}).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const visibility = AppState.addEventListener('change', setAppState);
    return () => {active = false; motion?.remove(); visibility.remove();};
  }, []);
  useEffect(() => {
    if (reduceMotion || (appState && appState !== 'active')) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {toValue: 1, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web', isInteraction: false}),
      Animated.timing(pulse, {toValue: 0, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web', isInteraction: false}),
    ]));
    animation.start();
    return () => {animation.stop(); pulse.setValue(0);};
  }, [appState, pulse, reduceMotion]);
  const compact = size < 36;
  const imageSize = compact ? size : size * 0.76;
  return <View testID="brain-loader" accessible={announce} accessibilityRole={announce ? 'progressbar' : undefined} accessibilityLabel={announce ? label : undefined}
    accessibilityState={announce ? {busy: true} : undefined} accessibilityElementsHidden={!announce} importantForAccessibility={announce ? 'auto' : 'no-hide-descendants'}
    aria-hidden={!announce} aria-busy={announce || undefined} style={[styles.container, {width: size, height: size}, style]}>
    {!compact && <Animated.View style={[styles.halo, {width: size, height: size, borderRadius: size / 2, opacity: pulse.interpolate({inputRange: [0, 1], outputRange: [0.12, 0.28]}), transform: [{scale: pulse.interpolate({inputRange: [0, 1], outputRange: [0.86, 1]})}]}]} />}
    <Animated.View style={{transform: [{scale: pulse.interpolate({inputRange: [0, 1], outputRange: [0.94, 1.04]})}]}}>
      <Image source={require('../../assets/brain-loader.png')} accessible={false} resizeMode="contain" fadeDuration={0} style={{width: imageSize, height: imageSize, ...(color ? {tintColor: color} : {})}} />
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  container: {alignItems: 'center', justifyContent: 'center', flexShrink: 0, alignSelf: 'center'},
  halo: {position: 'absolute', backgroundColor: colors.gold},
});
