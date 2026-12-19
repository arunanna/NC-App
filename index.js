import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// Synthetic fixtures are a separate development-only test entry, never an app mode.
const Root = __DEV__ && process.env.EXPO_PUBLIC_E2E === '1' ? require('./e2e/fixtures/App').default : App;
registerRootComponent(Root);
