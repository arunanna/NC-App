import {useMemo} from 'react';
import {PanResponder, Platform} from 'react-native';
import {shouldCapturePatientBackSwipe, shouldCompletePatientBackSwipe} from '../domain/backSwipe';

export function usePatientBackSwipe(navigation, enabled) {
  return useMemo(() => {
    if (Platform.OS !== 'ios' || !enabled) return {};
    let origin = null;
    const metrics = (event, gesture) => ({
      startX: origin?.x,
      dx: event.nativeEvent.pageX - (origin?.x ?? 0),
      dy: event.nativeEvent.pageY - (origin?.y ?? 0),
      vx: gesture.vx,
      touches: gesture.numberActiveTouches,
    });
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: event => {
        origin = event.nativeEvent.touches.length === 1 ? {x: event.nativeEvent.pageX, y: event.nativeEvent.pageY} : null;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (event, gesture) => navigation.isFocused() && shouldCapturePatientBackSwipe(metrics(event, gesture)),
      onPanResponderStart: (_event, gesture) => {if (gesture.numberActiveTouches > 1) origin = null;},
      onPanResponderRelease: (event, gesture) => {
        const complete = navigation.isFocused() && shouldCompletePatientBackSwipe(metrics(event, gesture));
        origin = null;
        // UIKit never moves this screen: the regular Back action starts the
        // shared return animation from its stable, original measurements.
        if (complete) navigation.goBack();
      },
      onPanResponderTerminate: () => {origin = null;},
      onPanResponderTerminationRequest: () => true,
    }).panHandlers;
  }, [enabled, navigation]);
}
